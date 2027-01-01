import type { Cv, Text } from "../cv/format.ts";
import { fieldPath } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

export type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the changes of an application. All the rest is its own. */
export function adaptCv(cv: Cv, changes: Changes): Result<Cv, UnknownSkills> {
  const unknown = unknownSkills(changes.skills ?? [], cv);
  if (unknown.length === 0) return succeed(adaptAnyway(cv, changes));
  const fields = unknown.map(({ group, skill }) => {
    const place = skill === null ? ["name"] : ["keywords", skill];
    return fieldPath(["changes", "skills", group, ...place]);
  });
  return fail({ name: "cv-skill-unknown", fields });
}

/** The same, with the skills that the CV does not hold: the editor shows them to remove them. */
export function adaptAnyway(
  cv: Cv,
  { label, summary, skills, scale }: Changes,
): Cv {
  const { basics, sections } = cv;
  return {
    ...cv,
    scale: scale ?? cv.scale,
    basics: {
      ...basics,
      label: label ?? basics.label,
      ...(summary === undefined ? {} : { summary }),
    },
    sections: sections.map((section) =>
      section.type === "skills" && skills !== undefined
        ? { ...section, items: skills }
        : section,
    ),
  };
}

/** A skill, and where it is: a group that has no place in its keywords is the name of the group. */
export interface PlacedSkill {
  readonly text: Text;
  readonly group: number;
  readonly skill: number | null;
}

export function unknownSkills(skills: Skills, cv: Cv): PlacedSkill[] {
  const known = new Set(
    placed(skillsOf(cv) ?? []).map(({ text }) => wordsOf(text)),
  );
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
