import { button, byId } from "./elements.js";
import { keyOf } from "./sheet.js";

/**
 * @typedef {import("../../core/cv/format.ts").Cv} Cv
 * @typedef {import("../../core/cv/edit/view.ts").EditorWords} EditorWords
 * @typedef {import("../../core/cv/edit/view.ts").ShownProblem} ShownProblem
 * @typedef {import("./file.js").Then} Then
 */

/** @param {EditorWords} words */
export function showWords(words) {
  document.title = words.title;
  for (const element of document.querySelectorAll("[data-word]")) {
    const word = element.getAttribute("data-word");
    element.textContent = words[/** @type {"undo"} */ (word)];
  }
}

/**
 * @param {"busy" | "right" | "wrong"} state
 * @param {string} text
 */
export function showState(state, text) {
  const line = byId("state", HTMLElement);
  line.dataset.state = state;
  line.textContent = text;
}

/**
 * The name of a field, which its part can change: the name of a job is a company.
 *
 * @param {EditorWords} words
 * @param {Cv} cv
 * @param {string} field
 */
export function nameIn(words, cv, field) {
  const part = /^sections\[(\d+)\]/u.exec(field)?.[1];
  const type = part === undefined ? "" : cv.sections[Number(part)]?.type;
  const key = keyOf(field);
  return words.names[`${type ?? ""}.${key}`] ?? words.names[key] ?? key;
}

/**
 * The sentence of a problem, and what puts it right.
 *
 * @param {ShownProblem} problem
 * @param {object} page
 * @param {EditorWords} page.words
 * @param {(field: string) => HTMLElement} page.buttonTo Goes to a field.
 * @param {(name: string, body?: () => object, then?: Then) => unknown} page.ask
 */
export function problemRows(problem, { words, buttonTo, ask }) {
  const message = document.createElement("p");
  message.textContent = problem.message;
  const row = document.createElement("div");
  row.className = "row";
  row.append(...problem.fields.map(buttonTo));
  if (problem.name.endsWith("-changed-elsewhere")) {
    row.append(button(words.keep, () => ask("keep")));
    if (problem.canTake) {
      row.append(
        button(words.take, () => ask("take", undefined, { draws: true })),
      );
    }
  }
  if (problem.name === "output-locked") {
    row.append(button(words.retry, () => ask("save")));
  }
  return [message, row];
}

/**
 * Gives a function that draws the panel, and waits for the end of a click: the button under the
 * mouse would be another one.
 *
 * @param {() => void} draw
 */
export function whenReleased(draw) {
  let isPressed = false;
  let isLate = false;
  const drawNow = () => {
    isLate = isPressed;
    if (!isPressed) draw();
  };
  document.addEventListener("pointerdown", () => {
    isPressed = true;
  });
  for (const name of ["pointerup", "pointercancel"]) {
    document.addEventListener(name, () => {
      // The click comes just after.
      setTimeout(() => {
        isPressed = false;
        if (isLate) drawNow();
      });
    });
  }
  return drawNow;
}

/**
 * Looks at the files when the page gets the focus back, since somebody may have changed them, and
 * asks before leaving a page that has something to lose.
 *
 * @param {object} page
 * @param {() => void} page.check
 * @param {() => boolean} page.isBusy Whether something is typed, or being saved.
 * @param {() => boolean} page.isWrong Whether something cannot be saved.
 * @param {Window | null} page.frame
 */
export function watch({ check, isBusy, isWrong, frame }) {
  let isLeaving = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
  for (const shown of [window, frame]) {
    shown?.addEventListener("focus", () => {
      if (!isBusy()) check();
    });
  }
  window.addEventListener("beforeunload", (event) => {
    if (!isLeaving && (isBusy() || isWrong())) event.preventDefault();
  });
  return {
    /**
     * Goes to the other page. The program keeps what could not be saved.
     *
     * @param {string} path
     * @param {string} [field] Where the other page puts the caret.
     */
    goTo: (path, field = "") => {
      isLeaving = true;
      sessionStorage.setItem(fieldKey, field);
      location.assign(path);
    },
  };
}

const fieldKey = "field";

/** The field that the page before asks for, once, or nothing. */
export function takeField() {
  const field = sessionStorage.getItem(fieldKey) ?? "";
  sessionStorage.removeItem(fieldKey);
  return field;
}
