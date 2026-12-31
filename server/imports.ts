import { parse } from '@babel/parser';
import { anyOther, byTypeName, go, lua, pages, php, ruby, rust, styles } from './imports-more.ts';
import { dart, includes, java, python } from './imports-other.ts';

const JS = /\.(jsx?|tsx?|mjs|cjs)$/i;
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const MAX_PARSE_BYTES = 200e3;
const MAX_EDGES = 5000;

/** Every string a file imports or requires. */
export function specifiers(code: string, path: string): string[] {
  const found: string[] = [];
  let ast: unknown;
  try {
    ast = parse(code, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      plugins: /\.tsx?$/i.test(path) ? (/x$/i.test(path) ? ['typescript', 'jsx'] : ['typescript']) : ['jsx'],
    });
  } catch {
    return found; // A file we cannot read just gets no roads.
  }
  // A stack instead of recursion, so deeply nested code cannot overflow.
  const stack: any[] = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const source =
      /^(ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration|ImportExpression)$/.test(node.type) ? node.source
      : node.type === 'CallExpression' && (node.callee.type === 'Import' || node.callee.name === 'require') ? node.arguments[0]
      : null;
    if (source?.type === 'StringLiteral') found.push(source.value);
    for (const value of Object.values(node)) if (value && typeof value === 'object') stack.push(value);
  }
  return found;
}

/** Turns "./x" written in `from` into the path of a file in the repo. Packages are ignored. */
export function resolve(from: string, specifier: string, paths: Map<string, number>): number | undefined {
  const alias = /^[@~]\/(.*)$/.exec(specifier);
  if (alias) {
    const dir = from.split('/').slice(0, -1);
    for (let depth = dir.length; depth >= 0; depth--) {
      const top = dir.slice(0, depth).map((part) => `${part}/`).join('');
      for (const folder of ['src/', '']) {
        const hit = resolve('', `./${top}${folder}${alias[1]}`, paths);
        if (hit !== undefined) return hit;
      }
    }
    return;
  }
  if (!/^\.\.?(\/|$)/.test(specifier)) return;
  const parts = from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '..') {
      if (!parts.length) return;
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  const base = parts.join('/');
  const bare = base.replace(/\.[mc]?jsx?$/, ''); // TypeScript often writes ".js" for a ".ts" file.
  const candidates = [
    base,
    ...EXTENSIONS.map((e) => base + e),
    ...EXTENSIONS.map((e) => bare + e),
    ...EXTENSIONS.map((e) => (base ? `${base}/index${e}` : `index${e}`)),
  ];
  for (const candidate of candidates) if (paths.has(candidate)) return paths.get(candidate);
}

/** Pairs of [importer, imported], as positions in the file list. */
export function findImports(paths: string[], read: (path: string) => Uint8Array): [number, number][] {
  const index = new Map(paths.map((path, i) => [path, i]));
  const decoder = new TextDecoder();
  const packages = new Map<string, string>();
  for (const path of paths) {
    if (!/(^|\/)pubspec\.yaml$/.test(path)) continue;
    const name = /^name:[ \t]*["']?(\w+)/m.exec(decoder.decode(read(path)))?.[1];
    if (name) packages.set(name, path.slice(0, -'pubspec.yaml'.length));
  }

  const modules: [string, string][] = [];
  for (const path of paths) {
    if (!/(^|\/)go\.mod$/.test(path)) continue;
    const name = /^module[ \t]+(\S+)/m.exec(decoder.decode(read(path)))?.[1];
    if (name) modules.push([name, path.slice(0, -'go.mod'.length)]);
  }
  // Longest first, so a module inside another one wins.
  modules.sort((a, b) => b[0].length - a[0].length);

  // Vue, Svelte and Astro keep their code in a block of its own.
  const script = (code: string) => [...code.matchAll(/<script[^>]*>([\s\S]*?)<\/script>|^---\n([\s\S]*?)\n---/gm)].map((m) => m[1] ?? m[2]).join('\n');
  const targetsOf = (path: string, code: () => string): (number | undefined)[] => {
    const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
    if (JS.test(path)) return specifiers(code(), path).map((s) => resolve(path, s, index));
    if (/^(vue|svelte|astro)$/.test(ext)) return specifiers(script(code()), 'x.ts').map((s) => resolve(path, s, index) ?? index.get(s.replace(/^\.\//, '')));
    if (ext === 'py') return python(code(), path, index);
    if (ext === 'dart') return dart(code(), path, index, packages);
    if (/^(c|h|cc|cpp|hpp|m|mm|ino)$/.test(ext)) return includes(code(), path, index);
    if (/^(java|kt|kts|scala|groovy)$/.test(ext)) return java(code(), index);
    if (ext === 'go') return go(code(), index, modules);
    if (ext === 'rs') return rust(code(), path, index);
    if (ext === 'php') return php(code(), path, index);
    if (ext === 'rb') return ruby(code(), path, index);
    if (/^(css|scss|sass|less)$/.test(ext)) return styles(code(), path, index);
    if (/^(html|htm|ejs|erb|twig|jinja|hbs|cshtml|razor)$/.test(ext)) return pages(code(), path, index);
    if (ext === 'lua') return lua(code(), index);
    // Documents and settings mention files without depending on them.
    if (/^(md|mdx|txt|json|ya?ml|toml|xml|plist|lock|gradle|mod|properties)$/.test(ext) || !path.includes('.')) return [];
    return anyOther(code(), path, index);
  };
  const textOf = (path: string) => {
    const bytes = read(path);
    return bytes.length > MAX_PARSE_BYTES ? '' : decoder.decode(bytes);
  };

  const edges: [number, number][] = [];
  const seen = new Set<string>();
  const add = (from: number, to: number) => {
    if (to === from || edges.length >= MAX_EDGES || seen.has(`${from}:${to}`)) return;
    seen.add(`${from}:${to}`);
    edges.push([from, to]);
  };
  for (const [from, path] of paths.entries()) {
    for (const to of targetsOf(path, () => textOf(path))) if (to !== undefined) add(from, to);
  }
  for (const language of [/\.cs$/i, /\.swift$/i, /\.rb$/i, /\.exs?$/i]) {
    const sources = paths.flatMap((path, i) => (language.test(path) ? [{ index: i, code: textOf(path) }] : []));
    for (const [from, to] of byTypeName(sources)) add(from, to);
  }
  return edges;
}
