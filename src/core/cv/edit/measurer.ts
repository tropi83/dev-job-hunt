import type { OpenBrowser, Sheet } from "../../browser.ts";
import type { Theme } from "../../theme/theme.ts";
import type { Cv } from "../format.ts";
import { checkLength, findFit, type Fit } from "../length.ts";
import { checkCharacters } from "../make-cv.ts";
import { writePage } from "../page.ts";
import type { MakingProblem } from "../problems.ts";

/** Measures a CV as the export does, again and again. */
export interface Measurer {
  /** What would refuse the export, or null. */
  readonly check: (cv: Cv) => Promise<MakingProblem | null>;
  /** The largest size that fits, 100 % at most, or null when the text has to be shortened. */
  readonly fit: (cv: Cv) => Promise<Fit | null>;
  readonly close: () => Promise<void>;
}

/** Keeps a browser open, or gives null when there is none. */
export async function openMeasurer(
  theme: Theme,
  openBrowser: OpenBrowser,
): Promise<Measurer | null> {
  const first = await openBrowser();
  if (first === null) return null;
  let browser = first;
  let last: Promise<unknown> = Promise.resolve();

  async function open(html: string): Promise<Sheet> {
    try {
      return await browser.open(html);
    } catch {
      // It has stopped: another one takes its place.
      await browser.close();
      const next = await openBrowser();
      if (next === null) throw new Error("the browser is no longer there");
      browser = next;
      return await browser.open(html);
    }
  }

  /** One sheet at a time. */
  function withSheet<T>(cv: Cv, use: (sheet: Sheet) => Promise<T>): Promise<T> {
    const result = last.then(async () => {
      const sheet = await open(writePage(cv, theme).html);
      try {
        return await use(sheet);
      } finally {
        await sheet.close();
      }
    });
    last = result.catch(() => undefined);
    return result;
  }

  return {
    check: async (cv) =>
      checkCharacters(writePage(cv, theme), theme) ??
      (await withSheet(cv, (it) => checkLength(it, cv.scale, theme.area))),
    fit: (cv) => withSheet(cv, (it) => findFit(it, 1.01, theme.area)),
    close: async () => {
      await last;
      await browser.close();
    },
  };
}
