import type { Disk } from "../core/disk.ts";

type Content = string | Uint8Array;

/** A disk in memory, for the tests. The paths of `locked` are held by another program. */
export function memoryDisk(
  initial: Readonly<Record<string, Content>> = {},
  { locked = [] }: { locked?: readonly string[] } = {},
): Disk & { readonly files: Map<string, Content> } {
  const files = new Map(Object.entries(initial));
  return {
    files,
    readText: (path) => {
      const content = files.get(path);
      if (content === undefined) return Promise.resolve(null);
      return Promise.resolve(
        typeof content === "string"
          ? content
          : new TextDecoder().decode(content),
      );
    },
    readFolder: (path) => {
      const inside = [...files]
        .filter(([it]) => it.startsWith(`${path}/`))
        .map(([it, content]): [string, Uint8Array] => [
          it.slice(path.length + 1),
          typeof content === "string"
            ? new TextEncoder().encode(content)
            : content,
        ]);
      return Promise.resolve(inside.length === 0 ? null : new Map(inside));
    },
    createFile: (path, content) => {
      if (files.has(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
    replaceFile: (path, content) => {
      if (locked.includes(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
  };
}
