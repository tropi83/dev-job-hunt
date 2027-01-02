/**
 * @typedef {import("../../core/cv/format.ts").Text} Text
 * @typedef {import("../../core/cv/edit/change-cv.ts").Change} Change
 *
 * @typedef {object} Orders What the sheet asks for.
 * @property {(change: Change, then?: { focus?: string }) => void} change With `focus`, the sheet is
 *   drawn again, and the caret goes in this field.
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} save
 * @property {(field: string) => void} leave The person leaves this text with Escape.
 * @property {(field: string) => void} select The caret comes in this text.
 * @property {(field: string, step: -1 | 1) => void} move Moves what holds this text.
 *
 * @typedef {object} Writing
 * @property {string} html The whole page of the sheet.
 * @property {readonly string[]} plainKeys
 * @property {(field: string) => string} nameOf What to show in an empty text.
 */

// Only in the editor: the page to print never has it. An outline moves nothing. A browser breaks
// the words of a text that can be edited in its own way: the last rule gives back the one of the
// theme, over which it has no weight.
const style = `
[data-field] { cursor: text; outline-offset: 2px }
[data-marked] [data-changed] { background-image: linear-gradient(rgb(255 212 0 / 32%) 0 0) }
[data-marked] [data-changed]:hover { background-image: linear-gradient(rgb(255 212 0 / 50%) 0 0) }
[data-field]:hover { outline: 1px dashed #7c9ad6 }
[data-field]:focus { outline: 2px solid #2563eb }
[data-field][data-wrong] { outline: 2px solid #d92d20 }
[data-field]:empty::before { content: attr(data-name); opacity: 0.55 }
:where([data-field]) { overflow-wrap: inherit; line-break: inherit; white-space: inherit }
`;

const delay = 300;
const ofList = /^(.*)\[(\d+)\]$/u;

/** @param {string} field */
export function keyOf(field) {
  return /([a-zA-Z]+)(?:\[\d+\])?$/u.exec(field)?.[1] ?? "";
}

/**
 * Shows the sheet in a frame, where a person writes.
 *
 * @param {HTMLIFrameElement} frame
 * @param {Writing} writing
 * @param {Orders} orders
 */
