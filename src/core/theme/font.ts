export interface Font {
  /** The name that a PDF gives to the font. */
  readonly postScriptName: string;
  /** The code of each character that the font can draw. */
  readonly characters: ReadonlySet<number>;
}

const lastCharacter = 0x10ffff;

/** Reads a .ttf or .otf file, or gives null. A compressed font is not read. */
export function readFont(bytes: Uint8Array): Font | null {
  try {
    const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tables = readTables(file);
    const cmap = tables.get("cmap");
    const name = tables.get("name");
    if (cmap === undefined || name === undefined) return null;
    const postScriptName = readPostScriptName(file, name);
    const characters = readCharacters(file, cmap);
    if (postScriptName === null || characters === null) return null;
    return { postScriptName, characters };
  } catch (error) {
    // The file ends too early, or points outside of itself.
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** Where each table starts, by its name. */
function readTables(file: DataView): Map<string, number> {
  const count = file.getUint16(4);
  const tables = new Map<string, number>();
  for (let index = 0; index < count; index += 1) {
    const at = 12 + 16 * index;
    const letters = [0, 1, 2, 3].map((it) => file.getUint8(at + it));
    tables.set(String.fromCharCode(...letters), file.getUint32(at + 8));
  }
  return tables;
}

function readPostScriptName(file: DataView, table: number): string | null {
  const count = file.getUint16(table + 2);
  const texts = table + file.getUint16(table + 4);
  for (let index = 0; index < count; index += 1) {
    const at = table + 6 + 12 * index;
    const isForWindows = file.getUint16(at) === 3;
    if (!isForWindows || file.getUint16(at + 6) !== 6) continue;
    const length = file.getUint16(at + 8) / 2;
    const start = texts + file.getUint16(at + 10);
    return Array.from({ length }, (_, it) =>
      String.fromCharCode(file.getUint16(start + 2 * it)),
    ).join("");
  }
  return null;
}

function readCharacters(file: DataView, table: number): Set<number> | null {
  const count = file.getUint16(table + 2);
  const starts = Array.from(
    { length: count },
    (_, index) => table + file.getUint32(table + 8 + 8 * index),
  );
  // Format 12 holds every character, format 4 the first 65,536.
  const whole = starts.find((it) => file.getUint16(it) === 12);
  if (whole !== undefined) return readGroups(file, whole);
  const first = starts.find((it) => file.getUint16(it) === 4);
  return first === undefined ? null : readSegments(file, first);
}

function readGroups(file: DataView, table: number): Set<number> {
  const characters = new Set<number>();
  const count = file.getUint32(table + 12);
  for (let index = 0; index < count; index += 1) {
    const at = table + 16 + 12 * index;
    const [start, end] = [file.getUint32(at), file.getUint32(at + 4)];
    if (end > lastCharacter) throw new RangeError("Not a character");
    const glyph = file.getUint32(at + 8);
    for (let code = start; code <= end; code += 1) {
      if (glyph + code - start !== 0) characters.add(code);
    }
  }
  return characters;
}

function readSegments(file: DataView, table: number): Set<number> {
  const characters = new Set<number>();
  const size = file.getUint16(table + 6);
  for (let at = table + 14; at < table + 14 + size; at += 2) {
    const end = file.getUint16(at);
    const start = file.getUint16(at + size + 2);
    const delta = file.getUint16(at + 2 * size + 2);
    const offsetAt = at + 3 * size + 2;
    const offset = file.getUint16(offsetAt);
    for (let code = start; code <= end; code += 1) {
      const glyph =
        offset === 0
          ? code
          : file.getUint16(offsetAt + offset + 2 * (code - start));
      const isMissing = glyph === 0 && offset !== 0;
      if (!isMissing && ((glyph + delta) & 0xffff) !== 0) characters.add(code);
    }
  }
  return characters;
}
