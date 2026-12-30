/** What the core asks of the disk to keep somebody's data. The folders that miss are created. */
export interface Disk {
  /** The text of a file, or null when there is none. */
  readonly readText: (path: string) => Promise<string | null>;
  /** The files of a folder and of those inside, in the order of their paths, or null. */
  readonly readFolder: (
    path: string,
  ) => Promise<ReadonlyMap<string, Uint8Array> | null>;
  /** Never replaces a file: false when there is one already. */
  readonly createFile: (path: string, content: string) => Promise<boolean>;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
  readonly replaceFile: (
    path: string,
    content: string | Uint8Array,
  ) => Promise<boolean>;
}
