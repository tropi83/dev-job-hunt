import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openMaking } from "./making.js";
import {
  nameIn,
  problemRows,
  showState,
  showWords,
  watch,
  whenReleased,
} from "./panel.js";
import { call } from "./program.js";
import { openSheet, takeBack } from "./sheet.js";
import { openSkills } from "./skills.js";

/**
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationOpening} ApplicationOpening
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationView} ApplicationView
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {import("./file.js").Then} Then
 */

const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);
const sendButton = byId("send", HTMLButtonElement);
const sentLine = byId("sent", HTMLElement);

const opening = /** @type {ApplicationOpening} */ (
  await call("application/open")
);
const { words, offer } = opening;
showWords(words);
byId("job", HTMLElement).textContent = offer.title;
byId("company", HTMLElement).textContent = offer.company;

/** The sheet that the program gave last: another one means that the CV changed. */
let known = opening.sheet;
/** The field of the text of the CV that was clicked last, or nothing. */
let chosen = "";

const application = openFile({
  /** @type {ApplicationView} */
  first: opening,
  folder: "application/",
  flush: () => {
    sheet.flush();
  },
  start: ({ draws }) => {
    if (draws === true) sheet.hold();
    showState("busy", words.saving);
  },
  receive: (view, { draws, checks, focus = "" }) => {
    const isOther = checks === true && view.sheet !== known;
    known = view.sheet;
    if (draws === true || isOther || !view.accepted) sheet.draw(view.sheet);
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

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (asked) => {
    // A text is written. Nothing is added to an application from its sheet, nor removed.
    if (asked.do !== "set" || typeof asked.value === "number") return;
    const { field, value } = asked;
    const writable = /** @type {"basics.label"} */ (field);
    change({ do: "write", field: writable, value });
  },
  undo: () => {
    void application.ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void application.ask("redo", undefined, { draws: true });
  },
  save: () => {
    void application.ask("save", undefined, { checks: true });
  },
  leave: () => undefined,
  select: choose,
  move: () => undefined,
};

const skills = openSkills({
  words,
  skillsOf: () => application.view().skills,
  change: (asked) => {
    change(asked, { draws: true });
  },
});

const drawPanel = whenReleased(() => {
  skills.draw();
  drawProblems();
  drawDifferences();
  drawCv();
  const { canSend, sentOn } = application.view();
  sendButton.hidden = !canSend;
  byId("note", HTMLElement).hidden = !canSend;
  sentLine.hidden = sentOn === null;
  sentLine.textContent = `${words.sentOn} ${sentOn ?? ""}`;
});

const sheet = await openSheet(
  byId("frame", HTMLIFrameElement),
  {
    ...{ html: opening.html, plainKeys: opening.plainKeys, nameOf },
    canWrite: (field) => opening.writable.includes(field),
  },
  orders,
);
const making = openMaking({
  ...{ opening, folder: "application/", buttonTo, check: orders.save },
  viewOf: application.view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (scale) => {
    change({ do: "resize", scale }, { draws: true });
  },
  fit: () => {
    void application.ask("fit", undefined, { draws: true });
  },
  settle: application.settle,
});
showView();

/**
 * @param {ApplicationChange | (() => ApplicationChange | null)} asked A function when it depends on
 *   what was asked before. It may find that there is nothing to change any more.
 * @param {Then} [then]
 */
function change(asked, then) {
  const body = () => {
    const { revision } = application.view();
    const now = typeof asked === "function" ? asked() : asked;
    return now && { change: now, revision };
  };
  void application.ask("change", body, then);
}

/** @param {string} field */
function nameOf(field) {
  return nameIn(words, application.view().cv, field);
}

/**
 * Says to whom a text belongs, and goes to a skill in the panel.
 *
 * @param {string} field
 */
function choose(field) {
  const [, part, group, skill] =
    /^sections\[(\d+)\]\.items\[(\d+)\]\.(?:name|keywords\[(\d+)\])$/u.exec(
      field,
    ) ?? [];
  const { sections } = application.view().cv;
  const isSkill =
    part !== undefined && sections[Number(part)]?.type === "skills";
  chosen = isSkill || opening.writable.includes(field) ? "" : field;
  sheet.mark(chosen);
  drawPanel();
  if (!isSkill) return;
  skills.focus(Number(group), skill === undefined ? undefined : Number(skill));
}

/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    if (!sheet.focus(field)) choose(field);
  });
}

function showView() {
  const { problem, canUndo, canRedo } = application.view();
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  sheet.mark(chosen);
  drawPanel();
  if (application.isBusy()) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

function drawProblems() {
  const { problem, cvProblem } = application.view();
  /** @type {HTMLElement[]} */
  const rows = [];
  if (problem !== null) {
    const { ask } = application;
    rows.push(...problemRows(problem, { words, buttonTo, ask }));
  }
  if (cvProblem !== null) {
    const message = document.createElement("p");
    message.textContent = cvProblem;
    rows.push(message);
  }
  problemBox.hidden = rows.length === 0;
  problemBox.replaceChildren(...rows);
}

function drawDifferences() {
  const { differs } = application.view();
  byId("differences", HTMLElement).hidden = differs.length === 0;
  byId("restore", HTMLElement).replaceChildren(
    ...differs.map((what) => {
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = words.changing[what];
      const restore = button(words.restore, () => {
        change({ do: "restore", what }, { draws: true });
      });
      restore.ariaLabel = `${words.changing[what]}: ${words.restore}`;
      row.append(name, restore);
      return row;
    }),
  );
}

function drawCv() {
  byId("chosen", HTMLElement).hidden = chosen === "";
  const hasProfile = application.view().cv.basics.summary !== undefined;
  const add = button(`+ ${words.parts.summary}`, () => {
    const focus = "basics.summary";
    change({ do: "addSummary" }, { draws: true, focus });
  });
  byId("missing", HTMLElement).replaceChildren(...(hasProfile ? [] : [add]));
}

undoButton.addEventListener("click", orders.undo);
redoButton.addEventListener("click", orders.redo);
// The text keeps its selection.
boldButton.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
boldButton.addEventListener("click", sheet.bold);
sendButton.addEventListener("click", () => {
  void application.ask("send");
});

document.addEventListener("keydown", (event) => takeBack(event, orders));

watch({
  check: orders.save,
  isBusy: () => application.isBusy() || sheet.isWaiting(),
  isWrong: () => application.view().problem !== null,
  frame: sheet.document.defaultView,
});
