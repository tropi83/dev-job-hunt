/** What the program knows of the machine it runs on. */
export interface Environment {
  readonly platform: NodeJS.Platform;
  readonly homeDir: string;
  readonly variables: Readonly<Record<string, string | undefined>>;
}

/** What the core asks of the disk. */
export interface FileSystem {
  /** Whether something bears this name, even a link that leads nowhere. */
  readonly exists: (path: string) => Promise<boolean>;
  /** The path with its links resolved, or null when it leads nowhere. */
  readonly realPath: (path: string) => Promise<string | null>;
  readonly isDirectory: (path: string) => Promise<boolean>;
  /** Tries for real, and leaves nothing behind: permissions alone do not tell on Windows. */
  readonly canCreateFileIn: (path: string) => Promise<boolean>;
}
