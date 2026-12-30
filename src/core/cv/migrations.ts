type Json = Record<string, unknown>;

/** Turns a CV of one version into the next one, without changing what it receives. */
export type Migration = (cv: Json) => Json;

export const currentVersion = 1;

/** The first one turns version 1 into version 2, and so on. There is no past version yet. */
export const migrations: readonly Migration[] = [];

/** The CV in the last version, or null when it comes from a newer tool. */
export function migrate(
  cv: Json,
  steps: readonly Migration[] = migrations,
): Json | null {
  const version = cv["version"];
  // The format refuses what is not a version.
  if (!isVersion(version)) return cv;
  if (version > steps.length + 1) return null;
  let current = cv;
  steps.slice(version - 1).forEach((step, index) => {
    current = { ...step(current), version: version + index + 1 };
  });
  return current;
}

function isVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}