export async function openSheet(frame, { html, plainKeys, nameOf }, orders) {
  const isLoaded = new Promise((resolve) => {
    frame.addEventListener("load", resolve, { once: true });
  });
  frame.srcdoc = html;
  await isLoaded;
  const page = frame.contentDocument;
  if (page === null) throw new Error("the frame is closed");
  page.head.append(
    Object.assign(page.createElement("style"), { textContent: style }),
  );
  await page.fonts.ready;

  /** The text that was typed, and not sent yet. @type {HTMLElement | null} */
  let waiting = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** Whether something was typed since the caret came in this text. */
  let isTyping = false;
  /**
   * What is typed while a new sheet is on its way: it goes where the caret will be.
   *
   * @type {string | null}
   */
  let held = null;

  const texts = () =>
    /** @type {NodeListOf<HTMLElement>} */ (
      page.querySelectorAll("[data-field]")
    );

  /**
   * The text of a field, or the first text in it.
   *
   * @param {string} field
   */
  const find = (field) =>
    [...texts()].find((it) => {
      const own = fieldOf(it);
      return (
        own.startsWith(field) && /^(?:$|[.[])/u.test(own.slice(field.length))
      );
    });

  /** @param {HTMLElement} text */
  const isPlain = (text) => plainKeys.includes(keyOf(fieldOf(text)));

  function prepare() {
    for (const text of texts()) {
      const name = nameOf(fieldOf(text));
      text.contentEditable = "true";
      text.spellcheck = true;
      text.dataset.name = name;
      text.setAttribute("role", "textbox");
      text.setAttribute("aria-label", name);
    }
    fitFrame();
  }

  /** A text that leaves the page has to be seen too. */
  function fitFrame() {
    frame.style.height = "";
    const { scrollHeight, clientHeight } = /** @type {Document} */ (page)
      .documentElement;
    if (scrollHeight > clientHeight) {
      frame.style.height = `${String(scrollHeight)}px`;
    }
  }

  /** Sends what was typed, without waiting any longer. */
  function flush() {
    clearTimeout(timer);
    if (waiting === null) return;
    const text = waiting;
    waiting = null;
    const value = isPlain(text) ? text.textContent : readText(text);
    orders.change({ do: "set", field: fieldOf(text), value });
  }

  /**
   * Writes as the person would, so that Ctrl+Z can take it back. Nothing else does, and no browser
   * plans to remove it.
   *
   * @param {"bold" | "insertText" | "insertLineBreak"} name
   * @param {string} [value]
   */
  function write(name, value) {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    page?.execCommand(name, false, value);
  }

  function bold() {
    const text = textOf(page?.activeElement);
    if (text !== null && !isPlain(text)) write("bold");
  }

  /** @param {string} field */
  function focus(field) {
    const text = find(field);
    if (text === undefined) return false;
    text.focus();
    page?.getSelection()?.selectAllChildren(text);
    page?.getSelection()?.collapseToEnd();
    return true;
  }

  page.addEventListener("input", (event) => {
    const text = textOf(event.target);
    if (text === null) return;
    // What a browser leaves in an empty text would hide its name.
    const isEmpty = text.textContent.trim() === "";
    if (isEmpty && !(/** @type {InputEvent} */ (event).isComposing)) {
      text.replaceChildren();
    }
    isTyping = true;
    waiting = text;
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
    fitFrame();
  });

  page.addEventListener("focusin", (event) => {
    const field = fieldOf(textOf(event.target));
    if (field !== "") orders.select(field);
  });

  page.addEventListener("focusout", () => {
    flush();
    isTyping = false;
  });

  page.addEventListener("beforeinput", (event) => {
    const text = textOf(event.target);
    const { inputType } = event;
    const isLook = inputType.startsWith("format");
    const isRefused =
      ["insertParagraph", "insertFromDrop", "insertLink"].includes(inputType) ||
      (isLook && inputType !== "formatBold") ||
      (text !== null &&
        isPlain(text) &&
        (isLook || inputType === "insertLineBreak"));
    if (isRefused) event.preventDefault();
  });

  page.addEventListener("paste", (event) => {
    event.preventDefault();
    const words = event.clipboardData?.getData("text/plain") ?? "";
    write("insertText", words.replace(/\s+/gu, " "));
  });

  // A link is a text like the others.
  page.addEventListener("click", (event) => {
    event.preventDefault();
  });

  page.addEventListener("keydown", (event) => {
    const text = textOf(event.target);
    const isControl = event.ctrlKey || event.metaKey;
    if (held !== null) {
      event.preventDefault();
      if (event.key.length === 1 && !isControl) held += event.key;
      if (event.key === "Enter" && event.shiftKey) held += "\n";
      return;
    }
    if (!isTyping && takeBack(event, orders)) return;
    if (isControl && event.key.toLowerCase() === "s") {
      event.preventDefault();
      flush();
      orders.save();
      return;
    }
    if (text === null) return;
    const field = fieldOf(text);
    if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      orders.move(field, event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      text.blur();
      orders.leave(field);
    } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      const [, list, index] = ofList.exec(field) ?? [];
      if (list === undefined) {
        text.blur();
        return;
      }
      flush();
      const at = Number(index) + 1;
      const next = `${list}[${String(at)}]`;
      orders.change({ do: "add", list, at }, { focus: next });
    } else if (event.key === "Backspace" && text.textContent === "") {
      event.preventDefault();
      flush();
      const [, list, index] = ofList.exec(field) ?? [];
      const before = Math.max(Number(index) - 1, 0);
      const next = list === undefined ? "" : `${list}[${String(before)}]`;
      orders.change({ do: "remove", field }, { focus: next });
    }
  });

  prepare();

  return {
    document: page,
    flush,
    bold,
    focus,
    isWaiting: () => waiting !== null,
    /** Once the frame is shown again: one that is hidden has no height. */
    fit: fitFrame,

    /** Keeps what is typed until `release`. */
    hold() {
      held ??= "";
    },

    release() {
      const lines = (held ?? "").split("\n");
      held = null;
      const text = textOf(page.activeElement);
      if (text === null) return;
      lines.forEach((letters, index) => {
        if (index > 0 && !isPlain(text)) write("insertLineBreak");
        if (letters !== "") write("insertText", letters);
      });
    },

    /**
     * Puts the sheet that the program gave in the place of the one that is shown.
     *
     * @param {string} sheet
     */
    draw(sheet) {
      const shown = page.querySelector(".cv");
      const field = fieldOf(textOf(page.activeElement));
      const isHere = document.activeElement === frame;
      if (shown !== null) shown.outerHTML = sheet;
      prepare();
      if (field !== "" && isHere) focus(field);
    },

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

    /** @param {EventTarget | null} target */
    fieldAt: (target) => fieldOf(textOf(target)),

    /** @param {string} field */
    textWith: (field) =>
      [...texts()].find((it) => fieldOf(it) === field) ?? null,

    /** @param {readonly string[]} fields Those that are not the same in the CV. */
    showChanged(fields) {
      for (const text of texts()) {
        text.toggleAttribute("data-changed", fields.includes(fieldOf(text)));
      }
    },

    /** The fields that are marked as changed, in the order of the sheet. */
    changedFields: () =>
      [...texts()].filter((it) => "changed" in it.dataset).map(fieldOf),

    /** @param {boolean} isShown */
    showMarks(isShown) {
      page.documentElement.toggleAttribute("data-marked", isShown);
    },

    /** @param {number} scale */
    resize(scale) {
      /** @type {HTMLElement | null} */
      const shown = page.querySelector(".cv");
      shown?.style.setProperty("--cv-scale", String(scale));
      fitFrame();
    },

    /** @param {readonly string[]} fields */
    showWrong(fields) {
      for (const text of texts()) {
        const field = fieldOf(text);
        const isWrong = fields.some(
          (it) => field === it || field.startsWith(`${it}[`),
        );
        text.toggleAttribute("data-wrong", isWrong);
      }
    },
  };
}

