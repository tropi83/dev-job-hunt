/** How the name of what waits for its place starts. A program that is cut leaves it behind. */
export const preparedPrefix = ".prepared-";

/** What the core asks of the disk to keep somebody's data. The folders that miss are created. */
export interface Disk {
  /** The text of a file, or null when there is none. */
  readonly readText: (path: string) => Promise<string | null>;
  /** What a file holds, or null when there is none. */
  readonly readBytes: (path: string) => Promise<Uint8Array | null>;
  /** The files of a folder and of those inside, in the order of their paths, or null. */
  readonly readFolder: (
    path: string,
  ) => Promise<ReadonlyMap<string, Uint8Array> | null>;
  /** The names in a folder, in their order. None when it does not exist. */
  readonly readNames: (path: string) => Promise<readonly string[]>;
  /** Never replaces a file: false when there is one already. */
  readonly createFile: (path: string, content: string) => Promise<boolean>;
  /** Writes beside the place of a file, which does not change yet. */
  readonly prepareFile: (
    path: string,
    content: string | Uint8Array,
  ) => Promise<PreparedFile>;
  /** Writes a whole folder in this one, under a name that nobody looks for. */
  readonly prepareFolder: (
    parent: string,
    files: ReadonlyMap<string, string | Uint8Array>,
  ) => Promise<PreparedFolder>;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
  readonly replaceFile: (
    path: string,
    content: string | Uint8Array,
  ) => Promise<boolean>;
}

/** A file that waits beside its place. */
export interface PreparedFile {
  /** What the disk holds, to check it. */
  readonly read: () => Promise<Uint8Array>;
  /** In one step. False when another program holds the old file, which is then intact. */
  readonly place: () => Promise<boolean>;
  /** Removes it, unless it has its place. */
  readonly discard: () => Promise<void>;
}

/** A folder that waits for its name. */
export interface PreparedFolder {
  readonly read: (file: string) => Promise<Uint8Array>;
  /** In one step, and never over another folder, which is then `taken`. */
  readonly place: (path: string) => Promise<"placed" | "taken" | "locked">;
  /** Removes it, unless it has its place. */
  readonly discard: () => Promise<void>;
}
