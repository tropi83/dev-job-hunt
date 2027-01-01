import { z } from "zod";
import { insertIn } from "../../cv/edit/change-cv.ts";
import { cleanText } from "../../cv/edit/clean-text.ts";
import type { Cv, Text } from "../../cv/format.ts";
import {
  adaptAnyway,
  lettersOf,
  refusedSkills,
  skillsOf,
  unknownSkills,
  wordsOf,
  type Skills,
} from "../adapt-cv.ts";
import type { Changes } from "../application.ts";
import { compareSheets } from "./compare.ts";

const index = z.int().min(0);

/** What a page may ask of the skills, beside what it writes on the sheet. */
export const skillActions = [
  /** `skill` is the `words` of one of the CV that is left out. */
  z.strictObject({ do: z.literal("tick"), skill: z.string() }),
  /** Without `skill`, the whole group. */
  z.strictObject({
    do: z.literal("leave"),
    group: index,
    skill: index.optional(),
  }),
  z.strictObject({
    do: z.literal("moveSkill"),
    group: index,
    from: index,
    to: index,
  }),
  z.strictObject({ do: z.literal("moveGroup"), from: index, to: index }),
  /** `group` is the name of a group, which is added when there is none. */
  z.strictObject({
    do: z.literal("addSkill"),
    group: z.string(),
    skill: z.string(),
  }),
] as const;

export type SkillAction = z.output<(typeof skillActions)[number]>;

/** A skill, or a group, without bold. */
interface Shown {
  readonly text: string;
  /** The same for two texts that are the same skill. */
  readonly words: string;
  /** Its place on the sheet, or null when it is left out. */
  readonly at: number | null;
  /** Whether the CV holds it. The person added the others. */
  readonly isOwn: boolean;
}

export interface ShownSkills {
  /** Those that neither the CV nor the person gave. `skill` is null for the name of a group. */
  readonly refused: readonly (Pick<Shown, "text" | "words"> & {
    readonly group: number;
    readonly skill: number | null;
  })[];
  /** The groups of the sheet, in its order, then those of the CV that it does not show. */
  readonly groups: readonly (Omit<Shown, "text" | "words"> & {
    readonly name: string;
    /** Those of the sheet, then those of the CV that are left out. */
    readonly skills: readonly Shown[];
  })[];
  /** Whether the CV has a place for one more skill. */
  readonly canShare: boolean;
}

/** All the skills that an application has or could have. */
export function showSkills(cv: Cv, changes: Changes): ShownSkills {
  const own = skillsOf(cv) ?? [];
  const sheet = skillsOf(adaptAnyway(cv, changes)) ?? [];
  const named = (text: Text) => ({
    text: lettersOf(text),
    words: wordsOf(text),
  });
  const refused = refusedSkills(changes, cv).map(({ text, ...place }) => ({
    ...named(text),
    ...place,
  }));
  const added = new Set(
    unknownSkills(sheet, cv).map(({ text }) => wordsOf(text)),
  );
  const isOwn = (words: string) => !added.has(words);

  const left = leftOut(own, sheet);
  const leftIn = (group: string) =>
    left
      .filter((it) => wordsOf(it.group) === group)
      .map((it) => ({
        ...{ ...named(it.skill ?? it.group), at: null, isOwn: true },
      }));
  const seen = new Set(["", ...refused.map(({ words }) => words)]);
  const names = sheet.map(({ name }) => wordsOf(name));
  const groups = sheet.map(({ name, keywords = [] }, at) => {
    const skills = keywords.flatMap((text, place) => {
      const skill = named(text);
      if (seen.has(skill.words)) return [];
      seen.add(skill.words);
      return [{ ...skill, at: place, isOwn: isOwn(skill.words) }];
    });
    const words = wordsOf(name);
    // Two groups may have the same name: a skill that is ticked goes in the first one.
    const others = names.indexOf(words) === at ? leftIn(words) : [];
    return {
      ...{ name: lettersOf(name), at, isOwn: isOwn(words) },
      skills: [...skills, ...others],
    };
  });
  const gone = new Map(
    left
      .filter(({ group }) => !names.includes(wordsOf(group)))
      .map(({ group }) => [wordsOf(group), lettersOf(group)]),
  );
  return {
    refused,
    canShare: skillsOf(cv) !== null,
    groups: [
      ...groups,
      ...[...gone].map(([words, name]) => ({
        ...{ name, at: null, isOwn: true, skills: leftIn(words) },
      })),
    ],
  };
}

/** What to put in the CV for it to hold this skill of the sheet, or null when there is nothing to do. */
export function shareSkill(cv: Cv, sheet: Cv, words: string) {
  const own = skillsOf(cv);
  const choice = leftOut(skillsOf(sheet) ?? [], own ?? []).find(
    (it) => wordsOfChoice(it) === words,
  );
  if (own === null || choice === undefined) return null;
  const at = cv.sections.findIndex(({ type }) => type === "skills");
  const field = `sections[${String(at)}].items`;
  return { field, value: withChoice(own, choice) };
}

