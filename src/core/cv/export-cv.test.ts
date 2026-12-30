import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedBrowser, readInventedPdf } from "../../testing/browser.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { themeIn } from "../../testing/theme.ts";
import { dataPaths } from "./data-paths.ts";
import { exampleCv } from "./example.ts";
import { exportCv, type Exporter } from "./export-cv.ts";
import { readCv } from "./read-cv.ts";

const folder = "/data/exports/2026-12-30_143207_web_web-developer";
const pdf = "CV_Camille_EXEMPLE_Web_developer.pdf";

function exporter(
  changes: Partial<Exporter> = {},
  files: Record<string, string> = {},
  locked: readonly string[] = [],
) {
  const disk = memoryDisk(
    {
      ...themeIn("/tool/theme"),
      "/data/cvs/web.json": JSON.stringify(exampleCv),
      ...files,
    },
    { locked },
  );
  return {
    paths: dataPaths("/data", "linux"),
    defaultTheme: "/tool/theme",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    now: () => new Date(2026, 11, 30, 14, 32, 7),
    describeTool: () =>
      Promise.resolve({
        version: "1.0.0",
        commit: "abc",
        hasUncommittedChanges: true,
      }),
    ...changes,
    disk,
  };
}

const exportsOf = ({ disk }: ReturnType<typeof exporter>) =>
  [...disk.files.keys()].filter((path) => path.startsWith("/data/exports/"));

test("an export keeps the PDF, its content, and how it was made", async () => {
  const it = exporter();
  const result = await exportCv({ name: "web" }, it);
  assert.deepEqual(result, { ok: true, value: `${folder}/${pdf}` });
  assert.deepEqual(exportsOf(it), [
    `${folder}/${pdf}`,
    `${folder}/cv-exemple-camille.json`,
    `${folder}/export.json`,
  ]);

  const kept = `${folder}/cv-exemple-camille.json`;
  const copy = readCv(String(it.disk.files.get(kept)));
  assert.deepEqual(copy, {
    ok: true,
    value: { ...exampleCv, $schema: "../../schemas/cv-1.json" },
  });

  const { theme, ...details } = JSON.parse(
    String(it.disk.files.get(`${folder}/export.json`)),
  ) as Record<string, unknown> & { theme: { name: string; sha256: string } };
  assert.equal(theme.name, "default");
  assert.match(theme.sha256, /^[\da-f]{64}$/u);
  assert.deepEqual(details, {
    version: 1,
    date: new Date(2026, 11, 30, 14, 32, 7).toISOString(),
    cv: "web",
    chrome: "1.2.3",
    tool: { version: "1.0.0", commit: "abc", hasUncommittedChanges: true },
  });
});

test("a falsified preview changes nothing in an export", async () => {
  const it = exporter({}, { "/data/previews/web.pdf": "falsified" });
  assert.ok((await exportCv({ name: "web" }, it)).ok);
  const bytes = it.disk.files.get(`${folder}/${pdf}`);
  assert.ok(bytes instanceof Uint8Array);
  assert.match(new TextDecoder().decode(bytes), /^<!doctype html>/u);
  assert.equal(it.disk.files.get("/data/previews/web.pdf"), "falsified");
});

test("exports in the same second each have their folder", async () => {
  const it = exporter();
  for (const end of ["", "-2", "-3"]) {
    assert.deepEqual(await exportCv({ name: "web" }, it), {
      ok: true,
      value: `${folder}${end}/${pdf}`,
    });
  }
  assert.equal(exportsOf(it).length, 9);
});

test("an export that fails a check does not exist", async () => {
  const readPdf: Exporter["readPdf"] = async (bytes) => ({
    ...(await readInventedPdf(bytes)),
    text: "changed",
  });
  const it = exporter({ readPdf });
  assert.deepEqual(await exportCv({ name: "web" }, it), {
    ok: false,
    problem: { name: "pdf-check-failed", check: "text" },
  });
  assert.deepEqual(exportsOf(it), []);
});

test("an export that cannot take its place does not exist", async () => {
  const it = exporter({}, {}, [folder]);
  assert.deepEqual(await exportCv({ name: "web" }, it), {
    ok: false,
    problem: { name: "output-locked" },
  });
  assert.deepEqual(exportsOf(it), []);
});

test("a CV that cannot be made writes nothing", async () => {
  const it = exporter({ openBrowser: () => Promise.resolve(null) });
  assert.equal((await exportCv({ name: "web" }, it)).ok, false);
  assert.deepEqual(exportsOf(it), []);
});
