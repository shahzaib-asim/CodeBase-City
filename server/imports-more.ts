// Roads for the remaining stacks. Each finder reads one file and returns the files it points to.
import { join, only } from './imports-other.ts';

type Paths = Map<string, number>;
const dirOf = (path: string) => path.split('/').slice(0, -1);
const all = (code: string, test: RegExp) => [...code.matchAll(test)].map((m) => m[1]);
const defined = (hits: (number | undefined)[]) => hits.filter((h): h is number => h !== undefined);

/** A path written next to the importing file, with any of the usual endings. */
function near(from: string, target: string, paths: Paths, endings = ['']): number | undefined {
  const base = join(dirOf(from), target);
  if (base === undefined) return;
  for (const end of endings) if (paths.has(base + end)) return paths.get(base + end);
}

/** The folder of the closest file of this name above `from`, ending in "/" (or "" for the top). */
const rootOf = (from: string, marker: string, paths: Paths) => {
  const dir = dirOf(from);
  for (let depth = dir.length; depth >= 0; depth--) {
    const root = dir.slice(0, depth).map((part) => `${part}/`).join('');
    if (paths.has(root + marker)) return root;
  }
};

/** `modules` lists each go.mod's module name and folder. A Go import names a folder, so a few of its files are linked. */
export function go(code: string, paths: Paths, modules: [string, string][]): number[] {
  const blocks = [...all(code, /^import\s*\(([\s\S]*?)\)/gm), ...all(code, /^import\s+(?:[\w.]+\s+)?("[^"]+")/gm)];
  return blocks.flatMap((block) => all(block, /"([^"]+)"/g)).flatMap((target) => {
    const module = modules.find(([name]) => target === name || target.startsWith(`${name}/`));
    if (!module) return [];
    const folder = `${module[1]}${target.slice(module[0].length + 1)}`.replace(/\/$/, '');
    return [...paths].filter(([p]) => p.endsWith('.go') && !p.endsWith('_test.go') && dirOf(p).join('/') === folder).slice(0, 3).map(([, i]) => i);
  });
}

export function rust(code: string, from: string, paths: Paths): number[] {
  const file = from.slice(from.lastIndexOf('/') + 1, -3);
  const inside = /^(main|lib|mod)$/.test(file) ? '' : `${file}/`;
  const found = all(code, /^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm).map((name) => near(from, inside + name, paths, ['.rs', '/mod.rs']));
  const root = rootOf(from, 'Cargo.toml', paths);
  if (root !== undefined) {
    for (const use of all(code, /^\s*(?:pub\s+)?use\s+crate::([\w:]+)/gm)) {
      const parts = use.split('::').filter(Boolean);
      // The last names are often things inside a file, so try the longest path first.
      for (let n = parts.length; n > 0; n--) {
        const base = `${root}src/${parts.slice(0, n).join('/')}`;
        const hit = paths.get(`${base}.rs`) ?? paths.get(`${base}/mod.rs`);
        if (hit !== undefined) { found.push(hit); break; }
      }
    }
  }
  return defined(found);
}

export function php(code: string, from: string, paths: Paths): number[] {
  const found = all(code, /\b(?:require|include)(?:_once)?\b[^;'"]*['"]([^'"]+\.php)['"]/g)
    .map((target) => near(from, target.replace(/^\//, ''), paths) ?? only(target.replace(/^\/|^(\.\.?\/)+/g, ''), paths));
  for (const name of all(code, /^\s*use\s+([\w\\]+)/gm)) {
    // "App\Models\User" usually lives at app/Models/User.php, so the first part is dropped too.
    const parts = name.split('\\');
    if (parts.length > 1) found.push(only(`${parts.join('/')}.php`, paths) ?? only(`${parts.slice(1).join('/')}.php`, paths));
  }
  return defined(found);
}

export function ruby(code: string, from: string, paths: Paths): number[] {
  return defined([
    ...all(code, /^\s*require_relative\s+['"]([^'"]+)['"]/gm).map((t) => near(from, t, paths, ['.rb', ''])),
    ...all(code, /^\s*require\s+['"]([^'"]+)['"]/gm).map((t) => only(`lib/${t}.rb`, paths)),
  ]);
}

export function styles(code: string, from: string, paths: Paths): number[] {
  return defined(all(code, /@(?:import|use|forward)\s+(?:url\()?\s*['"]([^'"]+)['"]/g).map((target) => {
    const slash = target.lastIndexOf('/') + 1;
    const partial = `${target.slice(0, slash)}_${target.slice(slash)}`;
    const endings = ['', '.scss', '.sass', '.less', '.css'];
    return near(from, target, paths, endings) ?? near(from, partial, paths, endings);
  }));
}

/** Pages and templates: scripts, stylesheets, linked pages, and Django or Jinja includes. */
export function pages(code: string, from: string, paths: Paths): number[] {
  const root = dirOf(from);
  return defined([
    ...all(code, /(?:src|href)\s*=\s*["']([^"'#?{:]+)["'#?]/g).map((t) =>
      t.startsWith('/') ? (paths.get(t.slice(1)) ?? paths.get(`${root[0] ? `${root[0]}/` : ''}public${t}`) ?? paths.get(`public${t}`)) : near(from, t, paths)),
    ...all(code, /\{%-?\s*(?:extends|include)\s+["']([^"']+)["']/g).map((t) => only(`templates/${t}`, paths)),
  ]);
}

export function lua(code: string, paths: Paths): number[] {
  return defined(all(code, /\brequire\s*\(?\s*["']([\w./-]+)["']/g).map((t) => only(`${t.replaceAll('.', '/')}.lua`, paths)));
}

/** For every other language: a quoted file name after a word such as "import" or "source". */
export function anyOther(code: string, from: string, paths: Paths): number[] {
  return defined(all(code, /(?:^|\n)\s*(?:#\s*)?(?:import|include|source|require|load|use|from|\.)\b[^\n'"]*['"]([^'"\n]+\.\w+)['"]/g)
    .map((target) => near(from, target, paths) ?? paths.get(target)));
}

const DECLARES = /\b(?:class|struct|interface|enum|record|protocol|actor|trait|defmodule|module)\s+([A-Z][\w.]{2,})/g;
const bare = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|\/\/.*|^\s*#.*|"(?:\\.|[^"\\\n])*"/gm, ' ');

/**
 * C#, Swift, Ruby and Elixir use each other's types without naming files. A file is linked to
 * the file that declares a type it mentions, when exactly one file in that language declares it.
 */
export function byTypeName(sources: { index: number; code: string }[]): [number, number][] {
  const owner = new Map<string, number | null>();
  const texts = sources.map(({ index, code }) => ({ index, text: bare(code) }));
  for (const { index, text } of texts) {
    for (const name of all(text, DECLARES)) owner.set(name, owner.has(name) && owner.get(name) !== index ? null : index);
  }
  return texts.flatMap(({ index, text }) =>
    [...new Set(text.match(/\b[A-Z][\w.]{2,}/g) ?? [])].flatMap((word) => {
      // "Item.where" mentions Item.
      const to = owner.get(word) ?? owner.get(word.split('.')[0]);
      return to === undefined || to === null || to === index ? [] : [[index, to] as [number, number]];
    }));
}
