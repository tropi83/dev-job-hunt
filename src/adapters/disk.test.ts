import assert from "node:assert/strict";
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { disk } from "./disk.ts";

function folder(t: TestContext): string {
  const path = mkdtempSync(join(tmpdir(), "disk-"));
  t.after(() => {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
  });
  return path;
}

test("a file is created with its folders, and never over another one", async (t) => {
  const path = join(folder(t), "cvs", "web.json");
  assert.equal(await disk.createFile(path, "first"), true);
  assert.equal(await disk.createFile(path, "second"), false);
  assert.equal(readFileSync(path, "utf8"), "first");
});

test("a file is read as text, and one that is missing is null", async (t) => {
  const path = folder(t);
  writeFileSync(join(path, "a.json"), "caf\u00e9");
  assert.equal(await disk.readText(join(path, "a.json")), "caf\u00e9");
  assert.equal(await disk.readText(join(path, "b.json")), null);
  assert.equal(await disk.readText(join(path, "a.json", "c.json")), null);
});

test("a file is read as bytes, and one that is missing is null", async (t) => {
  const path = folder(t);
  writeFileSync(join(path, "a.txt"), new Uint8Array([0xe9, 0]));
  const bytes = (await disk.readBytes(join(path, "a.txt"))) ?? [];
  assert.deepEqual([...bytes], [0xe9, 0]);
  assert.equal(await disk.readBytes(join(path, "b.txt")), null);
  assert.equal(await disk.readBytes(join(path, "a.txt", "c.txt")), null);
});

test("a file is replaced in one step, and leaves nothing beside it", async (t) => {
  const path = join(folder(t), "previews");
  const file = join(path, "web.pdf");
  assert.equal(await disk.replaceFile(file, "old"), true);
  assert.equal(await disk.replaceFile(file, new Uint8Array([1, 2])), true);
  assert.deepEqual([...readFileSync(file)], [1, 2]);
  assert.deepEqual(readdirSync(path), ["web.pdf"]);
});

test(
  "the files and their folders are for their owner only",
  { skip: process.platform === "win32" && "Windows has no such rights" },
  async (t) => {
    const path = join(folder(t), "data", "cvs");
    const rights = (it: string) => (statSync(it).mode & 0o777).toString(8);
    await disk.createFile(join(path, "a.json"), "");
    await disk.replaceFile(join(path, "b.json"), "");
    assert.equal(rights(join(path, "..")), "700");
    assert.equal(rights(path), "700");
    assert.equal(rights(join(path, "a.json")), "600");
    assert.equal(rights(join(path, "b.json")), "600");
  },
);

test(
  "a file that is open elsewhere is left intact",
  { skip: process.platform !== "win32" && "only Windows locks an open file" },
  async (t) => {
    const path = folder(t);
    const file = join(path, "web.pdf");
    writeFileSync(file, "old");
    const held = openSync(file, "r");
    const replaced = await disk.replaceFile(file, "new");
    closeSync(held);
    assert.equal(replaced, false);
    assert.equal(readFileSync(file, "utf8"), "old");
    assert.deepEqual(readdirSync(path), ["web.pdf"]);
  },
);

test("a folder is read whole, with paths written the same way on every system", async (t) => {
  const path = folder(t);
  await disk.createFile(join(path, "theme.json"), "{}");
  await disk.createFile(join(path, "fonts", "a.ttf"), "font");
  const files = await disk.readFolder(path);
  assert.deepEqual([...(files?.keys() ?? [])], ["fonts/a.ttf", "theme.json"]);
  assert.equal(Buffer.from(files?.get("fonts/a.ttf") ?? []).toString(), "font");
  assert.equal(await disk.readFolder(join(path, "absent")), null);
  assert.equal(await disk.readFolder(join(path, "theme.json")), null);
});

test("a prepared file is beside its place, then in it, and leaves nothing", async (t) => {
  const path = folder(t);
  const file = join(path, "web.pdf");
  writeFileSync(file, "old");
  const prepared = await disk.prepareFile(file, "new");
  assert.equal(Buffer.from(await prepared.read()).toString(), "new");
  assert.equal(readFileSync(file, "utf8"), "old");
  assert.match(readdirSync(path).join(" "), /^\.prepared-[\w-]+ web\.pdf$/u);
  assert.equal(await prepared.place(), true);
  await prepared.discard();
  assert.equal(readFileSync(file, "utf8"), "new");
  assert.deepEqual(readdirSync(path), ["web.pdf"]);
});

test("a prepared file that is discarded leaves the old one", async (t) => {
  const path = folder(t);
  const file = join(path, "web.pdf");
  writeFileSync(file, "old");
  await (await disk.prepareFile(file, "new")).discard();
  assert.equal(readFileSync(file, "utf8"), "old");
  assert.deepEqual(readdirSync(path), ["web.pdf"]);
});

const contents = new Map<string, string | Uint8Array>([
  ["a.txt", "first"],
  ["b.txt", new Uint8Array([1])],
]);

test("a prepared folder takes its name in one step", async (t) => {
  const parent = join(folder(t), "exports");
  const prepared = await disk.prepareFolder(parent, contents);
  assert.match(readdirSync(parent).join(" "), /^\.prepared-[\w-]+$/u);
  assert.deepEqual([...(await prepared.read("b.txt"))], [1]);
  assert.equal(await prepared.place(join(parent, "one")), "placed");
  await prepared.discard();
  assert.deepEqual(readdirSync(parent), ["one"]);
  assert.deepEqual(readdirSync(join(parent, "one")), ["a.txt", "b.txt"]);
});

test("a folder never replaces another one, even an empty one", async (t) => {
  const parent = folder(t);
  await disk.createFile(join(parent, "one", "mine.txt"), "mine");
  mkdirSync(join(parent, "empty"));
  const prepared = await disk.prepareFolder(parent, contents);
  assert.equal(await prepared.place(join(parent, "one")), "taken");
  assert.equal(await prepared.place(join(parent, "empty")), "taken");
  assert.equal(await prepared.place(join(parent, "two")), "placed");
  assert.deepEqual(readdirSync(join(parent, "one")), ["mine.txt"]);
  assert.deepEqual(readdirSync(join(parent, "empty")), []);
});

test("a prepared folder that is discarded leaves nothing", async (t) => {
  const parent = folder(t);
  await (await disk.prepareFolder(parent, contents)).discard();
  assert.deepEqual(readdirSync(parent), []);
});

test(
  "a prepared folder with an open file cannot take its place",
  { skip: process.platform !== "win32" && "only Windows locks an open file" },
  async (t) => {
    const parent = folder(t);
    const prepared = await disk.prepareFolder(parent, contents);
    const [name = ""] = readdirSync(parent);
    const held = openSync(join(parent, name, "a.txt"), "r");
    const placed = await prepared.place(join(parent, "one"));
    closeSync(held);
    await prepared.discard();
    assert.equal(placed, "locked");
    assert.deepEqual(readdirSync(parent), []);
  },
);

test("the names of a folder are read, hidden ones included", async (t) => {
  const path = folder(t);
  await disk.createFile(join(path, ".prepared-1", "a.txt"), "");
  await disk.createFile(join(path, "web.pdf"), "");
  assert.deepEqual(await disk.readNames(path), [".prepared-1", "web.pdf"]);
  assert.deepEqual(await disk.readNames(join(path, "absent")), []);
});
