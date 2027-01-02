import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applicationWords,
  editProblem,
  exportReport,
  letterReport,
} from "../../../messages/en.ts";
import { exampleApplication } from "../../../testing/application.ts";
import { openWorkshop } from "../../../testing/application-editor.ts";
import { inventedBrowser } from "../../../testing/browser.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
import type { Opening, Report, View } from "../../cv/edit/view.ts";
import { exampleCv } from "../../cv/example.ts";
import { fail, succeed } from "../../result.ts";
import { readTheme } from "../../theme/theme.ts";
import type { Application } from "../application.ts";
import type { ApplyingProblem } from "../make-application.ts";
import type {
  ApplicationOpening,
  ApplicationView,
  LetterView,
} from "./view.ts";

const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
assert.ok(loaded.ok);
const theme = loaded.value;

const folder = "/data/applications/workshop";
const path = `${folder}/application.json`;
const cvPath = "/data/cvs/web.json";

async function opened({
  changes = {},
  files = {},
  height = 500,
}: {
  changes?: Application["changes"];
  files?: Record<string, string>;
  height?: number;
} = {}) {
  const disk = memoryDisk({
    [path]: JSON.stringify({ ...exampleApplication, changes }),
    [cvPath]: JSON.stringify(exampleCv),
    ...files,
  });
  let refusal: ApplyingProblem | null = null;
  let exports = 0;
  const calls = await openWorkshop({
    ...{ disk, theme, openBrowser: inventedBrowser({ height }) },
    exportAll: () => {
      exports++;
      const path = "/data/exports/CV.pdf";
      return Promise.resolve(refusal === null ? succeed(path) : fail(refusal));
    },
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) ?? null;
  const view = async (name: string, body?: unknown) =>
    (await ask(`application/${name}`, body)) as ApplicationView;
  const change = async (asked: object) => {
    const { revision } = await view("save");
    return await view("change", { change: asked, revision });
  };
  const write = (field: string, value: string) =>
    change({ do: "set", field, value });
  const letter = async (name: string, body?: unknown) =>
    (await ask(`letter/${name}`, body)) as LetterView;
  const report = async (name: string) =>
    ((await ask(`application/${name}`)) as { report: Report | null }).report;
  return {
    ...{ disk, calls, ask, view, change, write, letter, report },
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
    refuse: (problem: ApplyingProblem) => (refusal = problem),
    exportCount: () => exports,
  };
}

test("the page receives the sheet of the application, its offer and its texts", async () => {
  const offer = "# The offer\n\n<b>Full stack</b>";
  const { view } = await opened({
    changes: { label: "Full stack developer", scale: 0.9 },
    files: { [`${folder}/offer.md`]: offer },
  });
  const opening = (await view("open")) as ApplicationOpening;
  assert.ok(opening.html.includes(opening.sheet));
  assert.match(opening.sheet, />Full stack developer</u);
  assert.match(opening.sheet, /--cv-scale:0\.9/u);
  assert.deepEqual(opening.words, applicationWords);
  assert.deepEqual(opening.offer, {
    ...{ company: "Fictional Workshop", title: "Full stack developer" },
    ...{ url: "https://jobs.example.com/42", text: offer },
  });
  assert.deepEqual(
    opening.differs.map(({ what }) => what),
    ["label", "scale"],
  );
  assert.equal(opening.cv.basics.label, "Full stack developer");
  // The language belongs to the CV.
  assert.deepEqual(opening.panelFields, ["basics.contactsTitle"]);
  assert.deepEqual(
    [opening.canSend, opening.sentOn, opening.cvProblem],
    [false, null, null],
  );
});

test("the calls of a page cannot name a file, and change nothing else", async () => {
  const { ask, saved, disk } = await opened();
  const before = [...disk.files];
  const revision = 0;
  for (const change of [
    { do: "write", field: "sections[1].title", value: "x" },
    { do: "set", field: "basics.label", value: "x", cv: "other" },
    { do: "send", on: "2027-01-05" },
    { do: "tick", skill: "git", group: "Invented" },
  ]) {
    assert.equal(await ask("application/change", { change, revision }), null);
  }
  for (const body of [null, { change: "x" }, { change: "x", path: "/etc" }]) {
    assert.equal(await ask("letter/change", body), null);
  }
  assert.deepEqual([...disk.files], before);
  assert.deepEqual(saved().changes, {});
});

test("a change gives the new sheet, and a late one is refused", async () => {
  const { write, view, saved } = await opened();
  const { accepted, sheet, differs } = await write("basics.label", "Tester");
  assert.ok(accepted);
  assert.match(sheet, />Tester</u);
  assert.deepEqual(differs, [{ what: "label", isMoved: false }]);
  assert.equal(saved().changes.label, "Tester");
  const change = { do: "set", field: "scale", value: 0.9 };
  const late = await view("change", { change, revision: 0 });
  assert.deepEqual([late.accepted, late.cv.scale], [false, 1]);
});

test("an emptied text is named as the sheet names it", async () => {
  const { write, saved } = await opened();
  const { problem } = await write("basics.summary.text", "");
  assert.deepEqual(problem?.fields, ["basics.summary.text"]);
  assert.equal(saved().changes.summary, undefined);
});

test("a correction of the CV is on the sheet, and a broken CV leaves the last one", async () => {
  const { disk, view } = await opened();
  const basics = { ...exampleCv.basics, firstName: "Dominique" };
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, basics }));
  assert.match((await view("save")).sheet, />Dominique</u);
  disk.files.set(cvPath, "{");
  const { sheet, cvProblem } = await view("save");
  assert.match(sheet, />Dominique</u);
  assert.equal(cvProblem, editProblem({ name: "cv-unreadable" }));
});

