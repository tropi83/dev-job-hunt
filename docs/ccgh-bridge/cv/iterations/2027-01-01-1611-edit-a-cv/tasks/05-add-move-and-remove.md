---
title: Add, move and remove
order: 5
issue: 95
github:
  state: closed
  pr: 101
  merged_at: 2027-01-01T17:22:21Z
  synced_at: 2027-01-01T17:29:11.809Z
---

# Add, move and remove

After this task, nobody has to open the JSON to change their CV. Buttons beside each job, project or part move it, add one after it and
remove it. The panel holds what the sheet does not show, such as the address of a link, and adds the parts that the CV does not have. All
of it can also be done with the keyboard. The buttons are laid over the sheet and never in it, so its lines stay where the PDF has
them.

**Files**

- Create: `src/core/cv/edit/item-fields.ts`, `src/editor/page/items.js`
- Modify: `src/core/cv/edit/view.ts`, `src/core/cv/edit/calls.ts`, `src/messages/en.ts`, `src/editor/page/index.html`,
  `src/editor/page/editor.css`, `src/editor/page/editor.js`, `src/editor/page/sheet.js`, `docs/CLI.md`
- Test: `src/core/cv/edit/item-fields.test.ts`, `src/editor/editor.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/edit/change-cv.ts`: the changes `add`, `move` and `remove`. From `src/core/cv/edit/blanks.ts`: `sectionTypes`.
  From `src/editor/page/sheet.js`: `openSheet`, whose `focus(field)` also takes the path of an item and goes to its first text. From
  `src/editor/page/elements.js`: `byId(id, type)`, `button(text, act)`. The sheet of the editor bears `data-item`, the path of what can
  move or be removed.
- Produces, in `src/core/cv/edit/item-fields.ts`: `ItemKind`, `itemFields` (for each kind, the fields that the sheet shows and those that it
  hides) and `panelFields` (the fields of the CV itself that the panel holds).
- Produces, in `src/core/cv/edit/view.ts`: `Opening` also holds `itemFields`, `contactTypes` and `sectionTypes`.
- Produces, in `src/editor/page/items.js`: `openItems({ frame, sheet, opening, cvOf, nameOf, change })`, which gives `{ draw, select, step,
  enter, focus }`.

- [ ] **Write the failing test**

Create `src/core/cv/edit/item-fields.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { inventedTheme } from "../../../testing/theme.ts";
import { readTheme } from "../../theme/theme.ts";
import { exampleCv } from "../example.ts";
import { cvFormat, type Section } from "../format.ts";
import { writeEditedPage } from "../page.ts";
import { itemFields, panelFields, type ItemKind } from "./item-fields.ts";

interface Shape {
  readonly const?: string;
  readonly properties?: Readonly<Record<string, Shape>>;
  readonly items?: Shape;
  readonly oneOf?: readonly Shape[];
}

const format = z.toJSONSchema(cvFormat, { io: "input" }) as Shape;
const keysOf = (shape?: Shape) => Object.keys(shape?.properties ?? {}).sort();
const fieldsOf = (kind: ItemKind) =>
  [...itemFields[kind].shown, ...itemFields[kind].hidden].sort();

const loaded = readTheme(inventedTheme());
assert.ok(loaded.ok);
const theme = loaded.value;

test("each field of the format is on the sheet or in the panel", () => {
  // The editor keeps these as they are.
  const kept = ["$schema", "from", "theme", "version"];
  // The size of the text has its own place in the panel.
  const own = ["basics", "scale", "sections"];
  assert.deepEqual(keysOf(format), [...kept, ...own, "language"].sort());
  const basics = format.properties?.basics;
  assert.deepEqual(keysOf(basics), [
    ...["contacts", "contactsTitle", "firstName", "label", "lastName"],
    "summary",
  ]);
  assert.deepEqual(panelFields, ["language", "basics.contactsTitle"]);
  const contact = basics?.properties?.contacts?.items;
  assert.deepEqual(keysOf(contact), fieldsOf("contact"));

  const parts = format.properties?.sections?.items?.oneOf ?? [];
  assert.equal(parts.length, 8);
  for (const { properties } of parts) {
    const type = properties?.type?.const as Section["type"];
    if (type === "other") continue;
    assert.deepEqual(keysOf(properties?.items?.items), fieldsOf(type), type);
  }
});

test("the sheet draws each field that it is said to show", () => {
  exampleCv.sections.forEach((section, index) => {
    if (section.type === "other") return;
    const { shown, hidden } = itemFields[section.type];
    const item = Object.fromEntries(
      shown.map((it) => [it, /s$/u.test(it) && it !== "dates" ? [""] : ""]),
    );
    const sections = [...exampleCv.sections];
    sections[index] = { ...section, items: [item] } as unknown as Section;
    const { sheet } = writeEditedPage({ ...exampleCv, sections }, theme);
    const isDrawn = (it: string) =>
      sheet.includes(`data-field="sections[${String(index)}].items[0].${it}`);
    assert.deepEqual(shown.filter(isDrawn), shown);
    assert.deepEqual(hidden.filter(isDrawn), []);
  });
});
```

In `src/editor/editor.test.ts`, replace:

```ts
import type { Cv } from "../core/cv/format.ts";
```

with:

```ts
import type { Cv, Section } from "../core/cv/format.ts";
```

In `src/editor/editor.test.ts`, add at the end:

```ts
type PartOf<T extends Section["type"]> = Extract<Section, { type: T }>;

