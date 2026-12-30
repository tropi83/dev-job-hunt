import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedBrowser, readInventedPdf } from "../../testing/browser.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { themeIn } from "../../testing/theme.ts";
import { dataPaths } from "./data-paths.ts";
import { exampleCv } from "./example.ts";
import type { Cv } from "./format.ts";
import type { Studio } from "./make-cv.ts";
import { previewCv } from "./preview-cv.ts";

const preview = "/data/previews/web.pdf";

/** The machine of a person who has one CV, and an old preview of it. */
function studio(
  cv: Partial<Cv> = {},
  changes: Partial<Studio> = {},
  files: Record<string, string | Uint8Array> = {},
  locked: readonly string[] = [],
) {
  const disk = memoryDisk(
    {
      ...themeIn("/tool/theme"),
      "/data/cvs/web.json": JSON.stringify({ ...exampleCv, ...cv }),
      [preview]: "old",
      ...files,
    },
    { locked },
  );
  return {
    paths: dataPaths("/data", "linux"),
    defaultTheme: "/tool/theme",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    ...changes,
    disk,
  };
}

async function refusal(it: ReturnType<typeof studio>) {
  const before = [...it.disk.files.keys()];
  const result = await previewCv({ name: "web" }, it);
  assert.equal(it.disk.files.get(preview), "old");
  assert.deepEqual([...it.disk.files.keys()], before);
  return result.ok ? null : result.problem;
}

test("a preview replaces the old one, and its path is given", async () => {
  const it = studio();
  const result = await previewCv({ name: "web" }, it);
  assert.deepEqual(result, { ok: true, value: preview });
  const pdf = it.disk.files.get(preview);
  assert.ok(pdf instanceof Uint8Array);
  assert.match(new TextDecoder().decode(pdf), /^<!doctype html>/u);
  assert.equal(it.disk.files.has(`${preview}.prepared`), false);
});

test("the PDF that is checked is the one of the disk", async () => {
  const checked: Uint8Array[] = [];
  const it = studio(
    {},
    {
      readPdf: (bytes) => {
        checked.push(bytes);
        assert.ok(it.disk.files.has(`${preview}.prepared`));
        return readInventedPdf(bytes);
      },
    },
  );
  assert.ok((await previewCv({ name: "web" }, it)).ok);
  assert.deepEqual(checked, [it.disk.files.get(preview)]);
});

test("a PDF that fails a check leaves the old preview intact", async () => {
  const readPdf: Studio["readPdf"] = async (bytes) => ({
    ...(await readInventedPdf(bytes)),
    hasFields: true,
  });
  assert.deepEqual(await refusal(studio({}, { readPdf })), {
    name: "pdf-check-failed",
    check: "tags",
  });
});

test("an old preview that another program holds is left intact", async () => {
  assert.deepEqual(await refusal(studio({}, {}, {}, [preview])), {
    name: "output-locked",
  });
});

test("a text that is too long is not printed", async () => {
  const log: string[] = [];
  const openBrowser = inventedBrowser({ height: 1000, log });
  assert.deepEqual(await refusal(studio({}, { openBrowser })), {
    name: "cv-too-long",
    fit: { scale: 0.8, points: 8 },
  });
  assert.deepEqual(log, ["open", "close"]);
});

test("the scale of the CV is the one of the page", async () => {
  const openBrowser = inventedBrowser({ height: 1000 });
  const it = studio({ scale: 0.8 }, { openBrowser });
  assert.ok((await previewCv({ name: "web" }, it)).ok);
});

test("the browser is closed, even when it fails", async () => {
  const log: string[] = [];
  const it = studio(
    {},
    {
      openBrowser: async () => {
        const browser = await inventedBrowser({ log })();
        return (
          browser && {
            ...browser,
            open: () => Promise.reject(new Error("lost")),
          }
        );
      },
    },
  );
  await assert.rejects(previewCv({ name: "web" }, it), /lost/);
  assert.deepEqual(log, ["close"]);
});

test("without Chrome, nothing is made", async () => {
  const openBrowser = () => Promise.resolve(null);
  assert.deepEqual(await refusal(studio({}, { openBrowser })), {
    name: "browser-not-found",
  });
});

test("what is wrong in the CV or its theme is found before Chrome opens", async () => {
  const openBrowser = () => Promise.reject(new Error("not needed"));
  const basics = { ...exampleCv.basics, label: "\u0416" };
  assert.deepEqual(await refusal(studio({ basics }, { openBrowser })), {
    name: "cv-character-unsupported",
    fields: ["basics.label"],
  });
  assert.deepEqual(await refusal(studio({ theme: "mine" }, { openBrowser })), {
    name: "theme-not-found",
  });
  const files = { "/data/cvs/web.json": "{" };
  assert.deepEqual(await refusal(studio({}, { openBrowser }, files)), {
    name: "cv-unreadable",
  });
});

test("a theme comes from the data folder, except the default one", async () => {
  const mine = studio(
    { theme: "mine" },
    {},
    themeIn("/data/themes/mine", { "style.css": ".cv { color: green }" }),
  );
  assert.ok((await previewCv({ name: "web" }, mine)).ok);
  const pdf = mine.disk.files.get(preview);
  assert.ok(pdf instanceof Uint8Array);
  assert.match(new TextDecoder().decode(pdf), /color: green/u);

  const files = { "/data/themes/default/theme.json": "{" };
  assert.ok((await previewCv({ name: "web" }, studio({}, {}, files))).ok);
});
