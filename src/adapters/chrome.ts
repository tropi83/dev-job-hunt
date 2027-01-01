import type { Browser as RunningBrowser, Page } from "playwright-core";
import type { Browser, Sheet, TextBox } from "../core/browser.ts";

/**
 * Opens the Google Chrome of the machine, or gives null when there is none. Never another browser
 * instead: the page could change without a word. Ctrl+C stops it and the whole program at once, unless
 * `stopsWithProgram` is false: whoever opens it then closes it.
 */
export async function openChrome(
  channel = "chrome",
  stopsWithProgram = true,
): Promise<Browser | null> {
  const browser = await launch(channel, stopsWithProgram);
  if (browser === null) return null;
  return {
    version: browser.version(),
    open: (html) => openSheet(browser, html),
    close: () => browser.close(),
  };
}

async function launch(
  channel: string,
  handlesSignals: boolean,
): Promise<RunningBrowser | null> {
  // Loaded here, because most commands do not need it.
  const { chromium } = await import("playwright-core");
  try {
    return await chromium.launch({
      ...{ channel, chromiumSandbox: true },
      handleSIGINT: handlesSignals,
      handleSIGTERM: handlesSignals,
      handleSIGHUP: handlesSignals,
    });
  } catch (error) {
    // Playwright gives no code to this error.
    const isMissing =
      error instanceof Error &&
      /distribution '[\w-]+' is not (?:found|supported)/u.test(error.message);
    if (isMissing) return null;
    throw error;
  }
}

async function openSheet(
  browser: RunningBrowser,
  html: string,
): Promise<Sheet> {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    offline: true,
    serviceWorkers: "block",
    // A4, in pixels.
    viewport: { width: 794, height: 1123 },
  });
  await context.route("**/*", (route) => route.abort());
  const page = await context.newPage();
  await page.emulateMedia({ media: "print" });
  await page.setContent(html);
  await page.evaluate(loadFonts);
  return {
    measure: (scale) => page.evaluate(measureTexts, scale),
    print: (scale) => print(page, scale),
    close: () => context.close(),
  };
}

async function print(page: Page, scale: number): Promise<Uint8Array> {
  await page.evaluate(measureTexts, scale);
  return await page.pdf({
    format: "A4",
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  });
}

/*
 * The two functions below run inside Chrome, where nothing else of this file exists. Playwright
 * runs them even though the page itself may not run anything.
 */

/** The little of a page that they use. The project does not know the types of a browser. */
declare const document: {
  readonly fonts: Iterable<{ readonly load: () => Promise<unknown> }>;
  readonly querySelector: (selector: string) => PageElement | null;
  readonly createTreeWalker: (
    root: PageElement,
    show: number,
  ) => { readonly nextNode: () => PageText | null };
  readonly createRange: () => {
    readonly selectNodeContents: (node: PageText) => void;
    readonly getClientRects: () => Iterable<
      Pick<TextBox, "left" | "right" | "top" | "bottom">
    >;
  };
};
declare const getComputedStyle: (element: PageElement) => {
  readonly fontSize: string;
};
interface PageElement {
  readonly style: {
    readonly setProperty: (name: string, value: string) => void;
  };
  readonly closest: (selector: string) => PageElement | null;
}
interface PageText {
  readonly data: string;
  readonly parentElement: PageElement | null;
}

async function loadFonts(): Promise<void> {
  await Promise.all(Array.from(document.fonts, (font) => font.load()));
}

/** Puts the page at this scale, then gives each line of each text. */
function measureTexts(scale: number): TextBox[] {
  const sheet = document.querySelector(".cv");
  if (sheet === null) throw new Error("the page holds no CV");
  sheet.style.setProperty("--cv-scale", String(scale));
  const points = (pixels: number) => pixels * 0.75;
  const onlyTexts = 4;
  const texts = document.createTreeWalker(sheet, onlyTexts);
  const boxes: TextBox[] = [];
  for (let text = texts.nextNode(); text !== null; text = texts.nextNode()) {
    const parent = text.parentElement;
    if (parent === null || text.data.trim() === "") continue;
    const size = points(Number.parseFloat(getComputedStyle(parent).fontSize));
    const running = parent.closest(".cv-line") !== null;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const { left, right, top, bottom } of range.getClientRects()) {
      boxes.push({
        left: points(left),
        right: points(right),
        top: points(top),
        bottom: points(bottom),
        size,
        running,
      });
    }
  }
  return boxes;
}
