import { z } from "zod";
import type { Cv, Text } from "../../cv/format.ts";
import {
  lettersOf,
  skillsOf,
  unknownSkills,
  wordsOf,
  type Skills,
} from "../adapt-cv.ts";
import type { Changes } from "../application.ts";

const index = z.int().min(0);

/** What a page may ask of the skills. It never sends the text of one: the CV gives it. */
export const skillActions = [
  /** `skill` is the `words` of one that is left out. */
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
] as const;

export type SkillAction = z.output<(typeof skillActions)[number]>;

interface NamedSkill {
  readonly text: string;
  /** The same for two texts that are the same skill. */
  readonly words: string;
}

/** What the panel shows, without bold. */
export interface ShownSkills {
  /** Those of the application that the CV does not hold. `skill` is null for the name of a group. */
  readonly unknown: readonly (NamedSkill & {
    readonly group: number;
    readonly skill: number | null;
  })[];
  /** The groups of the application, in the order of the sheet. */
  readonly groups: readonly {
    readonly name: string;
    /** `at` is the place in the group. */
    readonly skills: readonly (NamedSkill & { readonly at: number })[];
  }[];
  /** Those of the CV that the application leaves out, by the groups of the CV. */
  readonly left: readonly {
    readonly name: string;
    readonly skills: readonly NamedSkill[];
  }[];
}

const named = (text: Text): NamedSkill => ({
  text: lettersOf(text),
  words: wordsOf(text),
});

/** The skills of an application, where `undefined` means those of its CV. */
export function showSkills(cv: Cv, skills: Skills | undefined): ShownSkills {
  const own = skillsOf(cv);
  const chosen = skills ?? own ?? [];
  const unknown = unknownSkills(chosen, cv).map(({ text, ...place }) => ({
    ...named(text),
    ...place,
  }));
  if (own === null) return { unknown, groups: [], left: [] };
  const shown = new Set(unknown.map(({ words }) => words));
  const groups = chosen.map(({ name, keywords = [] }) => ({
    name: lettersOf(name),
    skills: keywords.flatMap((text, at) => {
      const skill = named(text);
      if (shown.has(skill.words)) return [];
      shown.add(skill.words);
      return [{ ...skill, at }];
    }),
  }));
  const left = Map.groupBy(leftOut(own, chosen), ({ group }) => group);
  return {
    ...{ unknown, groups },
    left: [...left].map(([group, choices]) => ({
      name: lettersOf(group),
      skills: choices.map(({ skill }) => named(skill ?? group)),
    })),
  };
}

/** The changes after an action on the skills, or null when it is refused. */
export function changeSkills(
  changes: Changes,
  action: SkillAction,
  cv: Cv,
): Changes | null {
  const own = skillsOf(cv);
  const skills = changes.skills ?? own;
  if (skills === null) return null;
  switch (action.do) {
    case "tick": {
      const left = leftOut(own ?? [], skills);
      const choice = left.find((it) => wordsOfChoice(it) === action.skill);
      return choice === undefined
        ? null
        : { ...changes, skills: withChoice(skills, choice) };
    }
    case "leave":
      return leave({ ...changes, skills }, action, cv);
    case "moveSkill": {
      const keywords = skills[action.group]?.keywords ?? [];
      const moved = move(keywords, action);
      const inGroup = (it: Skills[number], at: number) =>
        at === action.group && moved !== null ? { ...it, keywords: moved } : it;
      return moved && { ...changes, skills: skills.map(inGroup) };
    }
    case "moveGroup": {
      const moved = move(skills, action);
      return moved && { ...changes, skills: moved };
    }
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
  changes: Changes & { readonly skills: Skills },
  { group, skill }: Extract<SkillAction, { do: "leave" }>,
  cv: Cv,
): Changes | null {
  const { skills, ...others } = changes;
  const place = skills[group];
  const text = skill === undefined ? place?.name : place?.keywords?.[skill];
  if (text === undefined) return null;
  const words = wordsOf(text);
  const left =
    skill === undefined
      ? skills.toSpliced(group, 1)
      : skills.flatMap((it) => {
          if (it.keywords === undefined) return [it];
          const keywords = it.keywords.filter((own) => wordsOf(own) !== words);
          return keywords.length === 0 ? [] : [{ ...it, keywords }];
        });
  if (left.length > 0) return { ...others, skills: left };
  // The format refuses an empty list: nothing is left but the skills of the CV.
  const isUnknown = unknownSkills([{ name: text }], cv).length > 0;
  return isUnknown ? others : null;
}

function move<T>(
  list: readonly T[],
  { from, to }: { readonly from: number; readonly to: number },
): T[] | null {
  if (from >= list.length || to >= list.length) return null;
  const moved = list.slice(from, from + 1);
  return list.toSpliced(from, 1).toSpliced(to, 0, ...moved);
}
