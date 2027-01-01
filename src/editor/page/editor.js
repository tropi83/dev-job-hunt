import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openItems } from "./items.js";
import { openMaking } from "./making.js";
import {
  nameIn,
  problemRows,
  showState,
  showWords,
  takeField,
  watch,
  whenReleased,
} from "./panel.js";
import { call } from "./program.js";
import { openSheet, takeBack } from "./sheet.js";

/** @typedef {import("../../core/cv/edit/view.ts").Opening} Opening */

const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);

const opening = /** @type {Opening} */ (await call("open"));
const { words } = opening;
showWords(words);

const file = openFile({
  /** @type {import("../../core/cv/edit/view.ts").View} */
  first: opening,
  flush: () => {
    sheet.flush();
  },
  start: ({ draws }) => {
    if (draws === true) sheet.hold();
    showState("busy", words.saving);
  },
  receive: (view, { draws, focus = "" }) => {
    if (draws === true || !view.accepted) sheet.draw(view.sheet);
    if (focus !== "") sheet.focus(focus);
  },
  show: showView,
  fail: (hasStopped) => {
    showState("wrong", hasStopped ? words.stopped : words.failed);
  },
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});
const { ask } = file;

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (change, then) => {
    const body = () => ({ change, revision: file.view().revision });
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

const drawPanel = whenReleased(() => {
  const { problem } = file.view();
  problemBox.hidden = problem === null;
  if (problem !== null) {
    problemBox.replaceChildren(
      ...problemRows(problem, { words, buttonTo, ask }),
    );
  }
  items.draw();
});

const frame = byId("frame", HTMLIFrameElement);
const sheet = await openSheet(
  frame,
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
const items = openItems({
  ...{ frame, sheet, opening, nameOf, change: orders.change },
  cvOf: () => file.view().cv,
});
const making = openMaking({
  ...{ opening, buttonTo, check: orders.save, settle: file.settle },
  viewOf: file.view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (value) => {
    orders.change({ do: "set", field: "scale", value }, {});
  },
  fit: () => {
    void ask("fit", undefined, { draws: true });
  },
});
showView();

/** @param {string} field */
function nameOf(field) {
  return nameIn(words, file.view().cv, field);
}

function showView() {
  const { problem, canUndo, canRedo } = file.view();
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  drawPanel();
  if (file.isBusy()) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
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

const { goTo } = watch({
  check: orders.save,
  isBusy: () => file.isBusy() || sheet.isWaiting(),
  isWrong: () => file.view().problem !== null,
  frame: sheet.document.defaultView,
});

if (opening.isOfApplication) {
  byId("shared", HTMLElement).hidden = false;
  byId("export", HTMLButtonElement).hidden = true;
  byId("back", HTMLButtonElement).addEventListener("click", () => {
    void file.settle().then((isDone) => {
      if (isDone) goTo("/application.html");
    });
  });
}
const wanted = takeField();
if (wanted !== "" && !sheet.focus(wanted)) items.focus(wanted);
