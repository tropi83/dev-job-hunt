import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/cv/format.ts").Text} Text
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationView} ApplicationView
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {Awaited<ReturnType<typeof import("./sheet.js").openSheet>>} Sheet
 */

const gap = 4;

/**
 * What is not the same in an application and in its CV: on the sheet, over it and in the panel.
 *
 * @param {object} page
 * @param {HTMLIFrameElement} page.frame
 * @param {Sheet} page.sheet
 * @param {ApplicationWords} page.words
 * @param {() => ApplicationView} page.viewOf
 * @param {(change: ApplicationChange, focus?: string) => void} page.change
 * @param {(field: string) => void} page.goTo
 */
export function openDifferences(page) {
  const { frame, sheet, words, viewOf, change, goTo } = page;
  const box = byId("differences", HTMLElement);
  const marks = byId("marks", HTMLInputElement);
  const next = byId("next", HTMLButtonElement);
  const here = byId("here", HTMLElement);
  const bubble = byId("bubble", HTMLElement);
  /** The field of the text that is under the mouse, or nothing. */
  let pointed = "";
  /** The one where the caret was last. */
  let chosen = "";
  // Without a change, the panel is left alone: somebody may be using it.
  let drawn = "";

  /** @param {string} field */
  const changeOf = (field) =>
    viewOf().changed.find((it) => it.field === field) ?? null;

  /** @param {Text | null} before What the CV has there. */
  function linesOf(before) {
    const title = paragraph([before === null ? words.notInCv : words.inYourCv]);
    title.className = "note";
    return before === null ? [title] : [title, paragraph(nodesOf(before))];
  }

  /** @param {string} field */
  function point(field) {
    pointed = field;
    const found = marks.checked ? changeOf(field) : null;
    const text = found === null ? null : sheet.textWith(field);
    bubble.hidden = text === null;
    if (found === null || text === null) return;
    bubble.replaceChildren(...linesOf(found.before));
    const place = text.getBoundingClientRect();
    const isLow = place.bottom + bubble.offsetHeight > frame.offsetHeight;
    const top = isLow
      ? place.top - bubble.offsetHeight - gap
      : place.bottom + gap;
    const left = Math.min(place.left, frame.offsetWidth - bubble.offsetWidth);
    bubble.style.top = `${String(frame.offsetTop + top)}px`;
    bubble.style.left = `${String(frame.offsetLeft + left)}px`;
  }

  /** What the CV has for the text with the caret. */
  function drawHere() {
    const found = changeOf(chosen);
    here.hidden = found === null;
    if (found === null) return;
    const { field, before } = found;
    const restore = button(words.restore, () => {
      change({ do: "restoreText", field }, field);
    });
    here.replaceChildren(
      ...linesOf(before),
      ...(before === null ? [] : [restore]),
    );
  }

  function drawLists() {
    const { changed, differs, left } = viewOf();
    const now = JSON.stringify([changed, differs, left]);
    if (now === drawn) return;
    drawn = now;
    box.hidden = changed.length + differs.length + left.length === 0;
    next.disabled = changed.length === 0;
    byId("restore", HTMLElement).replaceChildren(
      ...differs.map(({ what, isMoved }) => {
        const name = words.changing[what];
        const isNoted = isMoved && what !== "order";
        return rowOf(
          { name, note: isNoted ? words.onlyMoved : "" },
          words.restore,
          () => {
            change({ do: "restore", what });
          },
        );
      }),
    );
    byId("left", HTMLElement).hidden = left.length === 0;
    byId("put", HTMLElement).replaceChildren(
      ...left.map(({ field, text }) =>
        rowOf({ name: text, note: "" }, words.putBack, () => {
          change({ do: "putBack", field });
        }),
      ),
    );
  }

  function goToNext() {
    const fields = sheet.changedFields();
    const at = fields.indexOf(chosen);
    const from = at < 0 ? sheet.textWith(chosen) : null;
    // From a text that did not change, the next one is after it on the sheet.
    const after = fields.find((field) => {
      const position = from?.compareDocumentPosition(
        /** @type {HTMLElement} */ (sheet.textWith(field)),
      );
      return ((position ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    const field =
      at < 0 ? (after ?? fields[0]) : fields[(at + 1) % fields.length];
    if (field !== undefined) goTo(field);
  }

  next.addEventListener("click", goToNext);
  marks.addEventListener("change", () => {
    sheet.showMarks(marks.checked);
    point("");
  });
  // A browser may keep the last state of a box when the page is loaded again.
  marks.checked = true;
  sheet.showMarks(true);
  sheet.document.addEventListener("mousemove", (event) => {
    const field = sheet.fieldAt(event.target);
    if (field !== pointed) point(field);
  });
  sheet.document.addEventListener("input", () => {
    bubble.hidden = true;
  });
  byId("desk", HTMLElement).addEventListener("mouseleave", () => {
    point("");
  });

  return {
    /** Marks the sheet, which may be a new one. */
    mark() {
      sheet.showChanged(viewOf().changed.map(({ field }) => field));
      // What is under the mouse may be another text now.
      if (!bubble.hidden) point(pointed);
    },

    draw() {
      drawLists();
      drawHere();
    },

    /** @param {string} field The one of the text where the caret is. */
    select(field) {
      chosen = field;
      drawHere();
    },

    /** Takes away what is over the sheet. */
    hide() {
      point("");
    },
  };
}

/** @param {Text} text */
function nodesOf(text) {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces.map((piece) => {
    if (typeof piece === "string") return piece;
    if ("break" in piece) return document.createElement("br");
    const bold = document.createElement("strong");
    bold.textContent = piece.bold;
    return bold;
  });
}

/** @param {readonly (Node | string)[]} nodes */
function paragraph(nodes) {
  const element = document.createElement("p");
  element.append(...nodes);
  return element;
}

/**
 * Something of the CV, with its button.
 *
 * @param {{ name: string, note: string }} said
 * @param {string} does
 * @param {() => void} act
 */
function rowOf({ name, note }, does, act) {
  const row = document.createElement("div");
  row.className = "row";
  const text = document.createElement("span");
  text.textContent = note === "" ? name : `${name} (${note})`;
  text.title = name;
  const element = button(does, act);
  element.ariaLabel = `${name}: ${does}`;
  row.append(text, element);
  return row;
}
