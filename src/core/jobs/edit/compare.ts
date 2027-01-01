import { cleanText } from "../../cv/edit/clean-text.ts";
import { itemFields, type ItemKind } from "../../cv/edit/item-fields.ts";
import type { Cv, Section, Text } from "../../cv/format.ts";
import { isSame } from "../../json.ts";
import { lettersOf, wordsOf } from "../adapt-cv.ts";

/** A text of the sheet, and the one of the CV that it stands for. */
export interface ComparedText {
  /** Its field on the sheet. */
  readonly field: string;
  /** What the CV says, or null when it has nothing like it. */
  readonly before: Text | null;
  /** The field of this text in the CV. */
  readonly own: string | null;
  readonly isSame: boolean;
}

/** What the CV holds, and not the sheet. */
export interface LeftOut {
  /** Its field in the CV. */
  readonly field: string;
  /** What to call it. */
  readonly text: string;
  readonly value: unknown;
  /** Where it goes back on the sheet: a list, or a field when `at` is null. */
  readonly to: string;
  readonly at: number | null;
}

export interface Comparison {
  readonly texts: readonly ComparedText[];
  readonly left: readonly LeftOut[];
}

/** What can be taken from the CV again, whole. */
export type Part = keyof Cv["basics"] | Section["type"] | "order" | "scale";

type Item = Readonly<Record<string, unknown>>;
type Compare<T> = (
  field: string,
  now: T,
  own: string | null,
  before: T | undefined,
) => void;

interface Lists<T> {
  readonly list: string;
  readonly now: readonly T[];
  readonly ownList: string | null;
  readonly own: readonly T[];
}

const lineKeys = ["keywords", "highlights", "lines"];

/** Compares a sheet with the one of the CV. Nothing says where a line comes from: it is guessed. */
export function compareSheets(cv: Cv, sheet: Cv): Comparison {
  const texts: ComparedText[] = [];
  const left: LeftOut[] = [];

  const compareText: Compare<Text | undefined> = (field, now, own, before) => {
    if (now !== undefined) {
      // A text that was just added says nothing yet.
      if (before === undefined && lettersOf(now) === "") return;
      const isTheSame =
        before !== undefined && isSame(cleanText(now), cleanText(before));
      const from = before === undefined ? null : own;
      texts.push({
        field,
        before: before ?? null,
        own: from,
        isSame: isTheSame,
      });
    } else if (before !== undefined && own !== null) {
      const text = lettersOf(before);
      left.push({ field: own, text, value: before, to: field, at: null });
    }
  };

  function compareList<T>(
    { list, now, ownList, own }: Lists<T>,
    pairs: readonly (number | null)[],
    nameOf: (item: T) => string,
    compare: Compare<T>,
  ) {
    const ownField = (index: number) => `${ownList ?? ""}[${String(index)}]`;
    now.forEach((item, index) => {
      const pair = pairs[index] ?? null;
      compare(
        `${list}[${String(index)}]`,
        item,
        pair === null ? null : ownField(pair),
        pair === null ? undefined : own[pair],
      );
    });
    let at = 0;
    own.forEach((value, index) => {
      const place = pairs.indexOf(index);
      // It goes back after the one that comes before it in the CV.
      if (place >= 0) at = place + 1;
      else {
        const field = ownField(index);
        left.push({ field, text: nameOf(value), value, to: list, at });
      }
    });
  }

  function compareItems(kind: ItemKind, lists: Lists<Item>) {
    const { shown } = itemFields[kind];
    const heads = shown.filter((key) => !lineKeys.includes(key));
    const namesIn = (item: Item, keys: readonly string[]) =>
      keys
        .map((key) => lettersOf((item[key] as Text | undefined) ?? ""))
        .filter((it) => it !== "")
        .join(", ");
    const pairs = pairsOf(
      lists.own.map((it) => namesIn(it, heads)),
      lists.now.map((it) => namesIn(it, heads)),
    );
    const names = heads.filter((key) => key !== "dates");
    compareList(
      lists,
      pairs,
      (it) => namesIn(it, names),
      (field, now, own, before) => {
        for (const key of shown) {
          const ownField = own === null ? null : `${own}.${key}`;
          if (lineKeys.includes(key)) {
            compareLines({
              ...{ list: `${field}.${key}`, ownList: ownField },
              now: (now[key] as Text[] | undefined) ?? [],
              own: (before?.[key] as Text[] | undefined) ?? [],
            });
          } else {
            const text = now[key] as Text | undefined;
            const ownText = before?.[key] as Text | undefined;
            compareText(`${field}.${key}`, text, ownField, ownText);
          }
        }
      },
    );
  }

  function compareLines(lists: Lists<Text>) {
    const pairs = pairsOf(lists.own.map(lettersOf), lists.now.map(lettersOf));
    compareList(lists, pairs, lettersOf, compareText);
  }

  const compareSection: Compare<Section> = (field, now, own, before) => {
    const inOwn = (name: string) => (own === null ? null : `${own}.${name}`);
    compareText(`${field}.title`, now.title, inOwn("title"), before?.title);
    if (now.type === "skills") {
      const known = skillTexts(before, own ?? "");
      for (const { field: place, text } of skillTexts(now, field)) {
        const same = known.find((it) => wordsOf(it.text) === wordsOf(text));
        compareText(place, text, same?.field ?? null, same?.text);
      }
    } else if (now.type === "other") {
      compareLines({
        ...{ list: `${field}.lines`, now: now.lines },
        ownList: inOwn("lines"),
        own: before?.type === "other" ? before.lines : [],
      });
    } else {
      compareItems(now.type, {
        ...{ list: `${field}.items`, now: now.items },
        ownList: inOwn("items"),
        own: before !== undefined && "items" in before ? before.items : [],
      });
    }
  };

  const [own, now] = [cv.basics, sheet.basics];
  for (const key of [
    "firstName",
    "lastName",
    "label",
    "contactsTitle",
  ] as const) {
    compareText(`basics.${key}`, now[key], `basics.${key}`, own[key]);
  }
  const contacts = "basics.contacts";
  compareItems("contact", {
    ...{ list: contacts, now: now.contacts },
    ...{ ownList: contacts, own: own.contacts },
  });
  const profile = "basics.summary";
  if (now.summary !== undefined) {
    for (const key of ["title", "text"] as const) {
      const field = `${profile}.${key}`;
      compareText(field, now.summary[key], field, own.summary?.[key]);
    }
  } else if (own.summary !== undefined) {
    const { title: text } = own.summary;
    const value = own.summary;
    left.push({ field: profile, text, value, to: profile, at: null });
  }
  const typed = sheet.sections.map(({ type }) =>
    cv.sections.findIndex((it) => it.type === type),
  );
  compareList(
    {
      ...{ list: "sections", now: sheet.sections },
      ...{ ownList: "sections", own: cv.sections },
    },
    typed.map((index) => (index < 0 ? null : index)),
    ({ title }) => title,
    compareSection,
  );
  return { texts, left };
}