test("a file changed elsewhere is named, and its version can be taken", async () => {
  const { disk, view, letter } = await opened();
  const other = { ...exampleApplication, changes: { scale: 0.8 } };
  disk.files.set(path, JSON.stringify(other));
  disk.files.set(`${folder}/letter.txt`, "From Claude");
  const { problem } = await view("save");
  assert.match(problem?.message ?? "", /application\.json/u);
  assert.equal(problem?.canTake, true);
  assert.equal((await view("take")).cv.scale, 0.8);
  const { problem: ofLetter } = await letter("save");
  assert.match(ofLetter?.message ?? "", /letter\.txt/u);
  assert.equal((await letter("take")).text, "From Claude");
});

test("the letter is saved by itself, with its length", async () => {
  const { disk, letter, write } = await opened();
  const { text, revision, length } = await letter("open");
  assert.deepEqual([text, length.isRight], ["", true]);
  const long = "word ".repeat(301);
  const after = await letter("change", { change: long, revision });
  assert.deepEqual([after.text, after.problem], [long, null]);
  assert.deepEqual(after.length, {
    isRight: false,
    message: letterReport(301, 300),
  });
  assert.equal(disk.files.get(`${folder}/letter.txt`), long);
  await write("basics.label", "");
  assert.equal((await letter("undo")).text, "");
});

test("the length is the one of the adapted CV, and one call makes it fit", async () => {
  const { report, view, saved } = await opened({ height: 900 });
  assert.equal((await report("measure"))?.isRight, false);
  const { accepted, cv } = await view("fit");
  assert.ok(accepted);
  assert.ok(cv.scale < 1);
  assert.equal(saved().changes.scale, cv.scale);
  assert.equal((await report("measure"))?.isRight, true);
});

test("an export waits for what is not saved, in the application, the letter and the CV", async () => {
  const it = await opened();
  const isRefused = async () => {
    assert.equal((await it.report("export"))?.isRight, false);
    assert.equal(it.exportCount(), 0);
  };
  await it.write("basics.label", "");
  await isRefused();
  await it.write("basics.label", "Tester");

  it.disk.files.set(`${folder}/letter.txt`, "From Claude");
  await isRefused();
  await it.letter("take");

  const { revision } = (await it.ask("open")) as View;
  const change = { do: "set", field: "basics.firstName", value: "" };
  await it.ask("change", { change, revision });
  await isRefused();
  await it.ask("undo");
  assert.deepEqual(await it.report("export"), {
    ...{ isRight: true, fields: [] },
    message: exportReport("/data/exports/CV.pdf"),
  });
});

test("a refused export says why, and does not let the application be sent", async () => {
  const { report, refuse, view } = await opened();
  refuse({ name: "cv-skill-unknown", fields: ["changes.skills[0].name"] });
  const refused = await report("export");
  assert.deepEqual([refused?.isRight, refused?.fields], [false, []]);
  assert.equal((await view("save")).canSend, false);
});

test("an application is marked as sent after an export, once, and Undo takes it back", async () => {
  const { report, view, saved } = await opened();
  assert.equal((await view("send")).accepted, false);
  await report("export");
  assert.equal((await view("save")).canSend, true);
  const sent = await view("send");
  assert.deepEqual(
    [sent.accepted, sent.canSend, sent.sentOn],
    [true, false, "2027-01-05"],
  );
  assert.deepEqual(saved().steps.at(-1), { on: "2027-01-05", state: "sent" });
  assert.equal((await view("send")).accepted, false);
  const { canSend, sentOn } = await view("undo");
  assert.deepEqual([canSend, sentOn], [true, null]);
});

