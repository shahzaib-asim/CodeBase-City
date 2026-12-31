export interface RepoFile {
  path: string;
  lines: number;
}

export interface Repo {
  owner: string;
  name: string;
  files: RepoFile[];
  /** [importer, imported] as positions in `files`. Not found for every language. */
  imports: [number, number][];
  /** Frameworks it appears to use, such as React or Django. */
  stack?: string[];
  /** True when the repo had more readable files than we show. */
  truncated: boolean;
}
