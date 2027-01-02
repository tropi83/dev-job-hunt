import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../../testing/browser.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { themeIn } from "../../testing/theme.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { exampleCv } from "../cv/example.ts";
import { readCv } from "../cv/read-cv.ts";
import { adaptCv } from "./adapt-cv.ts";
import { exportApplication, previewApplication } from "./make-application.ts";

const order = { name: "fictional-workshop" };
const source = "/data/applications/fictional-workshop";
const folder =
  "/data/exports/2027-01-04_090503_fictional-workshop_full-stack-developer";
const pdf = "CV_Camille_EXEMPLE_Full_stack_developer.pdf";

function exporter(files: Record<string, string> = {}) {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    "/data/cvs/web.json": JSON.stringify(exampleCv),
    [`${source}/application.json`]: JSON.stringify(exampleApplication),
    ...files,
  });
  return {
    disk,
    paths: dataPaths("/data", "linux"),
    defaultTheme: "/tool/theme",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    now: () => new Date(2027, 0, 4, 9, 5, 3),
    describeTool: () =>
      Promise.resolve({
        version: "1.0.0",
        commit: null,
        hasUncommittedChanges: null,
      }),
  };
}

const exportsOf = ({ disk }: ReturnType<typeof exporter>) =>
  [...disk.files.keys()].filter((path) => path.startsWith("/data/exports/"));

test("the preview shows the adapted CV, and leaves the one of the original", async () => {
  const it = exporter({ "/data/previews/web.pdf": "mine" });
  const path = "/data/previews/application_fictional-workshop.pdf";
  assert.deepEqual(await previewApplication(order, it), {
    ok: true,
    value: path,
  });
  const bytes = it.disk.files.get(path);
  assert.ok(bytes instanceof Uint8Array);
  const page = new TextDecoder().decode(bytes);
  assert.match(page, /At ease with accessible forms\./u);
  assert.doesNotMatch(page, /PostgreSQL/u);
  assert.equal(it.disk.files.get("/data/previews/web.pdf"), "mine");
});

test("an export keeps the letter, the adapted content, and both names", async () => {
  const it = exporter({ [`${source}/letter.txt`]: "Hello,\n" });
  assert.deepEqual(await exportApplication(order, it), {
    ok: true,
    value: `${folder}/${pdf}`,
  });
  assert.deepEqual(exportsOf(it).toSorted(), [
    `${folder}/${pdf}`,
    `${folder}/cv-exemple-camille.json`,
    `${folder}/export.json`,
    `${folder}/letter.txt`,
  ]);
  assert.equal(it.disk.files.get(`${folder}/letter.txt`), "Hello,\n");

  const adapted = adaptCv(exampleCv, exampleApplication.changes);
  assert.ok(adapted.ok);
  const copy = it.disk.files.get(`${folder}/cv-exemple-camille.json`);
  assert.deepEqual(readCv(String(copy)), {
    ok: true,
    value: {
      ...adapted.value,
      $schema: "../../schemas/cv-1.json",
      from: "web",
    },
  });

  const { cv, application } = JSON.parse(
    String(it.disk.files.get(`${folder}/export.json`)),
  ) as Record<string, unknown>;
  assert.deepEqual({ cv, application }, { cv: "web", application: order.name });
});

test("an export without a letter, or with one that has no word, is made too", async () => {
  for (const files of [{}, { [`${source}/letter.txt`]: " \n" }]) {
    const it = exporter(files);
    assert.ok((await exportApplication(order, it)).ok);
    assert.equal(it.disk.files.has(`${folder}/letter.txt`), false);
  }
});

test("a skill that the CV does not hold stops the export before the browser opens", async () => {
  const skills = [{ name: "Tools", keywords: ["Invented Tool"] }];
  const it = exporter({
    [`${source}/application.json`]: JSON.stringify({
      ...exampleApplication,
      changes: { skills },
    }),
  });
  const openBrowser = () => Promise.reject(new Error("not needed"));
  assert.deepEqual(await exportApplication(order, { ...it, openBrowser }), {
    ok: false,
    problem: {
      name: "cv-skill-unknown",
      fields: ["changes.skills[0].keywords[0]"],
    },
  });
  assert.deepEqual(exportsOf(it), []);
});

test("an application whose CV is gone is refused", async () => {
  const it = exporter();
  it.disk.files.delete("/data/cvs/web.json");
  assert.deepEqual(await previewApplication(order, it), {
    ok: false,
    problem: { name: "cv-not-found" },
  });
});

test("a note is in nothing that is made to be sent or looked at", async () => {
  const it = exporter({
    [`${source}/application.json`]: JSON.stringify({
      ...exampleApplication,
      note: "Ask for Dominique",
    }),
    [`${source}/letter.txt`]: "Hello,\n",
  });
  assert.ok((await exportApplication(order, it)).ok);
  assert.ok((await previewApplication(order, it)).ok);
  const made = [...it.disk.files].filter(([path]) =>
    /\/(?:exports|previews)\//u.test(path),
  );
  assert.equal(made.length, 5);
  for (const [path, content] of made) {
    const text =
      typeof content === "string" ? content : new TextDecoder().decode(content);
    assert.doesNotMatch(text, /Dominique/u, path);
  }
});
