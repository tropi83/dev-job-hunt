import type { OpenBrowser } from "../browser.ts";
import type { ReadPdf } from "../pdf.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { ThemeProblem } from "../theme/problems.ts";
import { loadTheme, type Theme } from "../theme/theme.ts";
import { findUnsupported } from "./characters.ts";
import type { Cv } from "./format.ts";
import { checkLength } from "./length.ts";
import type { CvStore } from "./load-cv.ts";
import { writePage, type Page } from "./page.ts";
import { checkPdf, type PdfCheck } from "./pdf-check.ts";
import type { MakingProblem } from "./problems.ts";

/** All that it takes to make a PDF. */
export interface Studio extends CvStore {
  /** The folder of the theme that the tool brings. */
  readonly defaultTheme: string;
  readonly openBrowser: OpenBrowser;
  readonly readPdf: ReadPdf;
}

export interface MadeCv {
  readonly cv: Cv;
  readonly theme: Theme;
  readonly pdf: Uint8Array;
  readonly browserVersion: string;
  /** Compares these bytes, read again from the disk, with what the engine wrote. */
  readonly check: (bytes: Uint8Array) => Promise<PdfCheck | null>;
}

/** The theme that a CV names: the one of the tool, or one of the person. */
export async function loadThemeOf(
  cv: Cv,
  {
    disk,
    paths,
    defaultTheme,
  }: Pick<Studio, "disk" | "paths" | "defaultTheme">,
): Promise<Result<Theme, ThemeProblem>> {
  const folder = cv.theme === "default" ? defaultTheme : paths.theme(cv.theme);
  return await loadTheme(folder, disk);
}

/** What the fonts of the theme cannot write, or null. */
export function checkCharacters(
  page: Page,
  theme: Theme,
): MakingProblem | null {
  const fields = findUnsupported(page.texts, theme.fonts);
  return fields.length > 0
    ? { name: "cv-character-unsupported", fields }
    : null;
}

/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
export async function makeCv(
  cv: Cv,
  studio: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const { openBrowser, readPdf } = studio;
  const read = await loadThemeOf(cv, studio);
  if (!read.ok) return read;
  const theme = read.value;

  const page = writePage(cv, theme);
  const unsupported = checkCharacters(page, theme);
  if (unsupported !== null) return fail(unsupported);

  const browser = await openBrowser();
  if (browser === null) return fail({ name: "browser-not-found" });
  try {
    const sheet = await browser.open(page.html);
    const problem = await checkLength(sheet, cv.scale, theme.area);
    if (problem !== null) return fail(problem);
    return succeed({
      cv,
      theme,
      pdf: await sheet.print(cv.scale),
      browserVersion: browser.version,
      check: async (bytes) => checkPdf(await readPdf(bytes), page, theme.fonts),
    });
  } finally {
    await browser.close();
  }
}