function partOf<T extends Section["type"]>(cv: Cv, type: T): PartOf<T> {
  const found = cv.sections.find((it) => it.type === type);
  return (found as PartOf<T> | undefined) ?? assert.fail(type);
}

const nameOf = (key: string) => words.names[key] ?? assert.fail(key);

test("the buttons beside an item move it, add one after it and remove it", async (t) => {
  const { page, sheet, text, saved } = await edit(t);
  const press = (name: string) =>
    page.locator("#tools").getByRole("button", { name, exact: true }).click();
  const jobs = () => partOf(saved(), "work").items.map(({ name }) => name);
  const [first, second] = jobs();
  await text("sections[1].items[1].position").hover();
  await press(words.up);
  await until(() => jobs()[0] === second, "moved");
  await text("sections[1].items[0].position").hover();
  await press(words.add);
  await sheet.locator(":focus").waitFor();
  await page.keyboard.type("2019");
  await text("sections[1].items[1].position").click();
  await page.keyboard.type("Tester");
  await until(() => jobs().length === 3, "added");
  const [, added] = partOf(saved(), "work").items;
  assert.deepEqual(added, { dates: "2019", position: "Tester" });
  await text("basics.label").hover();
  await text("sections[1].items[1].position").hover();
  await press(words.remove);
  await until(() => jobs().length === 2, "removed");
  assert.deepEqual(jobs(), [second, first]);
  await page.click("#undo");
  await until(() => jobs().length === 3, "back");
});

test("the keyboard moves an item too, from the sheet and from the panel", async (t) => {
  const { page, text, saved, state } = await edit(t);
  const [first] = linesOf(exampleCv);
  const second = "Wrote the end-to-end tests of the customer area";
  const isNow = (...lines: unknown[]) =>
    until(
      () => JSON.stringify(linesOf(saved())) === JSON.stringify(lines),
      JSON.stringify(lines),
    );
  await text(line).click();
  await page.keyboard.press("Alt+ArrowUp");
  await isNow(second, first);
  await page.keyboard.type("!");
  await isNow(`${second}!`, first);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await isNow(first, `${second}!`);
  await state(words.saved);
  await page.keyboard.press("Enter");
  await isNow(`${second}!`, first);
});

test("the panel holds what the sheet does not show", async (t) => {
  const { page, text, saved, state } = await edit(t);
  const project = () => partOf(saved(), "projects").items[0];
  await text("sections[2].items[0].name").click();
  const address = page.getByLabel(nameOf("url"));
  await address.fill("https://atlas.example.com/new");
  await address.press("Tab");
  await until(() => project()?.url?.endsWith("/new") === true, "an address");
  await address.fill("not an address");
  await address.press("Tab");
  await state(words.notSaved);
  await text("basics.label").click();
  await page.locator("#problem button").click();
  await address.and(page.locator(":focus")).waitFor();
  await address.fill("");
  await address.press("Tab");
  await until(() => project()?.url === undefined, "no address");

  await text("basics.contacts[0].text").click();
  await page.getByLabel(nameOf("type")).selectOption("phone");
  await until(() => saved().basics.contacts[0]?.type === "phone", "a type");
});

