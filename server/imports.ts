import { parse } from '@babel/parser';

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
  const edges: [number, number][] = [];
  for (const [from, path] of paths.entries()) {
    if (!JS.test(path)) continue;
    const bytes = read(path);
    if (bytes.length > MAX_PARSE_BYTES) continue;
    const targets = new Set(specifiers(decoder.decode(bytes), path).map((s) => resolve(path, s, index)));
    for (const to of targets) {
      if (to !== undefined && to !== from) edges.push([from, to]);
      if (edges.length >= MAX_EDGES) return edges;
    }
  }
  return edges;
}
