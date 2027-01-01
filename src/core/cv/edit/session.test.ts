import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import type { Cv } from "../format.ts";
import { openSession } from "./session.ts";

const paths = dataPaths("/data", "linux");
const path = "/data/cvs/web.json";
// Written by hand: the editor would not put it on one line.
const byHand = JSON.stringify(exampleCv);

async function opened(locked: string[] = []) {
  const disk = memoryDisk({ [path]: byHand }, { locked });
  const session = await openSession("web", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Cv;
  const { change, state } = session.value;
  const label = (value: string) =>
    change({ do: "set", field: "basics.label", value }, state().revision);
  return { ...session.value, disk, saved, label };
}

const other = JSON.stringify({ ...exampleCv, scale: 0.9 });

test("a CV that cannot be read is not opened", async () => {
  const disk = memoryDisk({ [path]: "{" });
  const problemOf = async (name: string) => {
    const session = await openSession(name, { disk, paths });
    return session.ok ? null : session.problem.name;
  };
  assert.equal(await problemOf("web"), "cv-unreadable");
  assert.equal(await problemOf("absent"), "cv-not-found");
  assert.equal(await problemOf("My CV"), "cv-name-invalid");
});

test("the file is left alone until something changes", async () => {
  const { disk, save, state } = await opened();
  await save();
  assert.equal(disk.files.get(path), byHand);
  assert.deepEqual(state(), {
    ...{ cv: exampleCv, revision: 0, problem: null },
    ...{ canUndo: false, canRedo: false },
  });
});

test("a change is in the file at once", async () => {
  const { label, saved, state } = await opened();
  assert.equal(await label("Tester"), true);
  assert.equal(saved().basics.label, "Tester");
  assert.equal(state().problem, null);
  assert.equal(state().revision, 1);
});

test("changes that come together are made one after the other", async () => {
  const { change, saved } = await opened();
  const list = "basics.contacts";
  const results = await Promise.all([
    change({ do: "move", list, from: 0, to: 2 }, 0),
    change({ do: "remove", field: `${list}[0]` }, 1),
    change({ do: "remove", field: `${list}[0]` }, 2),
  ]);
  assert.deepEqual(results, [true, true, true]);
  assert.deepEqual(
    saved().basics.contacts.map(({ type }) => type),
    ["location"],
  );
});

test("a change made from an older sheet is refused, and so is one that is not possible", async () => {
  const { change, label, saved, state } = await opened();
  await label("Tester");
  const field = "basics.label";
  assert.equal(await change({ do: "set", field, value: "Late" }, 0), false);
  assert.equal(await change({ do: "remove", field }, 1), false);
  assert.equal(saved().basics.label, "Tester");
  assert.equal(state().revision, 1);
});

test("a required text that is empty leaves the last right version in the file", async () => {
  const { label, saved, state } = await opened();
  await label("Tester");
  await label("");
  assert.deepEqual(state().problem, {
    name: "cv-invalid",
    fields: ["basics.label"],
  });
  assert.equal(state().cv.basics.label, "");
  assert.equal(saved().basics.label, "Tester");
  await label("Developer");
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Developer");
});

test("a file changed elsewhere is not replaced without a word", async () => {
  const { disk, label, save, state } = await opened();
  disk.files.set(path, other);
  await save();
  const problem = { name: "cv-changed-elsewhere", refused: null };
  assert.deepEqual(state().problem, problem);
  await label("Tester");
  assert.deepEqual(state().problem, problem);
  assert.equal(disk.files.get(path), other);
});

test("the version of the editor is kept when it is asked", async () => {
  const { disk, label, keepMine, saved, state } = await opened();
  disk.files.set(path, other);
  await label("Tester");
  await keepMine();
  assert.equal(state().problem, null);
  assert.deepEqual([saved().basics.label, saved().scale], ["Tester", 1]);
});

test("the version of the file is taken when it is asked, and undo brings back the other", async () => {
  const { disk, label, takeFile, undo, saved, state } = await opened();
  disk.files.set(path, other);
  await label("Tester");
  await takeFile();
  assert.equal(state().problem, null);
  assert.equal(state().cv.scale, 0.9);
  assert.equal(disk.files.get(path), other);
  await undo();
  assert.deepEqual([saved().basics.label, saved().scale], ["Tester", 1]);
});

test("a file that is no longer a CV cannot be taken, and one that is gone can be written again", async () => {
  const { disk, label, takeFile, keepMine, saved, state } = await opened();
  disk.files.set(path, "{");
  await label("Tester");
  await takeFile();
  assert.deepEqual(state().problem, {
    name: "cv-changed-elsewhere",
    refused: { name: "cv-unreadable" },
  });
  disk.files.delete(path);
  await takeFile();
  assert.deepEqual(state().problem, {
    name: "cv-changed-elsewhere",
    refused: { name: "cv-not-found" },
  });
  assert.equal(state().cv.basics.label, "Tester");
  await keepMine();
  assert.equal(saved().basics.label, "Tester");
});

test("a file that was only arranged in another way is the same version", async () => {
  const { disk, label, saved, state } = await opened();
  disk.files.set(path, JSON.stringify(exampleCv, null, 4));
  await label("Tester");
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Tester");
});

test("a file that another program holds is written once it is free", async () => {
  const locked = [path];
  const { disk, label, save, saved, state } = await opened(locked);
  await label("Tester");
  assert.deepEqual(state().problem, { name: "output-locked" });
  assert.equal(disk.files.get(path), byHand);
  locked.pop();
  await save();
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Tester");
});

test("undo and redo go back and forth, in the file too", async () => {
  const { change, label, undo, redo, saved, state } = await opened();
  await label("Tester");
  await change({ do: "remove", field: "sections[0]" }, state().revision);
  await undo();
  assert.deepEqual(saved().sections, exampleCv.sections);
  assert.deepEqual([state().canUndo, state().canRedo], [true, true]);
  await undo();
  assert.deepEqual(saved(), exampleCv);
  assert.equal(state().canUndo, false);
  await undo();
  await redo();
  assert.equal(saved().basics.label, "Tester");
  await label("Developer");
  assert.equal(state().canRedo, false);
});

test("what is typed in one text is one action, and the same text again is none", async () => {
  const { change, label, undo, state } = await opened();
  await label("T");
  await label("Te");
  await label("Te");
  assert.equal(state().revision, 2);
  const field = "basics.firstName";
  await change({ do: "set", field, value: "Dominique" }, 2);
  await undo();
  assert.equal(state().cv.basics.label, "Te");
  await undo();
  assert.deepEqual(state().cv, exampleCv);
});

test("a hundred actions can be taken back, and no more", async () => {
  const { change, undo, state } = await opened();
  const list = "basics.contacts";
  for (let count = 0; count < 101; count++) {
    await change({ do: "move", list, from: 0, to: 1 }, count);
  }
  let undone = 0;
  for (; state().canUndo; undone++) await undo();
  assert.equal(undone, 100);
});

test("the finished CV is the one of the file, or the reason why it is not", async () => {
  const { change, label, finished, saved } = await opened();
  await change({ do: "add", list: "sections[7].lines" }, 0);
  assert.deepEqual(await finished(), { ok: true, value: saved() });
  await label("");
  assert.deepEqual(await finished(), {
    ok: false,
    problem: { name: "cv-invalid", fields: ["basics.label"] },
  });
});
