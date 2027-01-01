import assert from "node:assert/strict";
import { test } from "node:test";
import { editorWords } from "../../../messages/en.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { inventedTheme } from "../../../testing/theme.ts";
import { readTheme } from "../../theme/theme.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import { writePage } from "../page.ts";
import { editorCalls } from "./calls.ts";
import { changeCv } from "./change-cv.ts";
import { openSession } from "./session.ts";
import { plainKeys, type Opening, type View } from "./view.ts";

const loaded = readTheme(inventedTheme());
assert.ok(loaded.ok);
const theme = loaded.value;
const path = "/data/cvs/web.json";

async function opened() {
  const disk = memoryDisk({ [path]: JSON.stringify(exampleCv) });
  const paths = dataPaths("/data", "linux");
  const session = await openSession("web", { disk, paths });
  assert.ok(session.ok);
  const calls = editorCalls({
    ...{ session: session.value, theme, words: editorWords },
    describe: ({ name }) => `About ${name}`,
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) as View;
  return { disk, ask };
}

const label = (value: string, revision: number) => ({
  change: { do: "set", field: "basics.label", value },
  revision,
});

const keyOf = (field: string) =>
  /([a-zA-Z]+)(?:\[\d+\])?$/u.exec(field)?.[1] ?? "";

test("the page receives the sheet, the CV and its own texts", async () => {
  const { ask } = await opened();
  const opening = (await ask("open")) as Opening;
  assert.ok(opening.html.includes(opening.sheet));
  assert.deepEqual(opening.cv, exampleCv);
  assert.deepEqual(opening.words, editorWords);
  assert.deepEqual(
    [opening.accepted, opening.revision, opening.problem],
    [true, 0, null],
  );
});

test("a change gives back the new sheet, and a late one the last sheet", async () => {
  const { ask } = await opened();
  const view = await ask("change", label("Tester", 0));
  assert.deepEqual([view.accepted, view.revision], [true, 1]);
  assert.match(view.sheet, />Tester</u);
  const late = await ask("change", label("Late", 0));
  assert.deepEqual([late.accepted, late.revision], [false, 1]);
  assert.match(late.sheet, />Tester</u);
  assert.match((await ask("undo")).sheet, />Web developer</u);
  assert.match((await ask("redo")).sheet, />Tester</u);
});

test("what is not a change is refused", async () => {
  const { ask } = await opened();
  for (const body of [null, {}, { change: {}, revision: 0 }, label("a", 0.5)]) {
    assert.equal(await ask("change", body), null);
  }
});

test("a problem comes with its sentence, its fields, and whether the file can be taken", async () => {
  const { ask, disk } = await opened();
  assert.deepEqual((await ask("change", label("", 0))).problem, {
    ...{ name: "cv-invalid", message: "About cv-invalid" },
    ...{ fields: ["basics.label"], canTake: false },
  });
  disk.files.set(path, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  assert.deepEqual((await ask("save")).problem, {
    ...{ name: "cv-changed-elsewhere", fields: [], canTake: true },
    message: "About cv-changed-elsewhere",
  });
  assert.equal((await ask("take")).cv.scale, 0.9);
  disk.files.set(path, "{");
  assert.equal((await ask("save")).problem?.canTake, false);
  assert.equal((await ask("keep")).problem, null);
});

test("each text of the sheet has a name to show, and takes bold when the format does", () => {
  const { texts } = writePage(exampleCv, theme);
  for (const field of new Set(texts.map((it) => it.field))) {
    const key = keyOf(field);
    assert.ok(key in editorWords.names, field);
    const value = [{ bold: "a" }];
    const takesBold = changeCv(exampleCv, { do: "set", field, value }) !== null;
    assert.equal(plainKeys.includes(key), !takesBold, field);
  }
});