test("a field or a part that is missing can be added", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("sections[1].items[1].position").click();
  await page.getByText(`+ ${nameOf("location")}`).click();
  await page.keyboard.type("Example City");
  await until(
    () => partOf(saved(), "work").items[1]?.location === "Example City",
    "a location",
  );
  await text("basics.summary.title").click();
  await page.locator("#selected").getByLabel(words.remove).click();
  await until(() => saved().basics.summary === undefined, "no profile");

  await text("sections[6].title").click();
  await page.locator("#selected").getByLabel(words.remove).click();
  await until(() => saved().sections.length === 7, "no interests");
  await page.getByText(`+ ${words.parts.interests}`).click();
  await page.keyboard.type("Hobbies");
  await text("sections[7].items[0].name").click();
  await page.keyboard.type("Chess");
  await until(() => saved().sections.length === 8, "a part");
  assert.deepEqual(saved().sections[7], {
    ...{ type: "interests", title: "Hobbies", items: [{ name: "Chess" }] },
  });
});

test("an education moves in its column, and can change it", async (t) => {
  const items = [1, 2, 1].map((column, index) => ({
    studyType: `Degree ${String(index)}`,
    column: column as 1 | 2,
  }));
  const education = { type: "education", title: "Education", items } as const;
  const { page, text, saved, state } = await edit(t, {
    ...{ ...exampleCv, sections: [{ ...education, items: [...items] }] },
  });
  const now = () => partOf(saved(), "education").items;
  const [first, second, third] = items;
  await text("sections[0].items[0].studyType").click();
  await page.keyboard.press("Alt+ArrowDown");
  await until(() => now()[2]?.studyType === "Degree 0", "moved");
  assert.deepEqual(now(), [second, third, first]);
  await state(words.saved);
  await page.getByLabel(nameOf("column")).selectOption("2");
  await until(() => now()[2]?.column === 2, "the other column");
});

