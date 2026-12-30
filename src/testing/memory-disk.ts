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
    readNames: (path) => {
      const names = [...files.keys()]
        .filter((it) => it.startsWith(`${path}/`))
        .map((it) => it.slice(path.length + 1).split("/")[0] ?? "");
      return Promise.resolve([...new Set(names)]);
    },
    createFile: (path, content) => {
      if (files.has(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
    prepareFolder: (parent, contents) => {
      const prepared = `${parent}/.prepared/`;
      for (const [name, content] of contents) {
        files.set(prepared + name, content);
      }
      const discard = () => {
        for (const [name] of contents) files.delete(prepared + name);
        return Promise.resolve();
      };
      return Promise.resolve({
        read: (name) => {
          const now = files.get(prepared + name) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
        place: async (path) => {
          if (locked.includes(path)) return "locked";
          const isTaken = [...files.keys()].some((it) =>
            it.startsWith(`${path}/`),
          );
          if (isTaken) return "taken";
          for (const [name, content] of contents) {
            files.set(`${path}/${name}`, content);
          }
          await discard();
          return "placed";
        },
        discard,
      });
    },
    prepareFile: (path, content) => {
      const prepared = `${path}.prepared`;
      files.set(prepared, content);
      return Promise.resolve({
        read: () => {
          const now = files.get(prepared) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
        place: () => {
          if (locked.includes(path)) return Promise.resolve(false);
          files.set(path, content);
          files.delete(prepared);
          return Promise.resolve(true);
        },
        discard: () => {
          files.delete(prepared);
          return Promise.resolve();
        },
      });
    },
    replaceFile: (path, content) => {
      if (locked.includes(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
  };
}
