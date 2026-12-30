import { contactTypes } from "../core/cv/format.ts";

const encoder = new TextEncoder();

/** The bytes of a font that only holds a name and a list of characters: enough to be read. */
export function inventedFont({
  name = "Invented-Regular",
  characters = "",
  format = 4,
}: {
  name?: string;
  characters?: string;
  format?: 4 | 12;
} = {}): Uint8Array {
  const codes = [
    ...new Set(Array.from(characters, (it) => it.codePointAt(0) ?? 0)),
  ].sort((a, b) => a - b);
  const table = format === 4 ? segments(codes) : groups(codes);
  // One table of characters, for Windows.
  const cmap = [...u16(0, 1, 3, format === 4 ? 1 : 10), ...u32(12), ...table];
  const letters = u16(...Array.from(name, (it) => it.charCodeAt(0)));
  const names = [
    ...u16(0, 1, 18),
    ...u16(3, 1, 0x409, 6, letters.length, 0),
    ...letters,
  ];
  const start = 12 + 2 * 16;
  return new Uint8Array([
    ...u32(0x00010000),
    ...u16(2, 0, 0, 0),
    ...[...encoder.encode("cmap"), ...u32(0, start, cmap.length)],
    ...[
      ...encoder.encode("name"),
      ...u32(0, start + cmap.length, names.length),
    ],
    ...cmap,
    ...names,
  ]);
}

function segments(codes: readonly number[]): number[] {
  const all = [...codes, 0xffff];
  const count = all.length;
  return [
    ...u16(4, 16 + 8 * count, 0, 2 * count, 0, 0, 0),
    ...u16(...all),
    ...u16(0),
    ...u16(...all),
    // The glyph of each character is 1, and the last segment gives the missing glyph, 0.
    ...u16(...codes.map((code) => (1 - code) & 0xffff), 1),
    ...u16(...all.map(() => 0)),
  ];
}

function groups(codes: readonly number[]): number[] {
  return [
    ...u16(12, 0),
    ...u32(16 + 12 * codes.length, 0, codes.length),
    ...codes.flatMap((code) => u32(code, code, 1)),
  ];
}

function u16(...values: readonly number[]): number[] {
  return values.flatMap((it) => [(it >>> 8) & 0xff, it & 0xff]);
}

function u32(...values: readonly number[]): number[] {
  return values.flatMap((it) => u16(it >>> 16, it & 0xffff));
}

const drawing = '<svg viewBox="0 0 24 24"><path d="M3 7h9"/></svg>';

export const inventedManifest = {
  version: 1,
  fonts: [{ family: "Invented", weight: 400, file: "fonts/regular.ttf" }],
  drawings: [
    { place: "page", file: "drawings/page.svg" },
    { place: "title", of: ["work"], file: "drawings/title.svg" },
  ],
  area: { left: 40, right: 555, top: 30, bottom: [[0, 800]] },
};

/** The files of a small theme that is accepted. A change replaces a file, and null removes it. */
export function inventedTheme(
  changes: Readonly<Record<string, string | Uint8Array | null>> = {},
): Map<string, Uint8Array> {
  const files: Record<string, string | Uint8Array | null> = {
    "theme.json": JSON.stringify(inventedManifest),
    "style.css": ".cv { color: navy }",
    "fonts/regular.ttf": inventedFont({ characters: "abc" }),
    "drawings/page.svg": drawing,
    "drawings/title.svg": drawing,
    ...Object.fromEntries(
      contactTypes.map((type) => [`icons/${type}.svg`, drawing]),
    ),
    ...changes,
  };
  return new Map(
    Object.entries(files).flatMap(([path, content]) => {
      if (content === null) return [];
      return [
        [path, typeof content === "string" ? encoder.encode(content) : content],
      ];
    }),
  );
}

/** The files of the small theme in this folder, with a font that has the letters of English. */
export function themeIn(
  folder: string,
  changes: Parameters<typeof inventedTheme>[0] = {},
): Record<string, Uint8Array> {
  const characters = Array.from({ length: 95 }, (_, index) =>
    String.fromCharCode(32 + index),
  ).join("");
  const font = inventedFont({ characters });
  const files = inventedTheme({ "fonts/regular.ttf": font, ...changes });
  return Object.fromEntries(
    [...files].map(([path, bytes]) => [`${folder}/${path}`, bytes]),
  );
}
