import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/edit/skills.ts").ShownSkills} ShownSkills
 * @typedef {ShownSkills["groups"][number]} Group
 * @typedef {Group["skills"][number]} Skill
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 */

/**
 * What to ask for, by what the application holds now, or null when there is nothing to do. What was
 * asked just before may have moved the skill that somebody clicks.
 *
 * @typedef {(now: ShownSkills) => ApplicationChange | null} Wanted
 */

/**
 * Every skill of the CV and of the application, in the groups of the sheet.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {() => ShownSkills} page.skillsOf
 * @param {(asked: () => ApplicationChange | null) => void} page.change Calls `asked` once what was
 *   asked before is done.
 * @param {(skill: string) => void} page.share Puts a skill in the CV, by its `words`.
 */
export function openSkills({ words, skillsOf, change, share }) {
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

  /** @param {Skill} skill One of the CV. */
  function tickOf(skill) {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.checked = skill.at !== null;
    tick.dataset.key = skill.words;
    tick.addEventListener("change", () => {
      const wanted = tickTo(skill.words, tick.checked);
      change(() => wanted(skillsOf()));
    });
    const label = document.createElement("label");
    label.append(tick, skill.text);
    return label;
  }

  /** What is said of a skill, or of a group, that the CV does not hold. */
  const mark = () => textIn("span", words.notInCv, "note");

  /** @param {ShownSkills} skills */
  function refusedRows({ refused }) {
    if (refused.length === 0) return [];
    return [
      textIn("p", words.unknownSkills, "wrong"),
      ...refused.map((skill) => {
        const { keepSkill, remove } = words;
        const leave = removeRefused(skill.words, skill.skill === null);
        return rowOf([
          textIn("span", skill.text),
          actionOn(keepSkill, keepSkill, skill, keep(skill.words)),
          actionOn(remove, remove, skill, leave),
        ]);
      }),
    ];
  }

  /** @param {Group} group */
  function groupRows({ name, at, isOwn, skills }) {
    const own = { text: name, words: `group ${name}` };
    const title = [textIn("strong", name), ...(isOwn ? [] : [mark()])];
    if (at !== null) {
      const find = groupAt(name, at);
      const { leaveGroup: leave } = words;
      const leaveButton = actionOn(leave, leave, own, leaveGroup(find));
      leaveButton.dataset.place = String(at);
      title.push(...movesOf(own, (step) => moveGroup(find, step)), leaveButton);
    }
    return [
      rowOf(title),
      ...skills.map((skill) => skillRow(skill, at)),
      addField(name),
    ];
  }

  /**
   * @param {Skill} skill
   * @param {number | null} group
   */
  function skillRow(skill, group) {
    const { remove } = words;
    const name = skill.isOwn ? tickOf(skill) : textIn("span", skill.text);
    if (skill.at === null) return rowOf([name]);
    name.dataset.place = `${String(group)}.${String(skill.at)}`;
    return rowOf([
      name,
      ...(skill.isOwn ? [] : [mark()]),
      ...movesOf(skill, (step) => moveSkill(skill.words, step)),
      ...(skill.isOwn
        ? []
        : [
            ...(skillsOf().canShare ? [shareButton(skill)] : []),
            actionOn(remove, remove, skill, tickTo(skill.words, false)),
          ]),
    ]);
  }

  /** @param {Skill} skill */
  function shareButton(skill) {
    const element = button(words.shareSkill, () => {
      share(skill.words);
    });
    element.ariaLabel = `${skill.text}: ${words.shareSkill}`;
    // Once it is done, the box of this skill takes the focus.
    element.dataset.key = skill.words;
    return element;
  }

  /**
   * @param {string} name
   * @param {string} key
   */
  function inputOf(name, key) {
    const input = document.createElement("input");
    input.type = "text";
    input.ariaLabel = name;
    input.dataset.key = key;
    return input;
  }

  /**
   * Calls this when somebody presses Enter in one of the fields.
   *
   * @param {readonly HTMLInputElement[]} inputs
   * @param {() => void} act
   */
  function onEnter(inputs, act) {
    for (const input of inputs) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) act();
      });
    }
  }

  /**
   * Adds what the fields hold, and empties them for the next one.
   *
   * @param {string} group
   * @param {readonly HTMLInputElement[]} inputs The last one holds the skill.
   */
  function add(group, inputs) {
    const skill = inputs.at(-1)?.value.trim() ?? "";
    if (group === "" || skill === "") return;
    for (const input of inputs) input.value = "";
    change(() => ({ do: "addSkill", group, skill }));
  }

  /** @param {string} group */
  function addField(group) {
    const input = inputOf(`${group}: ${words.addSkill}`, `add ${group}`);
    input.placeholder = words.addSkill;
    onEnter([input], () => {
      add(group, [input]);
    });
    return input;
  }

  function newGroup() {
    const name = inputOf(words.groupName, "new group");
    const skill = inputOf(words.firstSkill, "new skill");
    name.placeholder = words.groupName;
    skill.placeholder = words.firstSkill;
    const act = () => {
      add(name.value.trim(), [name, skill]);
    };
    onEnter([name, skill], act);
    return [name, skill, button(words.addGroup, act)];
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

  /** What is typed and not sent yet, by the key of its field. */
  function typed() {
    /** @type {NodeListOf<HTMLInputElement>} */
    const inputs = box.querySelectorAll('input[type="text"]');
    return [...inputs].map((it) => ({ key: it.dataset.key, value: it.value }));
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
      const kept = typed();
      const isEmpty = skills.groups.length === 0;
      box.replaceChildren(
        ...refusedRows(skills),
        ...skills.groups.flatMap(groupRows),
        ...(isEmpty ? [] : newGroup()),
      );
      box.parentElement?.toggleAttribute("hidden", box.childElementCount === 0);
      for (const { key: own, value } of kept) {
        const input = find((it) => it.dataset.key === own);
        if (input instanceof HTMLInputElement) input.value = value;
      }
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
 * Where a skill of the sheet is, by its words.
 *
 * @param {ShownSkills} now
 * @param {string} words
 */
function placeOf({ groups }, words) {
  for (const { at: group, skills } of groups) {
    const shown = skills.flatMap(({ at, ...it }) =>
      at === null ? [] : [{ ...it, at }],
    );
    const index = shown.findIndex((it) => it.words === words);
    const at = shown[index]?.at;
    if (group !== null && at !== undefined) return { group, shown, index, at };
  }
  return null;
}

/**
 * @param {string} words
 * @param {boolean} isChosen Whether the sheet shows it afterwards.
 * @returns {Wanted}
 */
function tickTo(words, isChosen) {
  return (now) => {
    const place = placeOf(now, words);
    if (isChosen) return place === null ? { do: "tick", skill: words } : null;
    return place && { do: "leave", group: place.group, skill: place.at };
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
    const to = place?.shown[place.index + step]?.at;
    if (place === null || to === undefined) return null;
    return { do: "moveSkill", group: place.group, from: place.at, to };
  };
}

/** @param {ShownSkills} now Those of the sheet. */
const shownGroups = ({ groups }) => groups.filter(({ at }) => at !== null);

/**
 * Finds a group where it was, or else by its name: two groups may have the same.
 *
 * @param {string} name
 * @param {number} last
 */
function groupAt(name, last) {
  return (/** @type {ShownSkills} */ now) => {
    const groups = shownGroups(now);
    return groups[last]?.name === name
      ? last
      : groups.findIndex((it) => it.name === name);
  };
}

/**
 * @param {(now: ShownSkills) => number} find
 * @returns {Wanted}
 */
function leaveGroup(find) {
  return (now) => {
    const group = find(now);
    return group < 0 ? null : { do: "leave", group };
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
    const isOut = from < 0 || to < 0 || to >= shownGroups(now).length;
    return isOut ? null : { do: "moveGroup", from, to };
  };
}

/**
 * @param {string} words
 * @returns {Wanted}
 */
function keep(words) {
  return ({ refused }) =>
    refused.some((it) => it.words === words)
      ? { do: "keep", skill: words }
      : null;
}

/**
 * @param {string} words
 * @param {boolean} isGroup
 * @returns {Wanted}
 */
function removeRefused(words, isGroup) {
  return ({ refused }) => {
    const found = refused.find(
      (it) => it.words === words && (it.skill === null) === isGroup,
    );
    if (found === undefined) return null;
    const { group, skill } = found;
    return { do: "leave", group, ...(skill === null ? {} : { skill }) };
  };
}

/**
 * @param {"span" | "strong" | "p"} tag
 * @param {string} text
 * @param {string} [className]
 */
function textIn(tag, text, className = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** @param {readonly HTMLElement[]} elements */
function rowOf(elements) {
  const row = document.createElement("div");
  row.className = "row skill";
  row.append(...elements);
  return row;
}
