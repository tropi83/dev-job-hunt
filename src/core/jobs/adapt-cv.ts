import type { Cv, Text } from "../cv/format.ts";
import { fieldPath } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the title, the profile and the skills of an application. All the rest is its own. */
export function adaptCv(
  cv: Cv,
  { label, summary, skills }: Changes,
): Result<Cv, UnknownSkills> {
  const { basics, sections } = cv;
  if (skills !== undefined) {
    const fields = findUnknown(skills, cv);
    if (fields.length > 0) return fail({ name: "cv-skill-unknown", fields });
  }
  return succeed({
    ...cv,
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
  });
}

function findUnknown(skills: Skills, { sections }: Cv): string[] {
  const own = sections.flatMap((section) =>
    section.type === "skills" ? named(section.items) : [],
  );
  const known = new Set(own.map(({ skill }) => skill));
  return named(skills)
    .filter(({ skill }) => !known.has(skill))
    .map(({ path }) => fieldPath(["changes", "skills", ...path]));
}

/** Each text of these skills, the names of the groups too: one of them may be a skill. */
function named(skills: Skills) {
  return skills.flatMap(({ name, keywords = [] }, index) => [
    { skill: wordsOf(name), path: [index, "name"] },
    ...keywords.map((keyword, position) => ({
      skill: wordsOf(keyword),
      path: [index, "keywords", position],
    })),
  ]);
}

/** Two texts that only differ by their bold, their capitals or their spaces are the same skill. */
function wordsOf(text: Text): string {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces
    .map((it) => (typeof it === "string" ? it : "bold" in it ? it.bold : " "))
    .join("")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}