test("the CV is edited from its application, without an export of its own", async () => {
  const { ask, calls, view } = await opened();
  assert.equal(calls.export, undefined);
  assert.equal(await ask("undo"), null);
  const { revision, isOfApplication } = (await ask("open")) as Opening;
  assert.equal(isOfApplication, true);
  const change = { do: "set", field: "basics.firstName", value: "Dominique" };
  await ask("change", { change, revision });
  assert.match((await view("open")).sheet, />Dominique</u);
});

test("a CV that only changed elsewhere is opened again, and one that is being changed is not", async () => {
  const { disk, ask } = await opened();
  const other = (scale: number) => {
    disk.files.set(cvPath, JSON.stringify({ ...exampleCv, scale }));
  };
  await ask("open");
  other(0.9);
  const again = (await ask("open")) as View;
  assert.deepEqual([again.cv.scale, again.problem], [0.9, null]);
  other(0.8);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  await ask("change", { change, revision: again.revision });
  const { cv, problem } = (await ask("open")) as View;
  assert.equal(cv.basics.label, "Tester");
  assert.equal(problem?.name, "cv-changed-elsewhere");
});

test("the page receives each text that differs, with the one of the CV, and what is left out", async () => {
  const { write, change } = await opened();
  const list = "sections[1].items[0].highlights";
  await change({ do: "remove", field: `${list}[0]` });
  const { changed, left, places } = await write("basics.label", "Tester");
  assert.deepEqual(changed, [
    { field: "basics.label", before: exampleCv.basics.label },
  ]);
  assert.deepEqual(left, [
    {
      field: `${list}[0]`,
      text: "Cut the build from 12 to 3 minutes on every branch",
    },
  ]);
  assert.deepEqual(places, { [`${list}[0]`]: `${list}[1]` });
});

test("the length is measured without the texts that are still empty", async () => {
  const { change, report } = await opened();
  const list = "sections[1].items[0].highlights";
  const { problem } = await change({ do: "add", list });
  assert.equal(problem, null);
  assert.equal((await report("measure"))?.isRight, true);
});

const added = { do: "addSkill", group: "Tools", skill: "Invented Tool" };
const share = { skill: "invented tool" };
const toolsIn = (content: unknown) => {
  const { sections } = JSON.parse(String(content)) as typeof exampleCv;
  const [part] = sections;
  return part?.type === "skills" ? part.items[1]?.keywords : undefined;
};

test("a skill is put in the CV, and nothing else of the application", async () => {
  const { disk, change, view, ask } = await opened();
  await change(added);
  await change({ do: "set", field: "basics.label", value: "Tester" });
  const before = disk.files.get(path);
  const { skills, cvProblem } = await view("share", share);
  assert.equal(cvProblem, null);
  assert.deepEqual(toolsIn(disk.files.get(cvPath)), [
    ...["Node.js", "PostgreSQL", "Git", "Invented Tool"],
  ]);
  const { basics } = JSON.parse(
    String(disk.files.get(cvPath)),
  ) as typeof exampleCv;
  assert.deepEqual(basics, exampleCv.basics);
  assert.equal(disk.files.get(path), before);
  assert.ok(skills.groups[1]?.skills.every(({ isOwn }) => isOwn));
  // Undo belongs to the application, and the history of the CV to its own page.
  await view("undo");
  assert.equal(toolsIn(disk.files.get(cvPath))?.length, 4);
  await ask("undo");
  assert.equal(toolsIn(disk.files.get(cvPath))?.length, 3);
});

test("a skill that is there already, or that no application has, is not put in the CV", async () => {
  const { disk, ask, view } = await opened();
  const before = disk.files.get(cvPath);
  await view("share", { skill: "git" });
  await view("share", share);
  for (const body of [null, {}, { skill: 1 }, { ...share, cv: "other" }]) {
    assert.equal(await ask("application/share", body), null);
  }
  assert.equal(disk.files.get(cvPath), before);
});

test("nothing is added to a CV that waits for something, and the page says why", async () => {
  const { disk, ask, change, view } = await opened();
  await change(added);
  const { revision } = (await ask("open")) as View;
  const emptied = { do: "set", field: "basics.firstName", value: "" };
  await ask("change", { change: emptied, revision });
  const before = disk.files.get(cvPath);
  const { cvProblem } = await view("share", share);
  assert.match(cvProblem ?? "", /missing, empty or wrong/u);
  assert.equal(disk.files.get(cvPath), before);
  await ask("undo");
  disk.files.set(cvPath, "{");
  assert.ok((await view("share", share)).cvProblem);
  assert.equal(disk.files.get(cvPath), "{");
});

test("a page of the CV cannot put a whole value in it", async () => {
  const { ask } = await opened();
  const { revision } = (await ask("open")) as View;
  const change = { do: "put", field: "sections", value: [] };
  assert.equal(await ask("change", { change, revision }), null);
});
