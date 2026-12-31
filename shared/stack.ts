// Names the frameworks a project uses, from the files that list what it depends on.
const PACKAGES: [string, string][] = [
  ['react', 'React'], ['next', 'Next.js'], ['vue', 'Vue'], ['@angular/core', 'Angular'], ['svelte', 'Svelte'],
  ['express', 'Express'], ['@nestjs/core', 'NestJS'], ['mongoose', 'MongoDB'], ['mongodb', 'MongoDB'],
  ['pg', 'PostgreSQL'], ['prisma', 'Prisma'], ['tailwindcss', 'Tailwind'], ['three', 'three.js'],
  ['react-native', 'React Native'], ['electron', 'Electron'],
];
const PYTHON: [RegExp, string][] = [[/\bdjango\b/i, 'Django'], [/\bflask\b/i, 'Flask'], [/\bfastapi\b/i, 'FastAPI']];

export function detectStack(paths: string[], read: (path: string) => string): string[] {
  const found = new Set<string>();
  for (const path of paths) {
    const file = path.slice(path.lastIndexOf('/') + 1);
    if (file === 'package.json') {
      try {
        const json = JSON.parse(read(path));
        const used = { ...json.dependencies, ...json.devDependencies };
        for (const [pkg, name] of PACKAGES) if (pkg in used) found.add(name);
        found.add('Node.js');
      } catch { /* A broken package.json tells us nothing. */ }
    } else if (file === 'requirements.txt' || file === 'pyproject.toml') {
      const text = read(path);
      for (const [test, name] of PYTHON) if (test.test(text)) found.add(name);
    } else if (file === 'manage.py' && /django/i.test(read(path))) found.add('Django');
    else if (file === 'pubspec.yaml' && /^\s*flutter\s*:/m.test(read(path))) found.add('Flutter');
    else if ((file === 'pom.xml' || file.startsWith('build.gradle')) && /spring-?boot|springframework/i.test(read(path))) found.add('Spring');
  }
  const mern = ['MongoDB', 'Express', 'React', 'Node.js'].every((part) => found.has(part));
  return [...(mern ? ['MERN stack'] : []), ...found];
}