/**
 * Takes the last action back, or makes it again, when these keys ask for it.
 *
 * @param {KeyboardEvent} event
 * @param {Pick<Orders, "undo" | "redo">} orders
 */
export function takeBack(event, { undo, redo }) {
  if (!event.ctrlKey && !event.metaKey) return false;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return false;
  event.preventDefault();
  if (key === "y" || event.shiftKey) redo();
  else undo();
  return true;
}

/**
 * The text of the CV that holds this, or null. The frame has its own classes: `instanceof` would not
 * know them.
 *
 * @param {EventTarget | null | undefined} target
 * @returns {HTMLElement | null}
 */
function textOf(target) {
  const element = /** @type {HTMLElement | null | undefined} */ (target);
  return typeof element?.closest === "function"
    ? element.closest("[data-field]")
    : null;
}

/** @param {HTMLElement | null} text */
function fieldOf(text) {
  return text?.dataset.field ?? "";
}

/**
 * What a person wrote, as the format says it. The program cleans it.
 *
 * @param {HTMLElement} text
 * @returns {Text}
 */
function readText(text) {
  /** @type {Exclude<Text, string>} */
  const pieces = [];
  /**
   * @param {Node} node
   * @param {boolean} isBold
   */
  const read = (node, isBold) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const letters = node.textContent ?? "";
      pieces.push(isBold ? { bold: letters } : letters);
    } else if (node.nodeName === "BR") pieces.push({ break: true });
    else {
      const isStrong = ["B", "STRONG"].includes(node.nodeName);
      for (const it of node.childNodes) read(it, isBold || isStrong);
    }
  };
  for (const node of text.childNodes) read(node, false);
  return pieces;
}
