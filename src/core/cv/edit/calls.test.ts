import assert from "node:assert/strict";
import { test } from "node:test";
import { editorWords } from "../../../messages/en.ts";
import { inventedBrowser } from "../../../testing/browser.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
import { succeed } from "../../result.ts";
import { readTheme } from "../../theme/theme.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import type { Cv } from "../format.ts";
import { writePage } from "../page.ts";
import { editorCalls } from "./calls.ts";
import { changeCv } from "./change-cv.ts";
import { openMeasurer } from "./measurer.ts";
import { openSession } from "./session.ts";
import { plainKeys, type Opening, type Report, type View } from "./view.ts";

const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
assert.ok(loaded.ok);
const theme = loaded.value;
const path = "/data/cvs/web.json";

async function opened(openBrowser = inventedBrowser()) {
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  const exported: Cv[] = [];
  const disk = memoryDisk({ [path]: JSON.stringify(exampleCv) });
  const paths = dataPaths("/data", "linux");
  const session = await openSession("web", { disk, paths });
  assert.ok(session.ok);
  const calls = editorCalls({
    ...{ session: session.value, theme, words: editorWords },
    describe: ({ name }) => `About ${name}`,
    measurer,
    exportCv: (cv) => {
      exported.push(cv);
      return Promise.resolve(succeed("/data/exports/CV.pdf"));
    },
    describePage: (problem) => `Page: ${problem?.name ?? "right"}`,
    describeExport: (file) => `Exported: ${file}`,
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) as View;
  const report = async (name: string) =>
    ((await calls[name]?.({})) as { report: Report | null }).report;
  return { disk, ask, report, exported };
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

test("the page is measured, and put at the size that fits", async () => {
  const { ask, report } = await opened(inventedBrowser({ height: 900 }));
  assert.deepEqual(await report("measure"), {
    ...{ isRight: false, message: "Page: cv-too-long", fields: [] },
  });
  const fitted = await ask("fit");
  assert.ok(fitted.cv.scale < 1);
  assert.deepEqual(await report("measure"), {
    ...{ isRight: true, message: "Page: right", fields: [] },
  });
  assert.equal((await ask("undo")).cv.scale, 1);
});

test("a text that no size makes fit is left as it is", async () => {
  const { ask } = await opened(inventedBrowser({ height: 5000 }));
  const view = await ask("fit");
  assert.deepEqual([view.cv, view.revision], [exampleCv, 0]);
});

test("only what the file holds is exported", async () => {
  const { ask, report, exported } = await opened();
  await ask("change", label("Tester", 0));
  assert.deepEqual(await report("export"), {
    ...{ isRight: true, message: "Exported: /data/exports/CV.pdf", fields: [] },
  });
  assert.deepEqual(
    exported.map((it) => it.basics.label),
    ["Tester"],
  );
  await ask("change", label("", 1));
  assert.equal(await report("measure"), null);
  assert.deepEqual(await report("export"), {
    ...{ isRight: false, message: "About cv-invalid" },
    fields: ["basics.label"],
  });
  assert.equal(exported.length, 1);
});
