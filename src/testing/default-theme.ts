import { fileURLToPath } from "node:url";
import { disk } from "../adapters/disk.ts";
import { loadTheme, type Theme } from "../core/theme/theme.ts";

export const defaultThemeFolder = fileURLToPath(
  new URL("../../themes/default", import.meta.url),
);

/** The theme of the repository, for the tests that need a real one. */
export async function loadDefaultTheme(): Promise<Theme> {
  const theme = await loadTheme(defaultThemeFolder, disk);
  if (!theme.ok) throw new Error(JSON.stringify(theme.problem));
  return theme.value;
}
