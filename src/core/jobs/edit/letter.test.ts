import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { openLetter } from "./letter.ts";

const path = "/data/applications/workshop/letter.txt";
const store = { paths: dataPaths("/data", "linux") };

async function opened(content: string | null, locked: string[] = []) {
  const files = content === null ? {} : { [path]: content };
  const disk = memoryDisk(files, { locked });
  const session = await openLetter("workshop", { ...store, disk });
  const write = (text: string) =>
    session.change(text, session.state().revision);
  return { ...session, write, disk, saved: () => disk.files.get(path) };
}

const elsewhere = {
  name: "application-changed-elsewhere",
  file: "letter.txt",
  refused: null,
};

test("what is written is in the file, letter by letter", async () => {
  const { write, saved, state } = await opened("Hello,\n");
  await write("  Hello,\n\n\tCamille  \n");
  assert.equal(saved(), "  Hello,\n\n\tCamille  \n");
  assert.equal(state().problem, null);
});

test("a letter that does not exist is created by its first change, and not before", async () => {
  const { write, save, saved, state } = await opened(null);
  await save();
  assert.deepEqual([state().value, saved()], ["", undefined]);
  await write("H");
  assert.equal(saved(), "H");
});

test("line breaks have one form, and the file is not written for that", async () => {
  const { save, state, saved, write } = await opened("One\r\ntwo");
  await save();
  assert.deepEqual([state().value, saved()], ["One\ntwo", "One\r\ntwo"]);
  await write("One\r\ntwo\r\nthree");
  assert.equal(saved(), "One\ntwo\nthree");
});

test("each pause is an action, that Undo takes back and Redo makes again", async () => {
  const { write, undo, redo, saved } = await opened("");
  await write("One");
  await write("One two");
  await undo();
  assert.equal(saved(), "One");
  await redo();
  assert.equal(saved(), "One two");
});

test("a letter that is emptied leaves an empty file, even when the other version was asked about", async () => {
  const { disk, write, keepMine, saved, state } = await opened("Hello,");
  await write("");
  assert.equal(saved(), "");
  disk.files.set(path, "From Claude");
  await write("");
  await keepMine();
  assert.deepEqual([saved(), state().problem], ["", null]);
});

test("a letter changed elsewhere asks which version to keep", async () => {
  const { disk, write, takeFile, undo, saved, state } = await opened("Hello,");
  disk.files.set(path, "From Claude");
  await write("Mine");
  assert.deepEqual(state().problem, elsewhere);
  assert.equal(saved(), "From Claude");
  await takeFile();
  assert.deepEqual([state().value, state().problem], ["From Claude", null]);
  await undo();
  assert.equal(saved(), "Mine");
});

test("nothing is lost when only the file changed, and something is when both did", async () => {
  const { disk, write, unsaved, finished } = await opened("Hello,");
  assert.equal(await unsaved(), null);
  disk.files.set(path, "From Claude");
  assert.equal(await unsaved(), null);
  assert.deepEqual(await finished(), { ok: false, problem: elsewhere });
  await write("Mine");
  assert.deepEqual(await unsaved(), elsewhere);
});

test("a letter that another program holds is not lost", async () => {
  const locked = [path];
  const { write, unsaved, saved } = await opened("Hello,", locked);
  await write("Mine");
  assert.deepEqual(await unsaved(), { name: "output-locked" });
  locked.pop();
  assert.equal(await unsaved(), null);
  assert.equal(saved(), "Mine");
});
