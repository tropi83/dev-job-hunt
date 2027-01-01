import { button, byId } from "./elements.js";
import { openItems } from "./items.js";
import { openMaking } from "./making.js";
import { call } from "./program.js";
import { keyOf, openSheet, takeBack } from "./sheet.js";

/**
 * @typedef {import("../../core/cv/edit/view.ts").Opening} Opening
 * @typedef {import("../../core/cv/edit/view.ts").View} View
 * @typedef {{ draws?: boolean, focus?: string }} Then
 */

const stateLine = byId("state", HTMLElement);
const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);

const opening = /** @type {Opening} */ (await call("open"));
const { words } = opening;
/** @type {View} */
let view = opening;
/** How many calls have no answer yet. */
let asked = 0;
/** What is asked goes one after the other: each change needs the revision that the last one gave. */
let last = Promise.resolve();
/** Whether a button of the mouse is down, and whether the panel waits for it. */
let isPressed = false;
let isLate = false;

document.title = words.title;
for (const element of document.querySelectorAll("[data-word]")) {
  const word = element.getAttribute("data-word");
  element.textContent = words[/** @type {"undo"} */ (word)];
}

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (change, then) => {
    const body = () => ({ change, revision: view.revision });
    void ask(
      "change",
      body,
      then === undefined ? {} : { ...then, draws: true },
    );
  },
  undo: () => {
    void ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void ask("redo", undefined, { draws: true });
  },
  save: () => {
    void ask("save");
  },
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
const making = openMaking({
  ...{ opening, buttonTo, check: orders.save },
  viewOf: () => view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (value) => {
    orders.change({ do: "set", field: "scale", value }, {});
  },
  fit: () => {
    void ask("fit", undefined, { draws: true });
  },
  settle: () => {
    sheet.flush();
    return last;
  },
});
showView();

/**
 * The name of a field, which its part can change: the name of a job is a company.
 *
 * @param {string} field
 */
function nameOf(field) {
  const part = /^sections\[(\d+)\]/u.exec(field)?.[1];
  const type = part === undefined ? "" : view.cv.sections[Number(part)]?.type;
  const key = keyOf(field);
  return words.names[`${type ?? ""}.${key}`] ?? words.names[key] ?? key;
}

/**
 * Asks the program for something, then shows what it gives.
 *
 * @param {string} name
 * @param {() => object} [body] Called once what was asked before is done.
 * @param {Then} [then]
 */
function ask(name, body = () => ({}), { draws = false, focus = "" } = {}) {
  // What was typed goes first.
  sheet.flush();
  asked++;
  if (draws) sheet.hold();
  showState("busy", words.saving);
  last = last.then(async () => {
    try {
      view = /** @type {View} */ (await call(name, body()));
      if (draws || !view.accepted) sheet.draw(view.sheet);
      if (focus !== "") sheet.focus(focus);
      asked--;
      showView();
    } catch (error) {
      asked--;
      // A browser gives this error when nothing answers.
      const hasStopped = error instanceof TypeError;
      showState("wrong", hasStopped ? words.stopped : words.failed);
    }
    if (draws) sheet.release();
  });
  return last;
}

/**
 * @param {"busy" | "right" | "wrong"} state
 * @param {string} text
 */
function showState(state, text) {
  stateLine.dataset.state = state;
  stateLine.textContent = text;
}

function showView() {
  const { problem, canUndo, canRedo } = view;
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  drawPanel();
  if (asked > 0) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

/** Waits for the end of a click: the button under the mouse would be another one. */
function drawPanel() {
  isLate = isPressed;
  if (isPressed) return;
  showProblem();
  items.draw();
}

function showProblem() {
  const { problem } = view;
  problemBox.hidden = problem === null;
  if (problem === null) return;
  const message = document.createElement("p");
  message.textContent = problem.message;
  const row = document.createElement("div");
  row.className = "row";
  for (const field of problem.fields) {
    row.append(buttonTo(field));
  }
  if (problem.name === "cv-changed-elsewhere") {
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
  problemBox.replaceChildren(message, row);
}

/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    if (!sheet.focus(field)) items.focus(field);
  });
}

undoButton.addEventListener("click", orders.undo);
redoButton.addEventListener("click", orders.redo);
// The text keeps its selection.
boldButton.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
boldButton.addEventListener("click", sheet.bold);

document.addEventListener("keydown", (event) => takeBack(event, orders));

document.addEventListener("pointerdown", () => {
  isPressed = true;
});
for (const name of ["pointerup", "pointercancel"]) {
  document.addEventListener(name, () => {
    // The click comes just after.
    setTimeout(() => {
      isPressed = false;
      if (isLate) drawPanel();
    });
  });
}

// Somebody may have changed the file while this page was behind.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void ask("save");
});
for (const shown of [window, sheet.document.defaultView]) {
  shown?.addEventListener("focus", () => {
    if (asked === 0 && !sheet.isWaiting()) void ask("save");
  });
}

window.addEventListener("beforeunload", (event) => {
  if (asked > 0 || sheet.isWaiting() || view.problem !== null) {
    event.preventDefault();
  }
});
