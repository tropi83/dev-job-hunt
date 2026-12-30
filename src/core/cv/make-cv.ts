import type { OpenBrowser } from "../browser.ts";
import type { ReadPdf } from "../pdf.ts";
import { fail, succeed, type Result } from "../result.ts";
import { loadTheme, type Theme } from "../theme/theme.ts";
import { findUnsupported } from "./characters.ts";
import type { Cv } from "./format.ts";
import { checkLength } from "./length.ts";
import { loadCv, type CvStore } from "./load-cv.ts";
import { writePage } from "./page.ts";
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

/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
export async function makeCv(
  name: string,
  studio: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const { disk, paths, defaultTheme, openBrowser, readPdf } = studio;
  const loaded = await loadCv(name, studio);
  if (!loaded.ok) return loaded;
  const cv = loaded.value;
  const folder = cv.theme === "default" ? defaultTheme : paths.theme(cv.theme);
  const read = await loadTheme(folder, disk);
  if (!read.ok) return read;
  const theme = read.value;

  const page = writePage(cv, theme);
  const fields = findUnsupported(page.texts, theme.fonts);
  if (fields.length > 0) {
    return fail({ name: "cv-character-unsupported", fields });
  }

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
