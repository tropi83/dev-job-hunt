import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openItems } from "./items.js";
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
byId("cv", HTMLElement).textContent = opening.cvName;

/** The sheet that the program gave last: another one means that the CV changed. */
let known = opening.sheet;
/** The field where the caret was last, or nothing. */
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
  change: (asked, then) => {
    change(asked, then === undefined ? {} : { ...then, draws: true });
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
  leave: () => {
    items.enter();
  },
  /** @param {string} field */
  select: (field) => {
    chosen = field;
    items.select(field);
  },
  /** @type {import("./sheet.js").Orders["move"]} */
  move: (field, step) => {
    items.step(field, step);
  },
};

const skills = openSkills({
  words,
  skillsOf: () => application.view().skills,
  change: (asked) => {
    change(asked, { draws: true });
  },
  share: (skill) => {
    void application.ask("share", () => ({ skill }), { checks: true });
  },
});

const drawPanel = whenReleased(() => {
  skills.draw();
  drawProblems();
  drawDifferences();
  items.draw();
  const { canSend, sentOn } = application.view();
  sendButton.hidden = !canSend;
  byId("note", HTMLElement).hidden = !canSend;
  sentLine.hidden = sentOn === null;
  sentLine.textContent = `${words.sentOn} ${sentOn ?? ""}`;
});

const frame = byId("frame", HTMLIFrameElement);
const sheet = await openSheet(
  frame,
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
const items = openItems({
  ...{ frame, sheet, opening, nameOf, change: orders.change },
  cvOf: () => application.view().cv,
});
const making = openMaking({
  ...{ opening, folder: "application/", buttonTo, check: orders.save },
  viewOf: application.view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (value) => {
    change({ do: "set", field: "scale", value }, { draws: true });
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
  else items.hide();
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
  const { cvProblem, changed, places } = application.view();
  if (isDone.includes(false) || cvProblem !== null) return;
  // The same text, where the CV has it.
  const isNew = changed.some(
    ({ field, before }) => field === chosen && before === null,
  );
  goTo("/", isNew ? "" : (places[chosen] ?? chosen));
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

/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    show("frame");
    if (!sheet.focus(field)) items.focus(field);
  });
}

function showView() {
  sheet.showWrong(application.view().problem?.fields ?? []);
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
    ...differs.map(({ what }) => {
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
