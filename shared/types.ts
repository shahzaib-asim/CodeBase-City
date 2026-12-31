export interface RepoFile {
  path: string;
  lines: number;
}

export interface Repo {
  owner: string;
  name: string;
  files: RepoFile[];
  /** [importer, imported] as positions in `files`. JavaScript and TypeScript only. */
  imports: [number, number][];
  /** True when the repo had more readable files than we show. */
  truncated: boolean;
}
