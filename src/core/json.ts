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

export function fieldPath(path: readonly PropertyKey[]): string {
  const text = path
    .map((key) =>
      typeof key === "number" ? `[${String(key)}]` : `.${String(key)}`,
    )
    .join("");
  return text === "" ? "(root)" : text.replace(/^\./u, "");
}
