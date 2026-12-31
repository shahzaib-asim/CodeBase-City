// Import roads for languages other than JavaScript. These read the import lines, without a full parser.
type Paths = Map<string, number>;

const dirOf = (path: string) => path.split('/').slice(0, -1);

/** Applies "../x" to a folder. Undefined if it climbs out of the project. */
export function join(dir: string[], relative: string): string | undefined {
  const parts = [...dir];
  for (const part of relative.split('/')) {
    if (part === '..') {
      if (!parts.length) return;
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/** A file whose path ends with `tail`, but only if there is exactly one. */
export function only(tail: string, paths: Paths): number | undefined {
  let found: number | undefined;
  for (const [path, index] of paths) {
    if (path !== tail && !path.endsWith(`/${tail}`)) continue;
    if (found !== undefined) return;
    found = index;
  }
  return found;
}

export function python(code: string, from: string, paths: Paths): number[] {
  const here = dirOf(from);
  const moduleAt = (base: string) => paths.get(`${base}.py`) ?? paths.get(base ? `${base}/__init__.py` : '__init__.py');
  // The top of a Python package can be any folder above the file, such as "backend/".
  const find = (dots: number, parts: string[]) => {
    if (dots) return moduleAt([...here.slice(0, here.length - dots + 1), ...parts].join('/'));
    for (let depth = here.length; depth >= 0; depth--) {
      const hit = moduleAt([...here.slice(0, depth), ...parts].join('/'));
      if (hit !== undefined) return hit;
    }
  };
  const found: number[] = [];
  const add = (hit: number | undefined) => { if (hit !== undefined) found.push(hit); };

  for (const [, dots, module, names] of code.matchAll(/^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n#]+)/gm)) {
    const parts = module ? module.split('.') : [];
    let whole = false;
    for (const name of names.replace(/#.*$/gm, '').replace(/[()\\]/g, ' ').split(',')) {
      // "from app import views" may mean a file, or a name inside app itself.
      const file = find(dots.length, [...parts, name.trim().split(/\s+/)[0]]);
      if (file !== undefined) found.push(file);
      else whole = true;
    }
    if (whole) add(find(dots.length, parts));
  }
  for (const [, name] of code.matchAll(/\binclude\(\s*['"]([\w.]+)['"]/g)) add(find(0, name.split('.')));
  for (const [, list] of code.matchAll(/^[ \t]*import[ \t]+([\w., \t]+)/gm)) {
    for (const item of list.split(',')) add(find(0, item.trim().split(/\s+/)[0].split('.')));
  }
  return found;
}

/** `packages` maps a Dart package's name to the folder holding its pubspec.yaml. */
export function dart(code: string, from: string, paths: Paths, packages: Map<string, string>): number[] {
  const found: number[] = [];
  for (const [, target] of code.matchAll(/^[ \t]*(?:import|export|part)[ \t]+['"]([^'"]+)['"]/gm)) {
    const inPackage = /^package:([^/]+)\/(.+)$/.exec(target);
    let path: string | undefined;
    if (inPackage) {
      const root = packages.get(inPackage[1]);
      if (root !== undefined) path = `${root}lib/${inPackage[2]}`;
    } else if (!target.includes(':')) path = join(dirOf(from), target);
    const hit = path === undefined ? undefined : paths.get(path);
    if (hit !== undefined) found.push(hit);
  }
  return found;
}

/** C and C++: only "quoted" includes are the project's own. */
export function includes(code: string, from: string, paths: Paths): number[] {
  const found: number[] = [];
  for (const [, target] of code.matchAll(/^[ \t]*#[ \t]*(?:include|import)[ \t]+"([^"]+)"/gm)) {
    const near = join(dirOf(from), target);
    const hit = (near === undefined ? undefined : paths.get(near)) ?? only(target, paths);
    if (hit !== undefined) found.push(hit);
  }
  return found;
}

export function java(code: string, paths: Paths): number[] {
  const found: number[] = [];
  for (const [, name] of code.matchAll(/^[ \t]*import[ \t]+(?:static[ \t]+)?([\w.]+)/gm)) {
    const tail = name.replaceAll('.', '/');
    const hit = only(`${tail}.java`, paths) ?? only(`${tail}.kt`, paths);
    if (hit !== undefined) found.push(hit);
  }
  return found;
}
