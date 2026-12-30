import type * as Pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PdfContent, ReadPdf } from "../core/pdf.ts";

export const readPdf: ReadPdf = async (bytes) => {
  const pdfjs = await withoutWarnings(
    isStartWarning,
    () => import("pdfjs-dist/legacy/build/pdf.mjs"),
  );
  return await withoutWarnings(isGradientWarning, () => readWith(pdfjs, bytes));
};

async function readWith(
  pdfjs: typeof Pdfjs,
  bytes: Uint8Array,
): Promise<PdfContent> {
  // pdfjs-dist keeps the bytes that it receives for itself, and refuses those of Node: it gets a copy.
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    fontExtraProperties: true,
  });
  try {
    const pdf = await task.promise;
    const pages = await Promise.all(
      Array.from({ length: pdf.numPages }, async (_, index) =>
        readPage(await pdf.getPage(index + 1), pdfjs.OPS.setFont),
      ),
    );
    return {
      pages: pages.map(({ size }) => size),
      text: pages.map(({ text }) => text).join("\n"),
      boxes: pages.flatMap(({ boxes }) => boxes),
      fonts: pages.flatMap(({ fonts }) => fonts),
      roles: pages.flatMap(({ roles }) => roles),
      hasFields: (await pdf.getFieldObjects()) !== null,
      links: pages.flatMap(({ links }) => links),
    };
  } finally {
    await task.destroy();
  }
}

async function readPage(page: Pdfjs.PDFPageProxy, setFont: number) {
  const { width, height } = page.getViewport({ scale: 1 });
  // The fonts are only known once the operations of the page are read.
  const { fnArray, argsArray } = await page.getOperatorList();
  const operations: readonly unknown[][] = argsArray;
  const fontIds = new Set(
    fnArray.flatMap((operation, index) =>
      operation === setFont ? [String(operations[index]?.[0])] : [],
    ),
  );
  const { items } = await page.getTextContent();
  const texts = items.filter((item) => "str" in item);
  return {
    size: { width, height },
    text: texts.map(({ str, hasEOL }) => str + (hasEOL ? "\n" : "")).join(""),
    boxes: texts
      .filter(({ str }) => str.trim() !== "")
      .map((item) => {
        const [left = 0, baseline = 0] = (
          item.transform as readonly number[]
        ).slice(4);
        const bottom = height - baseline;
        return {
          left,
          right: left + item.width,
          top: bottom - item.height,
          bottom,
        };
      }),
    fonts: [...fontIds].map((id) => readFont(page.commonObjs.get(id))),
    roles: rolesOf((await page.getStructTree()) as Tag | null),
    links: (await page.getAnnotations()).flatMap(addressOf),
  };
}

/** What pdfjs-dist gives for a font, whose type it does not describe. */
function readFont(font: unknown): PdfContent["fonts"][number] {
  const { name, missingFile, isType3Font } = font as {
    readonly name?: string;
    readonly missingFile?: boolean;
    readonly isType3Font?: boolean;
  };
  return {
    name: name ?? null,
    isEmbedded: missingFile !== true,
    isType3: isType3Font === true,
  };
}

/** `unsafeUrl` is what the PDF holds: `url` leaves out the addresses that pdfjs-dist would not open. */
function addressOf(annotation: unknown): string[] {
  const { subtype, unsafeUrl } = annotation as {
    readonly subtype?: string;
    readonly unsafeUrl?: string;
  };
  return subtype === "Link" ? [unsafeUrl ?? ""] : [];
}

interface Tag {
  readonly role?: string;
  readonly children?: readonly Tag[];
}

function rolesOf(tag: Tag | null): string[] {
  if (tag === null) return [];
  const own = tag.role === undefined ? [] : [tag.role];
  return [...own, ...(tag.children ?? []).flatMap(rolesOf)];
}

const startWarnings = [
  'Warning: Cannot load "@napi-rs/canvas" package',
  "Warning: Cannot polyfill `DOMMatrix`",
  "Warning: Cannot polyfill `Path2D`",
];

/** When it is loaded, pdfjs-dist says that it cannot draw, which nobody asks of it. */
export function isStartWarning(text: string): boolean {
  return startWarnings.some((start) => text.startsWith(start));
}

/** Given for a gradient with transparency: pdfjs-dist computes it in another way, and nothing that is read changes. */
export const gradientWarning =
  "Warning: Failed to compile PostScript function to wasm, falling back to JS";

export function isGradientWarning(text: string): boolean {
  return text === gradientWarning;
}

/** Any other warning is shown. It changes the console for a time, so it runs once at a time. */
export async function withoutWarnings<T>(
  isKnown: (text: string) => boolean,
  work: () => Promise<T>,
): Promise<T> {
  const { warn } = console;
  console.warn = (...parts: unknown[]) => {
    if (!isKnown(String(parts[0]))) warn(...parts);
  };
  try {
    return await work();
  } finally {
    console.warn = warn;
  }
}
