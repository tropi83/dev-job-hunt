import { fail, succeed, type Result } from "../result.ts";

export interface Shapes {
  /** Written again from what was read: nothing else can be in it. */
  readonly svg: string;
  readonly ids: readonly string[];
}

const allowedTags = new Set(
  (
    "svg g path rect circle ellipse line polyline polygon " +
    "defs clipPath linearGradient radialGradient stop"
  ).split(" "),
);

const allowedAttributes = new Set(
  (
    "xmlns viewBox preserveAspectRatio width height x y x1 x2 y1 y2 cx cy r rx ry fx fy d points " +
    "id class transform opacity fill fill-opacity fill-rule clip-path clip-rule clipPathUnits " +
    "stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit " +
    "stroke-dasharray stroke-dashoffset gradientUnits gradientTransform spreadMethod " +
    "offset stop-color stop-opacity"
  ).split(" "),
);

/** Reads an SVG file that only holds shapes. Otherwise, gives the first thing that is refused. */
export function readDrawing(file: string): Result<Shapes, string> {
  const source = file
    .replace(/^\ufeff?\s*<\?xml[^>]*\?>/u, "")
    .replace(/<!--[\s\S]*?-->/gu, "");
  const open: string[] = [];
  const ids: string[] = [];
  let svg = "";
  // Each token is a tag, or what stands between two tags.
  for (const [token] of source.matchAll(/<[^>]*>?|[^<]+/gu)) {
    if (token.trim() === "") continue;
    const tag = readTag(token);
    if (tag === null) return fail(token.trim());
    const isRoot = open.length === 0;
    if (tag.closes) {
      if (open.pop() !== tag.name) return fail(token);
      svg += `</${tag.name}>`;
      continue;
    }
    const isInPlace = isRoot
      ? tag.name === "svg" && svg === ""
      : tag.name !== "svg";
    if (!allowedTags.has(tag.name) || !isInPlace) return fail(`<${tag.name}>`);
    const attributes = isRoot
      ? [["aria-hidden", "true"] as const, ...tag.attributes]
      : tag.attributes;
    const wrong = tag.attributes.find((it) => !isAllowed(it));
    if (wrong !== undefined) return fail(wrong[0]);
    ids.push(
      ...tag.attributes
        .filter(([name]) => name === "id")
        .map(([, value]) => value),
    );
    const written = attributes.map(([name, value]) => ` ${name}="${value}"`);
    svg += `<${tag.name}${written.join("")}>`;
    if (tag.isEmpty) svg += `</${tag.name}>`;
    else open.push(tag.name);
  }
  const unclosed = open.at(-1);
  if (unclosed !== undefined) return fail(`<${unclosed}>`);
  return svg === "" ? fail("(empty)") : succeed({ svg, ids });
}

type Attribute = readonly [name: string, value: string];

interface Tag {
  readonly name: string;
  readonly closes: boolean;
  readonly isEmpty: boolean;
  readonly attributes: readonly Attribute[];
}

function readTag(token: string): Tag | null {
  const closing = /^<\/([A-Za-z]+)\s*>$/u.exec(token)?.[1];
  if (closing !== undefined) {
    return { name: closing, closes: true, isEmpty: false, attributes: [] };
  }
  const [, name, rest = "", slash] =
    /^<([A-Za-z]+)([^>]*?)(\/?)>$/u.exec(token) ?? [];
  if (name === undefined) return null;
  const pattern = /\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;
  const attributes = [...rest.matchAll(pattern)].map(
    ([, key = "", double, single]): Attribute => [key, double ?? single ?? ""],
  );
  // Something that is not an attribute is left once they are all removed.
  if (rest.replace(pattern, "").trim() !== "") return null;
  return { name, closes: false, isEmpty: slash === "/", attributes };
}

/** A filling may name a gradient of the same drawing, and nothing else. */
function isAllowed([name, value]: Attribute): boolean {
  return (
    allowedAttributes.has(name) &&
    !/["&\\]/u.test(value) &&
    !/url\(/iu.test(value.replace(/url\(#[\w-]+\)/gu, ""))
  );
}
