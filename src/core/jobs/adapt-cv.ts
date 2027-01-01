import type { Cv, Section, Text } from "../cv/format.ts";
import { fieldPath, isSame } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold, and that the person did not add. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

export type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the changes of an application. All the rest is its own. */
export function adaptCv(cv: Cv, changes: Changes): Result<Cv, UnknownSkills> {
  const refused = refusedSkills(changes, cv);
  if (refused.length === 0) return succeed(adaptAnyway(cv, changes));
  const part = changes.sections?.findIndex(({ type }) => type === "skills");
  const list =
    changes.skills === undefined
      ? ["sections", part ?? 0, "items"]
      : ["skills"];
  const fields = refused.map(({ group, skill }) => {
    const place = skill === null ? ["name"] : ["keywords", skill];
    return fieldPath(["changes", ...list, group, ...place]);
  });
  return fail({ name: "cv-skill-unknown", fields });
}

/** The same, with the skills that are refused: the editor shows them. */
export function adaptAnyway(cv: Cv, changes: Changes): Cv {
  const { contactsTitle: ownTitle, summary: ownSummary, ...own } = cv.basics;
  const { contactsTitle = ownTitle, summary = ownSummary } = changes;
  return {
    ...cv,
    scale: changes.scale ?? cv.scale,
    basics: {
      firstName: changes.firstName ?? own.firstName,
      lastName: changes.lastName ?? own.lastName,
      label: changes.label ?? own.label,
      ...(isThere(contactsTitle) ? { contactsTitle } : {}),
      contacts: changes.contacts ?? own.contacts,
      ...(isThere(summary) ? { summary } : {}),
    },
    sections: sectionsOf(cv, changes),
  };
}

/** The other way: what an application has to hold to give this sheet. */
export function changesBetween(cv: Cv, sheet: Cv): Changes {
  const [own, now] = [cv.basics, sheet.basics];
  const typesOf = (sections: readonly Section[]) =>
    sections.map(({ type }) => type);
  const ownTypes = typesOf(cv.sections);
  const changed = sheet.sections.filter(
    (it) => !cv.sections.some((section) => isSame(section, it)),
  );
  const title = cv.sections.find(({ type }) => type === "skills")?.title;
  const skills = changed.find(
    (it) => it.type === "skills" && it.title === title,
  );
  const sections = changed.filter((it) => it !== skills);
  const others = typesOf(sections).filter((type) => !ownTypes.includes(type));
  const order = typesOf(sheet.sections);
  return {
    ...ifChanged("firstName", now.firstName, own.firstName),
    ...ifChanged("lastName", now.lastName, own.lastName),
    ...ifChanged("label", now.label, own.label),
    ...ifChanged(
      "contactsTitle",
      now.contactsTitle ?? null,
      own.contactsTitle ?? null,
    ),
    ...ifChanged("contacts", now.contacts, own.contacts),
    ...ifChanged("summary", now.summary ?? null, own.summary ?? null),
    ...(skills?.type === "skills" ? { skills: skills.items } : {}),
    ...ifChanged("sections", sections, []),
    ...ifChanged("order", order, [...ownTypes, ...others]),
    ...ifChanged("scale", sheet.scale, cv.scale),
  };
}

function ifChanged<K extends string, T>(key: K, now: T, own: T) {
  return (isSame(now, own) ? {} : { [key]: now }) as Partial<Record<K, T>>;
}

function isThere<T>(it: T | null | undefined): it is T {
  return it !== null && it !== undefined;
}

function sectionsOf(
  cv: Cv,
  { skills, sections = [], order }: Changes,
): Section[] {
  const shown = cv.sections.map((own): Section => {
    if (own.type === "skills" && skills !== undefined) {
      return { ...own, items: skills };
    }
    return sections.find(({ type }) => type === own.type) ?? own;
  });
  const others = sections.filter(
    ({ type }) => !shown.some((it) => it.type === type),
  );
  const all = [...shown, ...others];
  if (skills !== undefined && skillsOf(cv) === null) {
    // The CV lost the title of this part: it has to be written.
    all.push({ type: "skills", title: "", items: skills });
  }
  return order === undefined
    ? all
    : order.flatMap((type) => all.find((it) => it.type === type) ?? []);
}

/** The skills of an application that neither its CV nor the person gave. */
export function refusedSkills(changes: Changes, cv: Cv): PlacedSkill[] {
  const { skills, sections = [], added = [] } = changes;
  // Without their part in the CV, they have no title to be drawn under.
  if (skills !== undefined && skillsOf(cv) === null) return placed(skills);
  const part = sections.find((it) => it.type === "skills");
  const accepted = new Set(added.map(wordsOf));
  return unknownSkills(skills ?? part?.items ?? [], cv).filter(
    ({ text }) => !accepted.has(wordsOf(text)),
  );
}

/** A skill, and where it is: a group that has no place in its keywords is the name of the group. */
export interface PlacedSkill {
  readonly text: Text;
  readonly group: number;
  readonly skill: number | null;
}

/** Those that the CV does not hold. One that is being written has no word yet. */
export function unknownSkills(skills: Skills, cv: Cv): PlacedSkill[] {
  const known = new Set([
    "",
    ...placed(skillsOf(cv) ?? []).map(({ text }) => wordsOf(text)),
  ]);
  return placed(skills).filter(({ text }) => !known.has(wordsOf(text)));
}

/** The skills of a CV, or null when it has no section for them. */
export function skillsOf({ sections }: Cv): Skills | null {
  return sections.find((it) => it.type === "skills")?.items ?? null;
}

/** Each text of these skills, the names of the groups too: one of them may be a skill. */
function placed(skills: Skills): PlacedSkill[] {
  return skills.flatMap(({ name, keywords = [] }, group) => [
    { text: name, group, skill: null },
    ...keywords.map((text, skill) => ({ text, group, skill })),
  ]);
}

/** Two texts that only differ by their bold, their capitals or their spaces are the same skill. */
export function wordsOf(text: Text): string {
  return lettersOf(text)
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/** A text without its bold. */
export function lettersOf(text: Text): string {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces
    .map((it) => (typeof it === "string" ? it : "bold" in it ? it.bold : " "))
    .join("");
}
