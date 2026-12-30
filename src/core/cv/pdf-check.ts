import type { PdfContent } from "../pdf.ts";

export type PdfCheck = "page" | "area" | "text" | "fonts" | "tags";

interface Expected {
  readonly texts: readonly { readonly text: string }[];
  readonly titles: number;
}

/** A4, in points. */
const sheet = { width: 595.28, height: 841.89 };

/** The first check that a PDF fails, or null. It never says what the PDF holds. */
export function checkPdf(
  pdf: PdfContent,
  page: Expected,
  fonts: readonly { readonly postScriptName: string }[],
): PdfCheck | null {
  const names = fonts.map(({ postScriptName }) => postScriptName);
  const passed: readonly [PdfCheck, boolean][] = [
    ["page", isOneSheet(pdf.pages)],
    ["area", pdf.boxes.every(isOnSheet)],
    [
      "text",
      flatten(pdf.text) === flatten(page.texts.map((it) => it.text).join("")),
    ],
    ["fonts", pdf.fonts.every((font) => isAccepted(font, names))],
    ["tags", areRight(pdf, page.titles)],
  ];
  return passed.find(([, isRight]) => !isRight)?.[0] ?? null;
}

function isOneSheet(pages: PdfContent["pages"]): boolean {
  const [page] = pages;
  return (
    page !== undefined &&
    pages.length === 1 &&
    Math.abs(page.width - sheet.width) < 1 &&
    Math.abs(page.height - sheet.height) < 1
  );
}

function isOnSheet(box: PdfContent["boxes"][number]): boolean {
  return (
    box.left >= 0 &&
    box.top >= 0 &&
    box.right <= sheet.width &&
    box.bottom <= sheet.height
  );
}

/** A theme may show capitals, and a PDF does not keep every space nor every separate letter. */
function flatten(text: string): string {
  return text.normalize("NFKC").toUpperCase().replace(/\s+/gu, "");
}

/** Chrome only keeps a part of each font, and writes six letters before its name. */
function isAccepted(
  { name, isEmbedded, isType3 }: PdfContent["fonts"][number],
  names: readonly string[],
): boolean {
  const own = name?.replace(/^[A-Z]{6}\+/u, "");
  return isEmbedded && !isType3 && own !== undefined && names.includes(own);
}

function areRight({ roles, hasFields }: PdfContent, titles: number): boolean {
  return (
    roles.filter((role) => role === "H2").length === titles &&
    roles.includes("H1") &&
    !roles.includes("Figure") &&
    !roles.includes("Form") &&
    !hasFields
  );
}
