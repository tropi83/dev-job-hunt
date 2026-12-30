import { contactTypes, type ContactType } from "../cv/format.ts";
import type { Disk } from "../disk.ts";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import { readDrawing } from "./drawing.ts";
import { readFont, type Font } from "./font.ts";
import {
  manifestFormat,
  type Area,
  type Manifest,
  type Titled,
} from "./manifest.ts";
import type { ThemeProblem } from "./problems.ts";
import { findRefused } from "./style-sheet.ts";

/** The bytes of each file, by its path in the theme, written with "/". */
export type ThemeFiles = ReadonlyMap<string, Uint8Array>;

export interface ThemeFont extends Font {
  readonly family: string;
  readonly weight: number;
  readonly bytes: Uint8Array;
}

export interface Drawing {
  readonly place: "page" | "title";
  /** The titles that receive it, or null for all of them. */
  readonly of: readonly Titled[] | null;
  readonly svg: string;
}

export interface Theme {
  readonly files: ThemeFiles;
  readonly style: string;
  readonly fonts: readonly ThemeFont[];
  readonly drawings: readonly Drawing[];
  readonly icons: Readonly<Record<ContactType, string>>;
  readonly area: Area;
}

type Reading<T> = Result<T, ThemeProblem>;

export async function loadTheme(
  folder: string,
  disk: Disk,
): Promise<Reading<Theme>> {
  const files = await disk.readFolder(folder);
  return files === null ? fail({ name: "theme-not-found" }) : readTheme(files);
}

export function readTheme(files: ThemeFiles): Reading<Theme> {
  const manifest = readManifest(files);
  if (!manifest.ok) return manifest;
  const style = readStyle(files);
  if (!style.ok) return style;
  const fonts = all(manifest.value.fonts.map((it) => readThemeFont(files, it)));
  if (!fonts.ok) return fonts;
  const shapes = readAllShapes(files, manifest.value);
  if (!shapes.ok) return shapes;
  const svg = (file: string) => shapes.value.get(file) ?? "";
  return succeed({
    files,
    style: style.value,
    fonts: fonts.value,
    drawings: manifest.value.drawings.map((it) => ({
      place: it.place,
      of: "of" in it ? (it.of ?? null) : null,
      svg: svg(it.file),
    })),
    icons: Object.fromEntries(
      contactTypes.map((type) => [type, svg(iconFile(type))]),
    ) as Record<ContactType, string>,
    area: manifest.value.area,
  });
}

function readManifest(files: ThemeFiles): Reading<Manifest> {
  const file = "theme.json";
  const json = parseJson(textOf(files, file) ?? "");
  if (json === undefined) return invalid(file);
  const { success, data, error } = manifestFormat.safeParse(json);
  return success ? succeed(data) : invalid(file, fieldsOf(error)[0]);
}

function readStyle(files: ThemeFiles): Reading<string> {
  const file = "style.css";
  const css = textOf(files, file);
  if (css === null) return invalid(file);
  const refused = findRefused(css);
  return refused === null ? succeed(css) : invalid(file, refused);
}

function readThemeFont(
  files: ThemeFiles,
  { family, weight, file }: Manifest["fonts"][number],
): Reading<ThemeFont> {
  const bytes = files.get(file);
  const font = bytes === undefined ? null : readFont(bytes);
  if (bytes === undefined || font === null) return invalid(file);
  return succeed({ ...font, family, weight, bytes });
}

/** The drawings and the icons, by file. An id that two of them share would mix their gradients. */
function readAllShapes(
  files: ThemeFiles,
  { drawings }: Manifest,
): Reading<Map<string, string>> {
  const svgs = new Map<string, string>();
  const seen = new Set<string>();
  const icons = contactTypes.map(iconFile);
  for (const file of new Set([...drawings.map((it) => it.file), ...icons])) {
    const source = textOf(files, file);
    if (source === null) return invalid(file);
    const shapes = readDrawing(source);
    if (!shapes.ok) return invalid(file, shapes.problem);
    const { svg, ids } = shapes.value;
    if (ids.some((id) => seen.has(id))) return invalid(file, "id");
    ids.forEach((id) => seen.add(id));
    svgs.set(file, svg);
  }
  return succeed(svgs);
}

function iconFile(type: ContactType): string {
  return `icons/${type}.svg`;
}

function textOf(files: ThemeFiles, file: string): string | null {
  const bytes = files.get(file);
  return bytes === undefined ? null : new TextDecoder().decode(bytes);
}

function invalid(
  file: string,
  refused: string | null = null,
): { ok: false; problem: ThemeProblem } {
  return fail({ name: "theme-invalid", file, refused });
}

/** Every value, or the first problem. */
function all<T>(results: readonly Reading<T>[]): Reading<T[]> {
  const values: T[] = [];
  for (const result of results) {
    if (!result.ok) return result;
    values.push(result.value);
  }
  return succeed(values);
}
