import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "./data-paths.ts";
import { findLeftovers } from "./leftovers.ts";

const paths = dataPaths("/data", "linux");

test("what a cut export or preview left is found, and nothing else", async () => {
  const disk = memoryDisk({
    "/data/exports/.prepared-1/a.pdf": "",
    "/data/exports/.prepared-1/export.json": "",
    "/data/exports/2026-12-30_143207_web/a.pdf": "",
    "/data/previews/.prepared-2": "",
    "/data/previews/web.pdf": "",
  });
  assert.deepEqual(await findLeftovers({ disk, paths }), [
    "/data/exports/.prepared-1",
    "/data/previews/.prepared-2",
  ]);
});

test("a data folder that does not exist yet has none", async () => {
  assert.deepEqual(await findLeftovers({ disk: memoryDisk(), paths }), []);
});
