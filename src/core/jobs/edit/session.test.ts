import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import type { Application, Changes } from "../application.ts";
import {
  applicationChange,
  differences,
  type ApplicationChange,
} from "./change-application.ts";
import { openApplication } from "./session.ts";

const path = "/data/applications/workshop/application.json";
const cvPath = "/data/cvs/web.json";
const paths = dataPaths("/data", "linux");
const { label, summary, skills } = exampleApplication.changes;

async function opened(changes: Changes = {}, cv: Cv = exampleCv) {
  const content = JSON.stringify({ ...exampleApplication, changes });
  const disk = memoryDisk({ [path]: content, [cvPath]: JSON.stringify(cv) });
  const session = await openApplication("workshop", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Application;
  const { change, state } = session.value;
  const ask = (asked: ApplicationChange) => change(asked, state().revision);
  const write = (
    field: Extract<ApplicationChange, { do: "write" }>["field"],
    value: string,
  ) => ask({ do: "write", field, value });
  return { ...session.value, disk, content, saved, ask, write };
}

test("an application, or a CV, that cannot be read is not opened", async () => {
  const problemOf = async (
    files: Record<string, string>,
    name = "workshop",
  ) => {
    const disk = memoryDisk(files);
    const session = await openApplication(name, { disk, paths });
    return session.ok ? null : session.problem.name;
  };
  const application = { [path]: JSON.stringify(exampleApplication) };
  assert.equal(await problemOf({}), "application-not-found");
  assert.equal(await problemOf({}, "My job"), "application-name-invalid");
  assert.equal(await problemOf({ [path]: "{" }), "application-unreadable");
  assert.equal(await problemOf(application), "cv-not-found");
  assert.equal(
    await problemOf({ ...application, [cvPath]: "{" }),
    "cv-unreadable",
  );
});

test("the file is left alone until something changes", async () => {
  const { disk, content, save, state } = await opened();
  await save();
  assert.equal(disk.files.get(path), content);
  assert.deepEqual([state().problem, state().canUndo], [null, false]);
});

test("the first change of the profile copies it, and the title is written alone", async () => {
  const { write, saved } = await opened();
  await write("basics.summary.text", " At  ease ");
  const { title } = exampleCv.basics.summary ?? assert.fail();
  assert.deepEqual(saved().changes, { summary: { title, text: "At ease" } });
  await write("basics.label", "Tester");
  assert.deepEqual(saved().changes, {
    ...{ summary: { title, text: "At ease" }, label: "Tester" },
  });
});

test("all that is not the changes stays as it was, whatever is asked", async () => {
  const { ask, write, saved } = await opened();
  const actions: ApplicationChange[] = [
    { do: "write", field: "basics.summary.title", value: "About me" },
    { do: "resize", scale: 0.9 },
    { do: "leave", group: 0 },
    { do: "tick", skill: "sql" },
    { do: "moveGroup", from: 0, to: 1 },
    { do: "restore", what: "summary" },
  ];
  await write("basics.label", "Tester");
  for (const action of actions) assert.ok(await ask(action), action.do);
  const { changes } = saved();
  assert.deepEqual(saved(), { ...exampleApplication, changes });
  assert.deepEqual(Object.keys(changes).toSorted(), [
    ...["label", "scale", "skills"],
  ]);
});

test("a page cannot ask for anything else", () => {
  const wrong = [
    { do: "write", field: "basics.firstName", value: "x" },
    { do: "write", field: "sections[1].title", value: "x" },
    { do: "write", field: "basics.label", value: 1 },
    { do: "restore", what: "steps" },
    { do: "resize", scale: 2 },
    { do: "tick", skill: ["Git"] },
    { do: "send", on: "2027-01-04" },
    { do: "set", field: "basics.label", value: "x" },
  ];
  for (const asked of wrong) {
    assert.ok(
      !applicationChange.safeParse(asked).success,
      JSON.stringify(asked),
    );
  }
});

test("a title that is emptied is a problem, and the file keeps the last one", async () => {
  const { write, state, saved } = await opened();
  await write("basics.label", "Tester");
  await write("basics.label", "");
  assert.deepEqual(state().problem, {
    name: "application-invalid",
    fields: ["changes.label"],
  });
  assert.equal(saved().changes.label, "Tester");
});

test("a profile is added to an application whose CV has none, and only then", async () => {
  const { summary: own, ...basics } = exampleCv.basics;
  assert.ok(own);
  const it = await opened({}, { ...exampleCv, basics });
  const text = { do: "write", field: "basics.summary.text" } as const;
  assert.equal(await it.ask({ ...text, value: "x" }), false);
  assert.equal(await it.ask({ do: "addSummary" }), true);
  assert.equal(it.state().problem?.name, "application-invalid");
  await it.write("basics.summary.title", "Profile");
  await it.write("basics.summary.text", "At ease");
  assert.deepEqual(it.saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
  const other = await opened();
  assert.equal(await other.ask({ do: "addSummary" }), false);
});

test("what differs from the CV is known, and can be taken back", async () => {
  const all = { label, summary, skills, scale: 0.9 };
  const { ask, state } = await opened(all);
  const now = () => differences(state().value.changes, exampleCv);
  assert.deepEqual(now(), ["label", "summary", "skills", "scale"]);
  for (const what of now()) await ask({ do: "restore", what });
  assert.deepEqual([now(), state().value.changes], [[], {}]);
  const same = { label: exampleCv.basics.label, scale: 1 };
  assert.deepEqual(differences(same, exampleCv), []);
});

test("Undo brings back the exact application before", async () => {
  const { ask, undo, saved } = await opened({ skills });
  const before = saved();
  await ask({ do: "tick", skill: "sql" });
  await ask({ do: "restore", what: "skills" });
  await undo();
  assert.equal(saved().changes.skills?.length, 2);
  await undo();
  assert.deepEqual(saved(), before);
});

test("an application is sent once, after it was prepared", async () => {
  const { ask, undo, saved } = await opened();
  const send = { do: "send", on: "2027-01-05" } as const;
  assert.equal(await ask(send), true);
  assert.deepEqual(saved().steps, [
    ...exampleApplication.steps,
    { on: "2027-01-05", state: "sent" },
  ]);
  assert.equal(await ask(send), false);
  await undo();
  assert.deepEqual(saved().steps, exampleApplication.steps);
});

test("the CV is the last right one of its file", async () => {
  const { disk, cv, cvProblem, readCv } = await opened();
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, null]);
  disk.files.set(cvPath, "{");
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, { name: "cv-unreadable" }]);
});

test("a file that is broken, or that starts from another CV, cannot be taken", async () => {
  const { disk, write, takeFile, state, keepMine, saved } = await opened();
  const other = JSON.stringify({ ...exampleApplication, cv: "other" });
  for (const [content, refused] of [
    ["{", { name: "application-unreadable" }],
    [other, { name: "application-invalid", fields: ["cv"] }],
  ] as const) {
    disk.files.set(path, content);
    await write("basics.label", "Tester");
    await takeFile();
    assert.deepEqual(state().problem, {
      ...{ name: "application-changed-elsewhere", file: "application.json" },
      refused,
    });
  }
  await keepMine();
  assert.deepEqual([saved().cv, saved().changes.label], ["web", "Tester"]);
});