/** Each skill of a part, and the names of its groups, with their fields. */
function skillTexts(part: Section | undefined, path: string) {
  if (part?.type !== "skills") return [];
  return part.items.flatMap(({ name, keywords = [] }, group) => {
    const item = `${path}.items[${String(group)}]`;
    return [
      { field: `${item}.name`, text: name },
      ...keywords.map((text, index) => ({
        field: `${item}.keywords[${String(index)}]`,
        text,
      })),
    ];
  });
}

/**
 * For each text, the place of the one that it comes from, or null. First those that are the same,
 * then those that share most words, then those that stand alone between the same two pairs.
 */
export function pairsOf(
  own: readonly string[],
  now: readonly string[],
): (number | null)[] {
  const pairs = now.map((): number | null => null);
  const isFree = (index: number) => !pairs.includes(index);
  now.forEach((text, index) => {
    const same = own.findIndex((it, at) => it === text && isFree(at));
    if (same >= 0) pairs[index] = same;
  });

  const alike = now.flatMap((text, index) =>
    own.map((it, at) => ({ index, at, likeness: likenessOf(it, text) })),
  );
  const distance = (it: (typeof alike)[number]) => Math.abs(it.index - it.at);
  alike.sort((a, b) => b.likeness - a.likeness || distance(a) - distance(b));
  for (const { index, at, likeness } of alike) {
    if (likeness > 0 && pairs[index] === null && isFree(at)) pairs[index] = at;
  }

  for (let start = 0; start < now.length; start++) {
    const next = pairs.findIndex((it, index) => index >= start && it !== null);
    const end = next < 0 ? now.length : next;
    const first = start === 0 ? 0 : (pairs[start - 1] ?? 0) + 1;
    const last = next < 0 ? own.length : (pairs[next] ?? 0);
    const places = own.map((_, at) => at).slice(first, Math.max(first, last));
    if (places.every(isFree)) {
      places.slice(0, end - start).forEach((at, index) => {
        pairs[start + index] = at;
      });
    }
    start = end;
  }
  return pairs;
}

/** From 0 to 1, by the words that two texts share: 0 under half of those of the shorter one. */
function likenessOf(one: string, other: string): number {
  const wordsIn = (it: string): string[] =>
    it.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const words = wordsIn(one);
  const others = wordsIn(other);
  const left = [...others];
  const shared = words.filter((word) => {
    const at = left.indexOf(word);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
  const isAlike = shared * 2 >= Math.min(words.length, others.length);
  return isAlike && shared > 0
    ? (shared * 2) / (words.length + others.length)
    : 0;
}

/** The parts that are in both, and that are not the same. */
export function differingParts(
  cv: Cv,
  sheet: Cv,
): { readonly what: Part; readonly isMoved: boolean }[] {
  const partsOf = ({ basics, sections, scale }: Cv): [Part, unknown][] => [
    ...(Object.entries(basics) as [Part, unknown][]),
    ...sections.map((it): [Part, unknown] => [it.type, it]),
    ["order", typesIn(sections)],
    ["scale", scale],
  ];
  const typesIn = (sections: Cv["sections"]) =>
    sections
      .map(({ type }) => type)
      .filter((type) =>
        [cv, sheet].every((it) => it.sections.some((own) => own.type === type)),
      );
  const own = new Map(partsOf(cv));
  const differing = partsOf(sheet).filter(
    ([what, value]) => own.has(what) && !isSame(value, own.get(what)),
  );
  return partsOf(cv).flatMap(([what, value]) => {
    const now = differing.find(([name]) => name === what);
    if (now === undefined) return [];
    return [{ what, isMoved: isSame(unordered(now[1]), unordered(value)) }];
  });
}

/** The same content for two lists that only differ by their order. */
function unordered(it: unknown): unknown {
  if (Array.isArray(it)) {
    return it.map((item) => JSON.stringify(unordered(item))).toSorted();
  }
  if (typeof it !== "object" || it === null) return it;
  return Object.fromEntries(
    Object.entries(it).map(([key, own]) => [key, unordered(own)]),
  );
}
