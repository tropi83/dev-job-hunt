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
 * @param {Pick<Opening, "words" | "itemFields" | "contactTypes" | "sectionTypes" | "panelFields">} page.opening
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
    const isInput = active instanceof HTMLInputElement;
    const from = isInput ? active.selectionStart : null;
    const to = isInput ? active.selectionEnd : null;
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
    if (key === undefined || active?.isConnected !== false) return;
    focusKey(key);
    // What is typed next takes the place of what was selected.
    const input = document.activeElement;
    if (input instanceof HTMLInputElement) input.setSelectionRange(from, to);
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

    /** Takes away the buttons that are over the sheet. */
    hide() {
      showTools("");
    },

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
