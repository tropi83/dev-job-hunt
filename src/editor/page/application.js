import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openLetter } from "./letter.js";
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
/** The tab that is shown, by what it shows. */
let shown = "frame";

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
  fail: showFailure,
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});
const letter = openLetter({
  words,
  first: /** @type {import("../../core/jobs/edit/view.ts").LetterView} */ (
    await call("letter/open")
  ),
  start: () => {
    showState("busy", words.saving);
  },
  show: () => {
    drawPanel();
    showSaving();
  },
  fail: showFailure,
  save: () => {
    orders.save();
  },
});
const settle = () => Promise.all([application.settle(), letter.settle()]);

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
    void shownFile()?.ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void shownFile()?.ask("redo", undefined, { draws: true });
  },
  save: () => {
    void application.ask("save", undefined, { checks: true });
    void letter.ask("save");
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
  settle,
});
drawOffer();
show(shown);
showView();

/** The file that the tab shows, or null for the offer. */
function shownFile() {
  if (shown === "offer") return null;
  return shown === "letter" ? letter : application;
}

/** @param {string} tab */
function show(tab) {
  shown = tab;
  /** @type {NodeListOf<HTMLElement>} */
  const tabs = document.querySelectorAll("[data-tab]");
  for (const it of tabs) {
    const { tab: name = "" } = it.dataset;
    it.ariaPressed = String(name === tab);
    byId(name, HTMLElement).hidden = name !== tab;
  }
  if (tab === "frame") sheet.fit();
  showSaving();
}

/** Its text comes from a site: it is never anything else than text. */
function drawOffer() {
  byId("description", HTMLElement).textContent = offer.text ?? words.noOffer;
  if (offer.url === null) return;
  const link = document.createElement("a");
  link.href = offer.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = words.openOffer;
  byId("source", HTMLElement).append(link);
}

/** The program reads the CV again first: one that is broken cannot be shown. */
async function openCv() {
  orders.save();
  const isDone = await settle();
  if (isDone.includes(false) || application.view().cvProblem !== null) return;
  goTo("/", chosen);
}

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
    show("frame");
    if (!sheet.focus(field)) choose(field);
  });
}

function showView() {
  sheet.showWrong(application.view().problem?.fields ?? []);
  sheet.mark(chosen);
  drawPanel();
  if (!application.isBusy()) making.draw();
  showSaving();
}

/** What is said of the two files together, and the buttons for the one that is shown. */
function showSaving() {
  const view = shownFile()?.view();
  undoButton.disabled = view?.canUndo !== true;
  redoButton.disabled = view?.canRedo !== true;
  boldButton.disabled = shown !== "frame";
  const files = [application, letter];
  if (files.some((it) => it.isBusy())) return;
  const isSaved = files.every((it) => it.view().problem === null);
  if (isSaved) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

/** @param {boolean} hasStopped */
function showFailure(hasStopped) {
  showState("wrong", hasStopped ? words.stopped : words.failed);
}

function drawProblems() {
  const { cvProblem } = application.view();
  /** @type {HTMLElement[]} */
  const rows = [];
  for (const { view, ask } of [application, letter]) {
    const { problem } = view();
    if (problem === null) continue;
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
byId("open", HTMLButtonElement).addEventListener("click", () => void openCv());
for (const it of document.querySelectorAll("[data-tab]")) {
  it.addEventListener("click", () => {
    show(it.getAttribute("data-tab") ?? "");
  });
}

document.addEventListener("keydown", (event) => takeBack(event, orders));

const { goTo } = watch({
  check: orders.save,
  isBusy: () =>
    [application, letter].some((it) => it.isBusy()) ||
    [sheet, letter].some((it) => it.isWaiting()),
  isWrong: () => [application, letter].some((it) => it.view().problem !== null),
  frame: sheet.document.defaultView,
});
