import type { OpenBrowser } from "../core/browser.ts";
import type { ReadPdf } from "../core/pdf.ts";
import { visibleText } from "./visible-text.ts";

/**
 * A browser in memory, whose PDF is the page itself. Its only text ends at `height` and has this
 * `size`, at the scale 1. `log` receives what is asked of it.
 */
export function inventedBrowser({
  height = 500,
  size = 10,
  log = [],
}: { height?: number; size?: number; log?: string[] } = {}): OpenBrowser {
  return () =>
    Promise.resolve({
      version: "1.2.3",
      open: (html) => {
        log.push("open");
        return Promise.resolve({
          measure: (scale) =>
            Promise.resolve([
              {
                ...{ left: 50, right: 100, top: 100, bottom: height * scale },
                ...{ size: size * scale, running: true },
              },
            ]),
          print: () => {
            log.push("print");
            return Promise.resolve(new TextEncoder().encode(html));
          },
          close: () => Promise.resolve(),
        });
      },
      close: () => {
        log.push("close");
        return Promise.resolve();
      },
    });
}

/** Reads what `inventedBrowser` prints, and finds nothing wrong in it. */
export const readInventedPdf: ReadPdf = (bytes) => {
  const html = new TextDecoder().decode(bytes);
  const titles = html.match(/<h2 /gu) ?? [];
  const links = html.matchAll(/ href="([^"]*)"/gu);
  return Promise.resolve({
    pages: [{ width: 595, height: 842 }],
    text: visibleText(html),
    boxes: [],
    fonts: [{ name: "Invented-Regular", isEmbedded: true, isType3: false }],
    roles: ["Document", "H1", ...titles.map(() => "H2")],
    hasFields: false,
    links: [...links].map(([, address = ""]) => address),
  });
};
