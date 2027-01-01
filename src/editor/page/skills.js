import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/edit/skills.ts").ShownSkills} ShownSkills
 * @typedef {import("../../core/jobs/edit/skills.ts").SkillAction} SkillAction
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 */

/**
 * What to ask for, by what the application holds now, or null when there is nothing to do. What was
 * asked just before may have moved the skill that somebody clicks.
 *
 * @typedef {(now: ShownSkills) => SkillAction | null} Wanted
 */

/**
 * The skills of an application, and those of its CV that it leaves out.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {() => ShownSkills} page.skillsOf
 * @param {(asked: () => SkillAction | null) => void} page.change Calls `asked` once what was asked
 *   before is done.
 */
export function openSkills({ words, skillsOf, change }) {
  const box = byId("skills", HTMLElement);
  // Without a change, the panel is left alone: somebody may be using it.
  let drawn = "";

  /**
   * @param {string} text What the button shows.
   * @param {string} name What it does.
   * @param {{ text: string, words: string }} skill
   * @param {Wanted} wanted
   */
  function actionOn(text, name, skill, wanted) {
    const element = button(text, () => {
      change(() => wanted(skillsOf()));
    });
    element.ariaLabel = `${skill.text}: ${name}`;
    element.title = name;
    element.dataset.key = `${skill.words} ${name}`;
    element.disabled = wanted(skillsOf()) === null;
    return element;
  }

  /**
   * The two buttons that move something in its list.
   *
   * @param {{ text: string, words: string }} skill
   * @param {(step: -1 | 1) => Wanted} move
   */
  const movesOf = (skill, move) => [
    actionOn("\u2191", words.up, skill, move(-1)),
    actionOn("\u2193", words.down, skill, move(1)),
  ];

  /**
   * @param {{ text: string, words: string }} skill
   * @param {boolean} isChosen
   */
  function tickOf(skill, isChosen) {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.checked = isChosen;
    tick.disabled = tickTo(skill.words, !isChosen)(skillsOf()) === null;
    tick.dataset.key = skill.words;
    tick.addEventListener("change", () => {
      const wanted = tickTo(skill.words, tick.checked);
      change(() => wanted(skillsOf()));
    });
    const label = document.createElement("label");
    label.append(tick, skill.text);
    return label;
  }

  /** @param {ShownSkills} skills */
  function unknownRows({ unknown }) {
    if (unknown.length === 0) return [];
    const message = document.createElement("p");
    message.className = "wrong";
    message.textContent = words.unknownSkills;
    return [
      message,
      ...unknown.map((skill) => {
        const name = document.createElement("span");
        name.textContent = skill.text;
        const isGroup = skill.skill === null;
        const remove = removeUnknown(skill.words, isGroup);
        return rowOf([
          name,
          actionOn(words.remove, words.remove, skill, remove),
        ]);
      }),
    ];
  }

  /** @param {ShownSkills} skills */
  function groupRows({ groups }) {
    return groups.flatMap(({ name, skills }, group) => {
      const title = document.createElement("strong");
      title.textContent = name;
      const own = { text: name, words: `group ${name}` };
      const find = groupAt(name, group);
      const leave = actionOn(
        words.leaveGroup,
        words.leaveGroup,
        own,
        leaveGroup(find),
      );
      leave.dataset.place = String(group);
      const moves = movesOf(own, (step) => moveGroup(find, step));
      const rows = skills.map((skill) => {
        const tick = tickOf(skill, true);
        tick.dataset.place = `${String(group)}.${String(skill.at)}`;
        const move = (/** @type {-1 | 1} */ step) =>
          moveSkill(skill.words, step);
        return rowOf([tick, ...movesOf(skill, move)]);
      });
      return [rowOf([title, ...moves, leave]), ...rows];
    });
  }

  /** @param {ShownSkills} skills */
  function leftRows({ left }) {
    if (left.length === 0) return [];
    const title = document.createElement("p");
    title.className = "note";
    title.textContent = words.leftSkills;
    return [
      title,
      ...left.flatMap(({ name, skills }) => {
        const group = document.createElement("strong");
        group.textContent = name;
        return [group, ...skills.map((skill) => tickOf(skill, false))];
      }),
    ];
  }

  /** @param {HTMLElement | undefined} element Or the first button beside it that can be used. */
  function goTo(element) {
    const isOff = element?.matches(":disabled") === true;
    /** @type {HTMLElement | null | undefined} */
    const other = element?.parentElement?.querySelector("button:enabled");
    (isOff ? other : element)?.focus();
  }

  /** @param {(element: HTMLElement) => boolean} isWanted */
  function find(isWanted) {
    /** @type {NodeListOf<HTMLElement>} */
    const all = box.querySelectorAll("[data-key], [data-place]");
    return [...all].find(isWanted);
  }

  return {
    draw() {
      const skills = skillsOf();
      const now = JSON.stringify(skills);
      if (now === drawn) return;
      drawn = now;
      const active = document.activeElement;
      const key =
        active instanceof HTMLElement && box.contains(active)
          ? active.dataset.key
          : undefined;
      box.replaceChildren(
        ...unknownRows(skills),
        ...groupRows(skills),
        ...leftRows(skills),
      );
      box.parentElement?.toggleAttribute("hidden", box.childElementCount === 0);
      if (key !== undefined) goTo(find((it) => it.dataset.key === key));
    },

    /**
     * Goes to a skill, or to a group without `skill`, by its place in the application.
     *
     * @param {number} group
     * @param {number} [skill]
     */
    focus(group, skill) {
      const place = [group, ...(skill === undefined ? [] : [skill])].join(".");
      const found = find((it) => it.dataset.place === place);
      goTo(found?.querySelector("input") ?? found);
    },
  };
}