test("the language of the CV and the title of its contacts are in the panel", async (t) => {
  const { page, saved } = await edit(t);
  const language = page.locator("#document").getByLabel(nameOf("language"));
  await language.fill("fr");
  await language.press("Enter");
  await until(() => saved().language === "fr", "a language");
  const title = page.getByLabel(nameOf("contactsTitle"), { exact: true });
  await title.fill("Contact");
  await title.press("Enter");
  await until(() => saved().basics.contactsTitle === "Contact", "a title");
  await title.fill("");
  await title.press("Enter");
  await until(() => saved().basics.contactsTitle === undefined, "no title");
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/edit/item-fields.test.ts src/editor/editor.test.ts
```

Expected: `item-fields.test.ts` fails because its module does not exist, and the six new tests of the editor because there is no button.

- [ ] **Write the implementation**

Create `src/core/cv/edit/item-fields.ts`:

```ts
import type { Section } from "../format.ts";

/** What a CV holds several of, with fields of its own. */
export type ItemKind = "contact" | Exclude<Section["type"], "other">;

export interface ItemFields {
  /** Written on the sheet, in this order. */
  readonly shown: readonly string[];
  /** Only in the panel. */
  readonly hidden: readonly string[];
}

const dates = ["startDate", "endDate"];

/** A test compares them with the format, so that a new field is not forgotten. */
export const itemFields: Readonly<Record<ItemKind, ItemFields>> = {
  contact: { shown: ["text"], hidden: ["type", "url"] },
  skills: { shown: ["name", "keywords"], hidden: [] },
  work: {
    shown: ["dates", "position", "name", "location", "highlights"],
    hidden: ["url", ...dates],
  },
  projects: {
    shown: ["dates", "name", "description", "highlights"],
    hidden: ["url", ...dates],
  },
  education: {
    shown: ["dates", "studyType", "institution", "lines"],
    hidden: ["column", "url", ...dates],
  },
  certificates: {
    shown: ["dates", "name", "issuer"],
    hidden: ["url", ...dates],
  },
  languages: { shown: ["language", "fluency"], hidden: [] },
  interests: { shown: ["name"], hidden: [] },
};

/** Those of the CV itself that are in the panel. */
export const panelFields = ["language", "basics.contactsTitle"] as const;
```

Create `src/editor/page/items.js`:

```js
import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/cv/format.ts").Cv} Cv
 * @typedef {import("../../core/cv/edit/view.ts").Opening} Opening
 * @typedef {import("../../core/cv/edit/item-fields.ts").ItemKind} ItemKind
 * @typedef {import("./sheet.js").Orders} Orders
 * @typedef {Awaited<ReturnType<typeof import("./sheet.js").openSheet>>} Sheet
 * @typedef {"up" | "down" | "add" | "remove"} Act
 */

/** @type {Readonly<Record<Act, string>>} */
const signs = { up: "\u2191", down: "\u2193", add: "+", remove: "\u00d7" };
const lists = ["keywords", "highlights", "lines"];

/**
 * The buttons that move, add and remove, and the fields that the sheet does not show.
 *
 * @param {object} page
 * @param {HTMLIFrameElement} page.frame
 * @param {Sheet} page.sheet
 * @param {Opening} page.opening
 * @param {() => Cv} page.cvOf
 * @param {(field: string) => string} page.nameOf
 * @param {Orders["change"]} page.change
 */
export function openItems({ frame, sheet, opening, cvOf, nameOf, change }) {
  const { words, itemFields, contactTypes, sectionTypes } = opening;
  const tools = byId("tools", HTMLElement);
  const selectedBox = byId("selected", HTMLElement);
  const partsBox = byId("parts", HTMLElement);
  const documentBox = byId("document", HTMLElement);
  /** The field where the caret was last. */
  let selected = "";
  /** The item that has its buttons beside it. */
  let pointed = "";
  // What the panel was drawn from. Without a change it is left alone: somebody may be writing in it.
  let drawnSelected = "";
  let drawnCv = "";

  /** @param {string} path */
  function nameOfItem(path) {
    if (path === "basics.summary") return words.parts.summary;
    const kind = kindOf(path);
    if (kind !== null) return words.kinds[kind];
    const [, part] = /^sections\[(\d+)\]$/u.exec(path) ?? [];
    const type = cvOf().sections[Number(part)]?.type;
    return type === undefined ? nameOf(path) : words.parts[type];
  }

  /**
   * @param {string} path
   * @returns {ItemKind | null}
   */
  function kindOf(path) {
    if (/^basics\.contacts\[\d+\]$/u.test(path)) return "contact";
    const [, part] = /^sections\[(\d+)\]\.items\[\d+\]$/u.exec(path) ?? [];
    const type = cvOf().sections[Number(part)]?.type;
    return type === undefined || type === "other" ? null : type;
  }

  /**
   * @param {Act} name
   * @param {string} path
   */
  function act(name, path) {
    sheet.flush();
    const { list, index } = placeOf(path);
    if (name === "remove") {
      selected = chainOf(path)[1] ?? "";
      change({ do: "remove", field: path }, {});
    } else if (name === "add") {
      const at = index + 1;
      change({ do: "add", list, at }, { focus: `${list}[${String(at)}]` });
    } else {
      const to = neighbour(cvOf(), path, name === "up" ? -1 : 1);
      if (to === null) return;
      const moved = `${list}[${String(to)}]`;
      if (pointed === path) pointed = moved;
      if (selected.startsWith(path)) {
        selected = moved + selected.slice(path.length);
      }
      const isWriting = document.activeElement === frame;
      change(
        { do: "move", list, from: index, to },
        isWriting ? { focus: selected } : {},
      );
    }
  }

  /** @param {string} path */
  function buttonsOf(path) {
    /** @type {Act[]} */
    let names = ["up", "down", "add", "remove"];
    if (path === "basics.summary") names = ["remove"];
    // A part is added from the list of those that are missing.
    if (/^sections\[\d+\]$/u.test(path)) names = ["up", "down", "remove"];
    return names.map((name) => {
      const element = button(signs[name], () => {
        act(name, path);
      });
      element.title = words[name];
      element.ariaLabel = words[name];
      element.dataset.key = `${String(depthOf(path))}-${name}`;
      const step = { up: -1, down: 1, add: 0, remove: 0 }[name];
      element.disabled = step !== 0 && neighbour(cvOf(), path, step) === null;
      return element;
    });
  }

  /** @param {string} path Nothing is shown when it is empty. */
  function showTools(path) {
    const place = path === "" ? null : sheet.placeOf(path);
    pointed = place === null ? "" : path;
    tools.hidden = place === null;
    if (place === null) return;
    const buttons = buttonsOf(path);
    for (const element of buttons) {
      delete element.dataset.key;
      // The panel has the same ones for the keyboard.
      element.tabIndex = -1;
    }
    tools.replaceChildren(...buttons);
    const left = frame.offsetLeft + place.right - tools.offsetWidth;
    const top = frame.offsetTop + place.top - tools.offsetHeight;
    tools.style.left = `${String(left)}px`;
    tools.style.top = `${String(Math.max(top, 0))}px`;
  }

  /**
   * @param {string} field
   * @param {string} value
   */
  function write(field, value) {
    const isRemoved = value === "" && field !== "language";
    if (isRemoved) change({ do: "remove", field }, {});
    else change({ do: "set", field, value }, {});
  }

  /** @param {string} field */
  function inputOf(field) {
    const value = valueAt(cvOf(), field);
    const input = document.createElement("input");
    input.defaultValue = typeof value === "string" ? value : "";
    input.addEventListener("change", () => {
      input.defaultValue = input.value;
      write(field, input.value.trim());
    });
    return labelled(field, input);
  }

  /**
   * @param {string} field
   * @param {readonly (readonly [string, string])[]} choices Each value, and its name.
   * @param {(value: string) => void} choose
   */
  function choiceOf(field, choices, choose) {
    const select = document.createElement("select");
    const kept = /** @type {string | number | undefined} */ (
      valueAt(cvOf(), field)
    );
    const current = String(kept ?? choices[0]?.[0]);
    for (const [value, name] of choices) {
      select.add(new Option(name, value, false, value === current));
    }
    select.addEventListener("change", () => {
      choose(select.value);
    });
    return labelled(field, select);
  }

  /**
   * @param {string} field
   * @param {HTMLElement} element
   */
  function labelled(field, element) {
    element.dataset.key = field;
    const label = document.createElement("label");
    label.append(nameOf(field), element);
    return label;
  }

  /** @param {string} field */
  function hiddenField(field) {
    if (field.endsWith(".column")) {
      const choices = words.columns.map(
        (name, index) => /** @type {const} */ ([String(index + 1), name]),
      );
      return choiceOf(field, choices, (value) => {
        change({ do: "set", field, value: Number(value) }, {});
      });
    }
    if (field.endsWith(".type")) {
      const choices = contactTypes.map(
        (type) => /** @type {const} */ ([type, words.contactTypes[type]]),
      );
      return choiceOf(field, choices, (value) => {
        write(field, value);
      });
    }
    return inputOf(field);
  }

  function drawSelected() {
    const now = JSON.stringify([cvOf(), selected]);
    if (now === drawnSelected) return;
    drawnSelected = now;
    const chain = chainOf(selected);
    const rows = chain.map((path) => {
      const name = document.createElement("span");
      name.textContent = nameOfItem(path);
      return rowOf([name, ...buttonsOf(path)]);
    });
    const item = chain.find((it) => kindOf(it) !== null);
    const kind = item === undefined ? null : kindOf(item);
    selectedBox.parentElement?.toggleAttribute("hidden", chain.length === 0);
    if (item === undefined || kind === null) {
      selectedBox.replaceChildren(...rows);
      return;
    }
    const { shown, hidden } = itemFields[kind];
    const missing = shown
      .map((key) => `${item}.${key}`)
      .filter((field) => valueAt(cvOf(), field) === undefined)
      .map((field) =>
        button(`+ ${nameOf(field)}`, () => {
          const isList = lists.some((it) => field.endsWith(`.${it}`));
          if (isList) change({ do: "add", list: field }, { focus: field });
          else change({ do: "set", field, value: "" }, { focus: field });
        }),
      );
    selectedBox.replaceChildren(
      ...rows,
      ...hidden.map((key) => hiddenField(`${item}.${key}`)),
      rowOf(missing),
    );
  }

  function drawParts() {
    const { basics, sections } = cvOf();
    const at = sections.length;
    const missing = sectionTypes
      .filter((type) => !sections.some((it) => it.type === type))
      .map((type) =>
        button(`+ ${words.parts[type]}`, () => {
          const focus = `sections[${String(at)}]`;
          change({ do: "add", list: "sections", type }, { focus });
        }),
      );
    if (basics.summary === undefined) {
      const list = "basics.summary";
      missing.unshift(
        button(`+ ${words.parts.summary}`, () => {
          change({ do: "add", list }, { focus: list });
        }),
      );
    }
    if (basics.contacts.length === 0) {
      const list = "basics.contacts";
      missing.unshift(
        button(`+ ${words.kinds.contact}`, () => {
          change({ do: "add", list }, { focus: list });
        }),
      );
    }
    partsBox.parentElement?.toggleAttribute("hidden", missing.length === 0);
    partsBox.replaceChildren(rowOf(missing));
  }

  function draw() {
    const active = document.activeElement;
    const isTyping =
      active instanceof HTMLInputElement &&
      active.value !== active.defaultValue;
    if (isTyping) return;
    const key = active instanceof HTMLElement ? active.dataset.key : undefined;
    if (valueAt(cvOf(), selected) === undefined) {
      const isThere = (/** @type {string} */ it) =>
        valueAt(cvOf(), it) !== undefined;
      selected = chainOf(selected).find(isThere) ?? "";
    }
    drawSelected();
    const now = JSON.stringify(cvOf());
    if (now !== drawnCv) {
      drawnCv = now;
      drawParts();
      documentBox.replaceChildren(...opening.panelFields.map(inputOf));
    }
    showTools(pointed);
    if (key !== undefined && active?.isConnected === false) focusKey(key);
  }

  /** @param {string} key */
  function focusKey(key) {
    const all = /** @type {NodeListOf<HTMLButtonElement>} */ (
      document.querySelectorAll("#panel [data-key]")
    );
    const found = [...all].find((it) => it.dataset.key === key);
    const row = found?.parentElement;
    // At the end of its list, an item can only go back.
    const other = row?.querySelector("button:enabled");
    if (found?.disabled === true) {
      /** @type {HTMLElement | null | undefined} */ (other)?.focus();
    } else found?.focus();
  }

  for (const element of [tools, byId("panel", HTMLElement)]) {
    element.addEventListener("mousedown", (event) => {
      // The caret stays in the sheet. A field of the panel is left, which sends it.
      const isButton = event.target instanceof HTMLButtonElement;
      if (isButton && document.activeElement === frame) event.preventDefault();
    });
  }
  sheet.document.addEventListener("mousemove", (event) => {
    const path = itemOf(event.target);
    if (path !== pointed) showTools(path);
  });
  sheet.document.addEventListener("focusin", (event) => {
    showTools(itemOf(event.target));
  });
  sheet.document.addEventListener("input", () => {
    showTools("");
  });
  byId("desk", HTMLElement).addEventListener("mouseleave", () => {
    showTools("");
  });

  return {
    draw,

    /** @param {string} field */
    select(field) {
      if (selected === field) return;
      selected = field;
      drawSelected();
    },

    /**
     * Moves the item that holds this field: the smallest one.
     *
     * @param {string} field
     * @param {-1 | 1} step
     */
    step(field, step) {
      const [path] = chainOf(field);
      if (path !== undefined) act(step < 0 ? "up" : "down", path);
    },

    /** Goes to the buttons of what is selected. */
    enter() {
      /** @type {HTMLElement | null} */
      const first = selectedBox.querySelector("button:enabled");
      first?.focus();
    },

    /**
     * Goes to a field that only the panel has.
     *
     * @param {string} field
     */
    focus(field) {
      selected = field;
      drawSelected();
      focusKey(field);
    },
  };
}

/** @param {readonly HTMLElement[]} elements */
function rowOf(elements) {
  const row = document.createElement("div");
  row.className = "row";
  row.append(...elements);
  return row;
}

/**
 * The items that hold a field, the smallest first.
 *
 * @param {string} field
 */
function chainOf(field) {
  if (field.startsWith("basics.summary")) return ["basics.summary"];
  return [...field.matchAll(/\]/gu)]
    .map(({ index }) => field.slice(0, index + 1))
    .reverse();
}

/** @param {string} path */
function depthOf(path) {
  return chainOf(path).length;
}

/** @param {string} path */
function placeOf(path) {
  const [, list = "", index] = /^(.*)\[(\d+)\]$/u.exec(path) ?? [];
  return { list, index: Number(index) };
}

/**
 * Where an item goes when it moves, or null. An education goes round those of the other column.
 *
 * @param {Cv} cv
 * @param {string} path
 * @param {number} step
 */
function neighbour(cv, path, step) {
  const { list, index } = placeOf(path);
  const items = valueAt(cv, list);
  if (!Array.isArray(items)) return null;
  const columns = items.map(
    (/** @type {{ column?: number }} */ it) => it.column ?? 1,
  );
  for (let at = index + step; at in columns; at += step) {
    if (columns[at] === columns[index]) return at;
  }
  return null;
}

/**
 * @param {Cv} cv
 * @param {string} field
 */
function valueAt(cv, field) {
  /** @type {unknown} */
  let value = cv;
  for (const key of field.match(/[^.[\]]+/gu) ?? []) {
    if (typeof value !== "object" || value === null) return undefined;
    value = /** @type {Record<string, unknown>} */ (value)[key];
  }
  return value;
}

/** @param {EventTarget | null} target */
function itemOf(target) {
  const element = /** @type {HTMLElement | null} */ (target);
  /** @type {HTMLElement | null | undefined} */
  const item = element?.closest("[data-item]");
  return item?.dataset.item ?? "";
}
```

In `src/editor/page/sheet.js`, replace:

```js
 * @property {(field: string) => void} leave The person leaves this text with Escape.
```

with:

```js
 * @property {(field: string) => void} leave The person leaves this text with Escape.
 * @property {(field: string) => void} select The caret comes in this text.
 * @property {(field: string, step: -1 | 1) => void} move Moves what holds this text.
```

In `src/editor/page/sheet.js`, replace:

```js
  page.addEventListener("focusout", () => {
```

with:

```js
  page.addEventListener("focusin", (event) => {
    const field = fieldOf(textOf(event.target));
    if (field !== "") orders.select(field);
  });

  page.addEventListener("focusout", () => {
```

In `src/editor/page/sheet.js`, replace:

```js
    const field = fieldOf(text);
    if (event.key === "Escape") {
```

with:

```js
    const field = fieldOf(text);
    if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      orders.move(field, event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key === "Escape") {
```

In `src/editor/page/sheet.js`, replace:

```js
    /** @param {readonly string[]} fields */
    showWrong(fields) {
```

with:

```js
    /**
     * Where an item is in the frame, or null when the sheet does not have it.
     *
     * @param {string} path
     */
    placeOf(path) {
      /** @type {NodeListOf<HTMLElement>} */
      const items = page.querySelectorAll("[data-item]");
      const item = [...items].find((it) => it.dataset.item === path);
      return item?.getBoundingClientRect() ?? null;
    },

    /** @param {readonly string[]} fields */
    showWrong(fields) {
```

In `src/editor/page/editor.js`, replace:

```js
import { button, byId } from "./elements.js";
```

with:

```js
import { button, byId } from "./elements.js";
import { openItems } from "./items.js";
```

In `src/editor/page/editor.js`, replace:

```js
  leave: () => undefined,
};

const sheet = await openSheet(
  byId("frame", HTMLIFrameElement),
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
```

with:

```js
  leave: () => {
    items.enter();
  },
  /** @param {string} field */
  select: (field) => {
    items.select(field);
  },
  /** @type {import("./sheet.js").Orders["move"]} */
  move: (field, step) => {
    items.step(field, step);
  },
};

const frame = byId("frame", HTMLIFrameElement);
const sheet = await openSheet(
  frame,
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
const items = openItems({
  ...{ frame, sheet, opening, nameOf, change: orders.change },
  cvOf: () => view.cv,
});
```

In `src/editor/page/editor.js`, replace:

```js
  if (isPressed) return;
  showProblem();
```

with:

```js
  if (isPressed) return;
  showProblem();
  items.draw();
```

In `src/editor/page/editor.js`, replace:

```js
    row.append(button(nameOf(field), () => sheet.focus(field)));
```

with:

```js
    const show = () => {
      if (!sheet.focus(field)) items.focus(field);
    };
    row.append(button(nameOf(field), show));
```

In `src/editor/page/index.html`, replace:

```html
    </aside>
    <main id="desk">
```

with:

```html
      <section hidden>
        <h2 data-word="selected"></h2>
        <div id="selected"></div>
      </section>
      <section hidden>
        <h2 data-word="missing"></h2>
        <div id="parts"></div>
      </section>
      <section>
        <h2 data-word="document"></h2>
        <div id="document"></div>
      </section>
    </aside>
    <main id="desk">
      <div id="tools" class="row" hidden></div>
```

In `src/editor/page/editor.css`, replace:

```css
#problem[hidden] {
  display: none;
}
```

with:

```css
[hidden] {
  display: none !important;
}

h2 {
  margin: 0 0 0.5rem;
  font-size: 0.95rem;
}

section > div {
  display: grid;
  gap: 0.5rem;
}

label {
  display: grid;
  gap: 0.2rem;
}

input,
select {
  padding: 0.35rem 0.5rem;
  border: 1px solid #b8c2d6;
  border-radius: 0.4rem;
  background: #fff;
  color: inherit;
  font: inherit;
}

#selected .row {
  align-items: center;
}

#selected .row span {
  flex: 1;
}

/* Over the sheet, and never in it: its lines stay where the PDF has them. */
#tools {
  position: absolute;
  z-index: 1;
  flex-wrap: nowrap;
  gap: 0;
}

#tools button {
  padding: 0.1rem 0.5rem;
  border-radius: 0;
}
```

In `src/editor/page/editor.css`, replace:

```css
#desk {
```

with:

```css
#desk {
  position: relative;
```

In `src/core/cv/edit/view.ts`, replace:

```ts
import type { Cv } from "../format.ts";
```

with:

```ts
import type { ContactType, Cv, Section } from "../format.ts";
import type { ItemFields, ItemKind } from "./item-fields.ts";
```

In `src/core/cv/edit/view.ts`, replace:

```ts
  readonly plainKeys: readonly string[];
```

with:

```ts
  readonly plainKeys: readonly string[];
  readonly itemFields: Readonly<Record<ItemKind, ItemFields>>;
  readonly panelFields: readonly string[];
  readonly contactTypes: readonly ContactType[];
  readonly sectionTypes: readonly Section["type"][];
```

In `src/core/cv/edit/view.ts`, replace:

```ts
  readonly retry: string;
```

with:

```ts
  readonly retry: string;
  readonly up: string;
  readonly down: string;
  readonly add: string;
  readonly remove: string;
  /** The titles of the panel. */
  readonly selected: string;
  readonly missing: string;
  readonly document: string;
  /** One item, by its kind. */
  readonly kinds: Readonly<Record<ItemKind, string>>;
  readonly parts: Readonly<Record<Section["type"] | "summary", string>>;
  readonly contactTypes: Readonly<Record<ContactType, string>>;
  readonly columns: readonly [string, string];
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
import { writeEditedPage } from "../page.ts";
import { changeFormat } from "./change-cv.ts";
```

with:

```ts
import { contactTypes } from "../format.ts";
import { writeEditedPage } from "../page.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat } from "./change-cv.ts";
import { itemFields, panelFields } from "./item-fields.ts";
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
      const opening: Opening = { ...view(), html, plainKeys, words };
```

with:

```ts
      const opening: Opening = {
        ...{ ...view(), html, words, plainKeys, itemFields, panelFields },
        ...{ contactTypes, sectionTypes },
      };
```

In `src/messages/en.ts`, replace:

```ts
  retry: "Try again",
```

with:

```ts
  retry: "Try again",
  up: "Move up",
  down: "Move down",
  add: "Add one after",
  remove: "Remove",
  selected: "Selected",
  missing: "Add a part",
  document: "The CV",
  kinds: {
    contact: "Contact",
    skills: "Skill",
    work: "Job",
    projects: "Project",
    education: "Degree",
    certificates: "Certificate",
    languages: "Language",
    interests: "Interest",
  },
  parts: {
    summary: "Profile",
    skills: "Skills",
    work: "Experience",
    projects: "Projects",
    education: "Education",
    certificates: "Certificates",
    languages: "Languages",
    interests: "Interests",
    other: "Other",
  },
  contactTypes: {
    email: "Email",
    phone: "Phone",
    location: "Place",
    url: "Website",
    github: "GitHub",
    linkedin: "LinkedIn",
  },
  columns: ["Left", "Right"],
```

In `src/messages/en.ts`, replace:

```ts
    fluency: "Level",
```

with:

```ts
    fluency: "Level",
    type: "Type",
    url: "Link",
    column: "Column",
    startDate: "Start, such as 2026-09",
    endDate: "End, such as 2026-09",
```

In `docs/CLI.md`, replace:

```md
- Ctrl+B is for bold, Ctrl+Z takes back what you typed, or the last action once you have left the text.
```

with:

```md
- Ctrl+B is for bold, Ctrl+Z takes back what you typed, or the last action once you have left the text.
- The buttons beside an item move it, add one after it and remove it. Alt+Up and Alt+Down move the one that holds the caret, and Escape goes
  to its buttons in the panel.
- The panel also holds what the sheet does not show, such as the address of a link, and adds the parts that are missing.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/edit/*.test.ts src/editor/editor.test.ts
pnpm run format
git add docs/CLI.md src
pnpm run check
```

Then, for real, in an invented data folder: move a job with the mouse, then with the keyboard, and add a part.

- [ ] **Commit**

```
git commit -m "Add, move and remove what a CV holds"
```