/** The sheet after an action on its skills, or null when it is refused. */
export function changeSkills(
  sheet: Cv,
  action: SkillAction,
  cv: Cv,
): Cv | null {
  const skills = changeItems(skillsOf(sheet) ?? [], action, cv);
  if (skills === null) return null;
  const { sections } = sheet;
  if (skillsOf(sheet) !== null) {
    // The format refuses an empty part.
    const isKept = ({ type }: Cv["sections"][number]) =>
      type !== "skills" || skills.length > 0;
    return {
      ...sheet,
      sections: sections
        .filter(isKept)
        .map((it) => (it.type === "skills" ? { ...it, items: skills } : it)),
    };
  }
  const own = cv.sections.find(({ type }) => type === "skills");
  const at = compareSheets(cv, sheet).left.find(
    ({ value }) => value === own,
  )?.at;
  return own === undefined || at === undefined || at === null
    ? null
    : insertIn(sheet, { list: "sections", at }, { ...own, items: skills });
}

function changeItems(
  skills: Skills,
  action: SkillAction,
  cv: Cv,
): Skills | null {
  const left = leftOut(skillsOf(cv) ?? [], skills);
  switch (action.do) {
    case "tick": {
      const choice = left.find((it) => wordsOfChoice(it) === action.skill);
      return choice === undefined ? null : withChoice(skills, choice);
    }
    case "addSkill": {
      const [name, skill] = [action.group, action.skill].map(cleanText) as [
        Text,
        Text,
      ];
      const words = wordsOf(skill);
      const isThere = choicesOf(skills).some(
        (it) => wordsOfChoice(it) === words,
      );
      if (isThere || words === "" || wordsOf(name) === "") return null;
      const choice = left.find((it) => wordsOfChoice(it) === words);
      const group = (skillsOf(cv) ?? []).find(
        (it) => wordsOf(it.name) === wordsOf(name),
      );
      return withChoice(
        skills,
        choice ?? { group: group?.name ?? name, skill },
      );
    }
    case "leave":
      return leave(skills, action);
    case "moveSkill": {
      const keywords = skills[action.group]?.keywords ?? [];
      const moved = move(keywords, action);
      return (
        moved &&
        skills.map((it, at) =>
          at === action.group ? { ...it, keywords: moved } : it,
        )
      );
    }
    case "moveGroup":
      return move(skills, action);
  }
}

/** A skill, and the name of its group. It is null for a group without keywords, which is one itself. */
interface Choice {
  readonly group: Text;
  readonly skill: Text | null;
}

/** The skills of the first list that the second one does not have, each one once. */
function leftOut(own: Skills, chosen: Skills): Choice[] {
  const seen = new Set(choicesOf(chosen).map(wordsOfChoice));
  return choicesOf(own).filter((choice) => {
    const words = wordsOfChoice(choice);
    if (seen.has(words)) return false;
    seen.add(words);
    return true;
  });
}

function choicesOf(skills: Skills): Choice[] {
  return skills.flatMap(({ name, keywords }): Choice[] =>
    keywords === undefined
      ? [{ group: name, skill: null }]
      : keywords.map((skill) => ({ group: name, skill })),
  );
}

function wordsOfChoice({ group, skill }: Choice): string {
  return wordsOf(skill ?? group);
}

function withChoice(skills: Skills, { group, skill }: Choice): Skills {
  if (skill === null) return [...skills, { name: group }];
  const at = skills.findIndex(({ name }) => wordsOf(name) === wordsOf(group));
  if (at < 0) return [...skills, { name: group, keywords: [skill] }];
  return skills.map((it, index) =>
    index === at ? { ...it, keywords: [...(it.keywords ?? []), skill] } : it,
  );
}

function leave(
  skills: Skills,
  { group, skill }: Extract<SkillAction, { do: "leave" }>,
): Skills | null {
  const place = skills[group];
  if (place === undefined) return null;
  if (skill === undefined) return skills.toSpliced(group, 1);
  const text = place.keywords?.[skill];
  if (text === undefined) return null;
  const words = wordsOf(text);
  return skills.flatMap((it) => {
    if (it.keywords === undefined) return [it];
    const keywords = it.keywords.filter((own) => wordsOf(own) !== words);
    return keywords.length === 0 ? [] : [{ ...it, keywords }];
  });
}

function move<T>(
  list: readonly T[],
  { from, to }: { readonly from: number; readonly to: number },
): T[] | null {
  if (from >= list.length || to >= list.length) return null;
  const moved = list.slice(from, from + 1);
  return list.toSpliced(from, 1).toSpliced(to, 0, ...moved);
}