/**
 * Where a skill is, by its words.
 *
 * @param {ShownSkills} now
 * @param {string} words
 */
function placeOf({ groups }, words) {
  for (const [group, { skills }] of groups.entries()) {
    const index = skills.findIndex((it) => it.words === words);
    const at = skills[index]?.at;
    if (at !== undefined) return { group, skills, index, at };
  }
  return null;
}

/**
 * @param {string} words
 * @param {boolean} isChosen What the box shows once it is clicked.
 * @returns {Wanted}
 */
function tickTo(words, isChosen) {
  return (now) => {
    const place = placeOf(now, words);
    if (isChosen) return place === null ? { do: "tick", skill: words } : null;
    if (place === null) return null;
    const { group, skills, at } = place;
    const isLast =
      now.groups.length === 1 && skills.length === 1 && !now.unknown.length;
    return isLast ? null : { do: "leave", group, skill: at };
  };
}

/**
 * @param {string} words
 * @param {-1 | 1} step
 * @returns {Wanted}
 */
function moveSkill(words, step) {
  return (now) => {
    const place = placeOf(now, words);
    const to = place?.skills[place.index + step]?.at;
    if (place === null || to === undefined) return null;
    return { do: "moveSkill", group: place.group, from: place.at, to };
  };
}

/**
 * Finds a group where it was, or else by its name: two groups may have the same.
 *
 * @param {string} name
 * @param {number} last
 */
function groupAt(name, last) {
  return (/** @type {ShownSkills} */ { groups }) =>
    groups[last]?.name === name
      ? last
      : groups.findIndex((it) => it.name === name);
}

/**
 * @param {(now: ShownSkills) => number} find
 * @returns {Wanted}
 */
function leaveGroup(find) {
  return (now) => {
    const group = find(now);
    return group < 0 || now.groups.length === 1 ? null : { do: "leave", group };
  };
}

/**
 * @param {(now: ShownSkills) => number} find
 * @param {-1 | 1} step
 * @returns {Wanted}
 */
function moveGroup(find, step) {
  return (now) => {
    const from = find(now);
    const to = from + step;
    const isOut = from < 0 || to < 0 || to >= now.groups.length;
    return isOut ? null : { do: "moveGroup", from, to };
  };
}

/**
 * @param {string} words
 * @param {boolean} isGroup
 * @returns {Wanted}
 */
function removeUnknown(words, isGroup) {
  return ({ unknown }) => {
    const found = unknown.find(
      (it) => it.words === words && (it.skill === null) === isGroup,
    );
    if (found === undefined) return null;
    const { group, skill } = found;
    return { do: "leave", group, ...(skill === null ? {} : { skill }) };
  };
}

/** @param {readonly HTMLElement[]} elements */
function rowOf(elements) {
  const row = document.createElement("div");
  row.className = "row skill";
  row.append(...elements);
  return row;
}
