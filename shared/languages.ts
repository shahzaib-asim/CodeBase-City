// Every file type the city reads, with the name of its language and the group that gives its colour.
export type Group =
  | 'components' | 'js' | 'ts' | 'python' | 'c' | 'cpp' | 'csharp' | 'java' | 'mobile' | 'code' | 'markup' | 'database' | 'other';

const table: Record<Group, Record<string, string>> = {
  components: { jsx: 'React (JSX)', tsx: 'React (TSX)', vue: 'Vue', svelte: 'Svelte', astro: 'Astro' },
  js: { js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript' },
  ts: { ts: 'TypeScript' },
  python: { py: 'Python' },
  c: { c: 'C', h: 'C/C++ header' },
  cpp: { cc: 'C++', cpp: 'C++', hpp: 'C++ header' },
  csharp: { cs: 'C#' },
  java: { java: 'Java', kt: 'Kotlin', kts: 'Kotlin' },
  mobile: { dart: 'Dart', swift: 'Swift', m: 'Objective-C', mm: 'Objective-C++' },
  code: {
    go: 'Go', rs: 'Rust', rb: 'Ruby', php: 'PHP', sh: 'Shell', bat: 'Batch', ps1: 'PowerShell', scala: 'Scala', groovy: 'Groovy',
    clj: 'Clojure', ex: 'Elixir', exs: 'Elixir', erl: 'Erlang', hs: 'Haskell', ml: 'OCaml', fs: 'F#', elm: 'Elm', lua: 'Lua',
    pl: 'Perl', r: 'R', jl: 'Julia', zig: 'Zig', nim: 'Nim', cr: 'Crystal', d: 'D', f90: 'Fortran', sol: 'Solidity',
    asm: 'Assembly', vb: 'Visual Basic',
  },
  markup: {
    html: 'HTML', css: 'CSS', scss: 'Sass', sass: 'Sass', less: 'Less', xaml: 'XAML', cshtml: 'Razor', razor: 'Razor',
    erb: 'ERB template', ejs: 'EJS template', hbs: 'Handlebars', pug: 'Pug', twig: 'Twig', jinja: 'Jinja',
  },
  database: { sql: 'SQL', prisma: 'Prisma schema' },
  other: {
    json: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', xml: 'XML', plist: 'Property list', md: 'Markdown', mdx: 'MDX',
    gradle: 'Gradle', cmake: 'CMake', arb: 'Translations (ARB)', proto: 'Protocol Buffers', graphql: 'GraphQL', gql: 'GraphQL',
    tf: 'Terraform',
  },
};

// Files known by their whole name.
const named: Record<string, [string, Group]> = {
  'cmakelists.txt': ['CMake', 'other'], 'requirements.txt': ['Python packages', 'other'], dockerfile: ['Dockerfile', 'other'], makefile: ['Makefile', 'other'],
};

const byExtension = new Map(
  Object.entries(table).flatMap(([group, types]) => Object.entries(types).map(([ext, name]) => [ext, [name, group as Group] as const])),
);

export function languageOf(path: string): { name: string; group: Group } | undefined {
  const file = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  const hit = named[file] ?? (file.includes('.') ? byExtension.get(file.slice(file.lastIndexOf('.') + 1)) : undefined);
  return hit && { name: hit[0], group: hit[1] };
}
