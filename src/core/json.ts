import type { z } from "zod";

/** The value of a JSON text, or undefined. Some editors put a mark first in a file: it is skipped. */
export function parseJson(content: string): unknown {
  try {
    return JSON.parse(content.replace(/^\ufeff/u, ""));
  } catch {
    return undefined;
  }
}

/** The path of each wrong field. What it holds may be somebody's data: it stays out. */
export function fieldsOf(error: z.ZodError): string[] {
  const paths = error.issues.flatMap((issue) =>
    issue.code === "unrecognized_keys"
      ? issue.keys.map((key) => [...issue.path, key])
      : [issue.path],
  );
  return [...new Set(paths.map(fieldPath))];
}

/** The keys of a path that `fieldPath` wrote, or null when it is not one. */
export function fieldKeys(field: string): (string | number)[] | null {
  if (!/^[a-zA-Z]+(?:\[\d{1,4}\]|\.[a-zA-Z]+)*$/u.test(field)) return null;
  const keys = field.match(/[a-zA-Z]+|\d+/gu) ?? [];
  return keys.map((key) => (/^\d/u.test(key) ? Number(key) : key));
}

export function fieldPath(path: readonly PropertyKey[]): string {
  const text = path
    .map((key) =>
      typeof key === "number" ? `[${String(key)}]` : `.${String(key)}`,
    )
    .join("");
  return text === "" ? "(root)" : text.replace(/^\./u, "");
}

/** Whether two contents of a JSON file are the same, whatever the order of their keys. */
export function isSame(one: unknown, other: unknown): boolean {
  return JSON.stringify(inOrder(one)) === JSON.stringify(inOrder(other));
}

function inOrder(it: unknown): unknown {
  if (Array.isArray(it)) return it.map(inOrder);
  if (typeof it !== "object" || it === null) return it;
  const entries = Object.entries(it).toSorted(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(entries.map(([key, own]) => [key, inOrder(own)]));
}
