import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { createCv } from "./create-cv.ts";
import { dataPaths } from "./data-paths.ts";
import { exampleCv } from "./example.ts";
import { cvSchema } from "./format.ts";
import { readCv } from "./read-cv.ts";

const paths = dataPaths("/data", "linux");

function readBack(disk: ReturnType<typeof memoryDisk>, path: string) {
  const result = readCv(String(disk.files.get(path)));
  assert.ok(result.ok);
  return result.value;
}

test("a new CV holds the example, and points to its schema", async () => {
  const disk = memoryDisk();
  const result = await createCv({ name: "web" }, { disk, paths });
  assert.deepEqual(result, { ok: true, value: "/data/cvs/web.json" });
  assert.deepEqual(readBack(disk, "/data/cvs/web.json"), exampleCv);
  assert.equal(disk.files.get("/data/schemas/cv-1.json"), cvSchema());
});

test("a copy keeps the content, and the name of its origin", async () => {
  const mine = { ...exampleCv, scale: 0.9, from: "older", $schema: "gone" };
  const disk = memoryDisk({ "/data/cvs/web.json": JSON.stringify(mine) });
  const order = { name: "fictional-workshop", from: "web" };
  assert.ok((await createCv(order, { disk, paths })).ok);
  assert.deepEqual(readBack(disk, "/data/cvs/fictional-workshop.json"), {
    ...mine,
    from: "web",
    $schema: "../schemas/cv-1.json",
  });
});

test("an existing CV is left untouched", async () => {
  const disk = memoryDisk({ "/data/cvs/web.json": "mine" });
  const result = await createCv({ name: "web" }, { disk, paths });
  assert.deepEqual(result, {
    ok: false,
    problem: { name: "cv-already-exists" },
  });
  assert.equal(disk.files.get("/data/cvs/web.json"), "mine");
});

test("a wrong name is refused before anything is read or written", async () => {
  const disk = memoryDisk();
  for (const order of [{ name: "../web" }, { name: "web", from: "a/b" }]) {
    assert.deepEqual(await createCv(order, { disk, paths }), {
      ok: false,
      problem: { name: "cv-name-invalid" },
    });
  }
  assert.equal(disk.files.size, 0);
});

test("a copy of a CV that is missing or wrong writes nothing", async () => {
  const disk = memoryDisk({ "/data/cvs/broken.json": "{" });
  const names = [];
  for (const from of ["absent", "broken"]) {
    const result = await createCv({ name: "web", from }, { disk, paths });
    names.push(result.ok ? null : result.problem.name);
  }
  assert.deepEqual(names, ["cv-not-found", "cv-unreadable"]);
  assert.equal(disk.files.size, 1);
});

test("an old schema is written again, and one that is right is left alone", async () => {
  const schema = "/data/schemas/cv-1.json";
  const old = memoryDisk({ [schema]: "{}" });
  await createCv({ name: "web" }, { disk: old, paths });
  assert.equal(old.files.get(schema), cvSchema());

  const right = memoryDisk({ [schema]: cvSchema() });
  const written: string[] = [];
  const disk = {
    ...right,
    replaceFile: (path: string) => {
      written.push(path);
      return Promise.resolve(true);
    },
  };
  await createCv({ name: "web" }, { disk, paths });
  assert.deepEqual(written, []);
});

test("on Windows, the paths are those of Windows", () => {
  assert.equal(
    dataPaths("D:\\data", "win32").cv("web"),
    "D:\\data\\cvs\\web.json",
  );
});
