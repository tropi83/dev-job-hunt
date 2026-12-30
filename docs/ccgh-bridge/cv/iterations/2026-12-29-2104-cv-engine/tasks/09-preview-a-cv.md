---
title: Preview a CV
order: 9
issue: 41
github:
  state: closed
  pr: 52
  merged_at: 2026-12-30T17:04:15Z
  synced_at: 2026-12-30T19:40:46.971Z
---

# Preview a CV

`cv preview <name>` makes the PDF of a CV in `previews/<name>.pdf`, always the same file, to look at it while writing. It joins what the
earlier tasks made: the CV, its theme, the page, Chrome and the checks. The new PDF is written beside the old one, read again from the
disk and checked, then it takes its place in one step. When anything fails, the old preview is intact and nothing else remains.

**Files**

- Create: `src/core/cv/make-cv.ts`, `src/core/cv/preview-cv.ts`, `src/testing/browser.ts`
- Modify: `src/core/cv/problems.ts`, `src/core/cv/data-paths.ts`, `src/core/disk.ts`, `src/adapters/disk.ts`,
  `src/testing/memory-disk.ts`, `src/testing/theme.ts`, `src/core/error-names.ts`, `src/messages/en.ts`, `src/cli/cv.ts`,
  `src/cli/run.ts`, `src/cli/main.ts`, `docs/CLI.md`, `README.md`
- Test: `src/core/cv/preview-cv.test.ts`, `src/adapters/disk.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `loadCv(name, store)`, `loadTheme(folder, disk)`, `writePage(cv, theme)`, `findUnsupported(texts, fonts)`,
  `checkLength(sheet, scale, area)`, `checkPdf(pdf, page, fonts)`, `OpenBrowser` and `openChrome()`, `ReadPdf` and `readPdf`,
  `Disk`, `visibleText(html)`.
- Produces:
  - `makeCv(name, studio): Promise<Result<MadeCv, MakingProblem>>`, where `MadeCv` holds `cv`, `theme`, `pdf`, `browserVersion` and
    `check(bytes)`
  - `Studio`, which is `CvStore` with `defaultTheme`, `openBrowser` and `readPdf`
  - `Disk.prepareFile(path, content): Promise<PreparedFile>`, with `read()`, `place()` and `discard()`
  - `inventedBrowser(changes)` and `readInventedPdf`, for the tests
  - the command `cv preview`, and eight names of errors

- [ ] **Write the failing test**

Create `src/testing/browser.ts`:

```ts
import type { OpenBrowser } from "../core/browser.ts";
import type { ReadPdf } from "../core/pdf.ts";
import { visibleText } from "./visible-text.ts";

/**
 * A browser in memory, whose PDF is the page itself. Its only text ends at `height` and has this
 * `size`, at the scale 1. `log` receives what is asked of it.
 */
export function inventedBrowser({
  height = 500,
  size = 10,
  log = [],
}: { height?: number; size?: number; log?: string[] } = {}): OpenBrowser {
  return () =>
    Promise.resolve({
      version: "1.2.3",
      open: (html) => {
        log.push("open");
        return Promise.resolve({
          measure: (scale) =>
            Promise.resolve([
              {
                ...{ left: 50, right: 100, top: 100, bottom: height * scale },
                ...{ size: size * scale, running: true },
              },
            ]),
          print: () => {
            log.push("print");
            return Promise.resolve(new TextEncoder().encode(html));
          },
        });
      },
      close: () => {
        log.push("close");
        return Promise.resolve();
      },
    });
}

/** Reads what `inventedBrowser` prints, and finds nothing wrong in it. */
export const readInventedPdf: ReadPdf = (bytes) => {
  const html = new TextDecoder().decode(bytes);
  const titles = html.match(/<h2 /gu) ?? [];
  return Promise.resolve({
    pages: [{ width: 595, height: 842 }],
    text: visibleText(html),
    boxes: [],
    fonts: [{ name: "Invented-Regular", isEmbedded: true, isType3: false }],
    roles: ["Document", "H1", ...titles.map(() => "H2")],
    hasFields: false,
  });
};
```

In `src/testing/theme.ts`, add at the end:

```ts
/** The files of the small theme in this folder, with a font that has the letters of English. */
export function themeIn(
  folder: string,
  changes: Parameters<typeof inventedTheme>[0] = {},
): Record<string, Uint8Array> {
  const characters = Array.from({ length: 95 }, (_, index) =>
    String.fromCharCode(32 + index),
  ).join("");
  const font = inventedFont({ characters });
  const files = inventedTheme({ "fonts/regular.ttf": font, ...changes });
  return Object.fromEntries(
    [...files].map(([path, bytes]) => [`${folder}/${path}`, bytes]),
  );
}
```

In `src/testing/memory-disk.ts`, replace:

```ts
    replaceFile: (path, content) => {
```

with:

```ts
    prepareFile: (path, content) => {
      const prepared = `${path}.prepared`;
      files.set(prepared, content);
      return Promise.resolve({
        read: () => {
          const now = files.get(prepared) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
        place: () => {
          if (locked.includes(path)) return Promise.resolve(false);
          files.set(path, content);
          files.delete(prepared);
          return Promise.resolve(true);
        },
        discard: () => {
          files.delete(prepared);
          return Promise.resolve();
        },
      });
    },
    replaceFile: (path, content) => {
```

Create `src/core/cv/preview-cv.test.ts`:

```ts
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
  const it = studio({}, { readPdf: (bytes) => {
    checked.push(bytes);
    assert.ok(it.disk.files.has(`${preview}.prepared`));
    return readInventedPdf(bytes);
  } });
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
  const it = studio({}, {
    openBrowser: async () => {
      const browser = await inventedBrowser({ log })();
      return browser && { ...browser, open: () => Promise.reject(new Error("lost")) };
    },
  });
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
```

In `src/adapters/disk.test.ts`, add at the end:

```ts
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
```

In `src/cli/run.test.ts`, replace:

```ts
import { memoryDisk } from "../testing/memory-disk.ts";
```

with:

```ts
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
import { themeIn } from "../testing/theme.ts";
```

In `src/cli/run.test.ts`, replace:

```ts
  return {
    disk,
    environment: {
```

with:

```ts
  return {
    disk,
    defaultTheme: "/tool/theme",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    environment: {
```

In `src/cli/run.test.ts`, replace:

```ts
/** A machine whose data folder is ready, with these CVs in it. */
function machineWith(cvs: Readonly<Record<string, string>>): Ports {
  const files = Object.entries(cvs).map(([name, content]) => [
    `/data/cvs/${name}.json`,
    content,
  ]);
  return machine(
    "/data",
    ["/data"],
    memoryDisk(Object.fromEntries(files) as Record<string, string>),
  );
}
```

with:

```ts
/** A machine whose data folder is ready, with these CVs in it. */
function machineWith(
  cvs: Readonly<Record<string, string>>,
  changes: Partial<Ports> = {},
  locked: readonly string[] = [],
): Ports {
  const files: Record<string, string | Uint8Array> = themeIn("/tool/theme");
  for (const [name, content] of Object.entries(cvs)) {
    files[`/data/cvs/${name}.json`] = content;
  }
  const disk = memoryDisk(files, { locked });
  return { ...machine("/data", ["/data"], disk), ...changes };
}

/** The example, changed, under the name "web". */
const web = (changes: object = {}) => ({
  web: JSON.stringify({ ...exampleCv, ...changes }),
});
```

In `src/cli/run.test.ts`, replace:

```ts
  "cv-version-newer": {
    args: ["cv", "new", "web", "--from", "newer"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ newer: '{ "version": 99 }' }),
  },
};
```

with:

```ts
  "cv-version-newer": {
    args: ["cv", "new", "web", "--from", "newer"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ newer: '{ "version": 99 }' }),
  },
  "cv-character-unsupported": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(
      web({ basics: { ...exampleCv.basics, label: "\u0416" } }),
    ),
  },
  "cv-too-long": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), { openBrowser: inventedBrowser({ height: 900 }) }),
  },
  "cv-text-too-small": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), { openBrowser: inventedBrowser({ size: 7 }) }),
  },
  "theme-not-found": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web({ theme: "absent" })),
  },
  "theme-invalid": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: {
      ...machineWith({}),
      disk: memoryDisk({
        "/data/cvs/web.json": web().web,
        ...themeIn("/tool/theme", { "style.css": '@import "other.css";' }),
      }),
    },
  },
  "browser-not-found": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), { openBrowser: () => Promise.resolve(null) }),
  },
  "pdf-check-failed": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), {
      readPdf: async (bytes) => ({
        ...(await readInventedPdf(bytes)),
        text: "changed",
      }),
    }),
  },
  "output-locked": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), {}, ["/data/previews/web.pdf"]),
  },
};
```

In `src/cli/run.test.ts`, replace:

```ts
test("the data folder is checked before a CV is written", async () => {
```

with:

```ts
test("cv preview shows the path of the PDF", async () => {
  const text = await run(["cv", "preview", "web"], machineWith(web()));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(text.stdout, /\/data\/previews\/web\.pdf\n$/);
});

test("each problem says what to do, and its JSON holds the details", async () => {
  const expected: [ErrorName, RegExp, object][] = [
    [
      "cv-too-long",
      /"scale": 0\.88.* 8\.8 pt/,
      { fit: { scale: 0.88, points: 8.8 } },
    ],
    ["cv-text-too-small", /7 pt.* 7\.2 pt/, { points: 7 }],
    [
      "theme-invalid",
      /style\.css: @import/,
      { file: "style.css", refused: "@import" },
    ],
    ["pdf-check-failed", /the text/, { check: "text" }],
    [
      "cv-character-unsupported",
      /^ {2}basics\.label$/m,
      { fields: ["basics.label"] },
    ],
  ];
  for (const [name, sentence, details] of expected) {
    const { args, ports } = scenarios[name as keyof typeof scenarios];
    assert.ok(ports);
    assert.match((await run(args, ports)).stderr, sentence);
    const json = await run([...args, "--json"], ports);
    assert.deepEqual(JSON.parse(json.stdout), {
      ...{ schema: 1, ok: false, errors: [name] },
      ...details,
    });
  }
});

test("a text that cannot be reduced enough has to be shortened", async () => {
  const openBrowser = inventedBrowser({ height: 2000 });
  const ports = machineWith(web(), { openBrowser });
  const { stderr } = await run(["cv", "preview", "web"], ports);
  assert.match(stderr, /7\.2 pt.*shorten/i);
});

test("the data folder is checked before a CV is written", async () => {
```

In `src/cli/run.test.ts`, replace:

```ts
    [["cv", "new", "web", "again"], "arguments-invalid"],
```

with:

```ts
    [["cv", "new", "web", "again"], "arguments-invalid"],
    [["cv", "preview", "web", "--from", "other"], "arguments-invalid"],
```

In `src/cli/main.test.ts`, add at the end:

```ts
test("cv preview makes a real PDF, and keeps it when the next one is refused", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-preview-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  const { status, stdout, stderr } = start(["cv", "preview", "web", "--json"], {
    env,
  });
  const path = join(dataDir, "previews", "web.pdf");
  assert.deepEqual([status, stderr], [0, ""]);
  assert.equal((JSON.parse(stdout) as { path: string }).path, path);
  const pdf = readFileSync(path);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

  const cv = join(dataDir, "cvs", "web.json");
  const content = readFileSync(cv, "utf8");
  writeFileSync(cv, content.replace('"Web developer"', '"\u4e16"'));
  assert.equal(start(["cv", "preview", "web"], { env }).status, 20);
  assert.deepEqual(readFileSync(path), pdf);
  assert.deepEqual(readdirSync(join(dataDir, "previews")), ["web.pdf"]);
});
```

In `src/cli/main.test.ts`, replace:

```ts
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
```

with:

```ts
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/preview-cv.test.ts src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
```

Expected: `preview-cv.test.ts` fails with `ERR_MODULE_NOT_FOUND`, `disk.prepareFile` is not a function, and `cv preview` is an unknown command.

- [ ] **Write the implementation**

In `src/core/disk.ts`, replace:

```ts
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

with:

```ts
  /** Writes beside the place of a file, which does not change yet. */
  readonly prepareFile: (
    path: string,
    content: string | Uint8Array,
  ) => Promise<PreparedFile>;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

In `src/core/disk.ts`, add at the end:

```ts
/** A file that waits beside its place. */
export interface PreparedFile {
  /** What the disk holds, to check it. */
  readonly read: () => Promise<Uint8Array>;
  /** In one step. False when another program holds the old file, which is then intact. */
  readonly place: () => Promise<boolean>;
  /** Removes it, unless it has its place. */
  readonly discard: () => Promise<void>;
}
```

In `src/adapters/disk.ts`, replace:

```ts
  replaceFile: async (path, content) => {
    const prepared = join(
      dirname(path),
      `.${basename(path)}-${randomUUID()}.tmp`,
    );
    try {
      await writeNew(prepared, content);
      return await orElse(
        heldCodes,
        rename(prepared, path).then(() => true),
        false,
      );
    } finally {
      await rm(prepared, { force: true });
    }
  },
};
```

with:

```ts
  prepareFile,
  replaceFile: async (path, content) => {
    const prepared = await prepareFile(path, content);
    try {
      return await prepared.place();
    } finally {
      await prepared.discard();
    }
  },
};

async function prepareFile(
  path: string,
  content: string | Uint8Array,
): Promise<PreparedFile> {
  const prepared = join(dirname(path), `.prepared-${randomUUID()}`);
  await writeNew(prepared, content);
  return {
    read: () => readFile(prepared),
    place: () =>
      orElse(
        heldCodes,
        rename(prepared, path).then(() => true),
        false,
      ),
    discard: () => rm(prepared, { force: true }),
  };
}
```

In `src/adapters/disk.ts`, replace:

```ts
import { basename, dirname, join, relative, sep } from "node:path";
import type { Disk } from "../core/disk.ts";
```

with:

```ts
import { dirname, join, relative, sep } from "node:path";
import type { Disk, PreparedFile } from "../core/disk.ts";
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly schema: string;
```

with:

```ts
  readonly schema: string;
  readonly theme: (name: string) => string;
  readonly preview: (name: string) => string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    schema: join(folder, "schemas", `cv-${String(currentVersion)}.json`),
```

with:

```ts
    schema: join(folder, "schemas", `cv-${String(currentVersion)}.json`),
    theme: (name) => join(folder, "themes", name),
    preview: (name) => join(folder, "previews", `${name}.pdf`),
```

In `src/core/cv/problems.ts`, add at the end:

```ts
/** What can stop a preview or an export. */
export type MakingProblem =
  | CvProblem
  | ThemeProblem
  | LengthProblem
  | {
      readonly name: "cv-character-unsupported";
      readonly fields: readonly string[];
    }
  | { readonly name: "browser-not-found" }
  | { readonly name: "pdf-check-failed"; readonly check: PdfCheck }
  | { readonly name: "output-locked" };
```

In `src/core/cv/problems.ts`, replace:

```ts
/** What can be wrong with a CV. A problem names fields, never what they hold. */
```

with:

```ts
import type { ThemeProblem } from "../theme/problems.ts";
import type { LengthProblem } from "./length.ts";
import type { PdfCheck } from "./pdf-check.ts";

/** What can be wrong with a CV. A problem names fields, never what they hold. */
```

Create `src/core/cv/make-cv.ts`:

```ts
import type { OpenBrowser } from "../browser.ts";
import type { ReadPdf } from "../pdf.ts";
import { fail, succeed, type Result } from "../result.ts";
import { loadTheme, type Theme } from "../theme/theme.ts";
import { findUnsupported } from "./characters.ts";
import type { Cv } from "./format.ts";
import { checkLength } from "./length.ts";
import { loadCv, type CvStore } from "./load-cv.ts";
import { writePage } from "./page.ts";
import { checkPdf, type PdfCheck } from "./pdf-check.ts";
import type { MakingProblem } from "./problems.ts";

/** All that it takes to make a PDF. */
export interface Studio extends CvStore {
  /** The folder of the theme that the tool brings. */
  readonly defaultTheme: string;
  readonly openBrowser: OpenBrowser;
  readonly readPdf: ReadPdf;
}

export interface MadeCv {
  readonly cv: Cv;
  readonly theme: Theme;
  readonly pdf: Uint8Array;
  readonly browserVersion: string;
  /** Compares these bytes, read again from the disk, with what the engine wrote. */
  readonly check: (bytes: Uint8Array) => Promise<PdfCheck | null>;
}

/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
export async function makeCv(
  name: string,
  studio: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const { disk, paths, defaultTheme, openBrowser, readPdf } = studio;
  const loaded = await loadCv(name, studio);
  if (!loaded.ok) return loaded;
  const cv = loaded.value;
  const folder = cv.theme === "default" ? defaultTheme : paths.theme(cv.theme);
  const read = await loadTheme(folder, disk);
  if (!read.ok) return read;
  const theme = read.value;

  const page = writePage(cv, theme);
  const fields = findUnsupported(page.texts, theme.fonts);
  if (fields.length > 0) {
    return fail({ name: "cv-character-unsupported", fields });
  }

  const browser = await openBrowser();
  if (browser === null) return fail({ name: "browser-not-found" });
  try {
    const sheet = await browser.open(page.html);
    const problem = await checkLength(sheet, cv.scale, theme.area);
    if (problem !== null) return fail(problem);
    return succeed({
      cv,
      theme,
      pdf: await sheet.print(cv.scale),
      browserVersion: browser.version,
      check: async (bytes) =>
        checkPdf(await readPdf(bytes), page, theme.fonts),
    });
  } finally {
    await browser.close();
  }
}
```

Create `src/core/cv/preview-cv.ts`:

```ts
import { fail, succeed, type Result } from "../result.ts";
import { makeCv, type Studio } from "./make-cv.ts";
import type { MakingProblem } from "./problems.ts";

/** Makes the preview of a CV, always in the same file, and gives its path. */
export async function previewCv(
  { name }: { readonly name: string },
  studio: Studio,
): Promise<Result<string, MakingProblem>> {
  const made = await makeCv(name, studio);
  if (!made.ok) return made;
  const path = studio.paths.preview(name);
  const prepared = await studio.disk.prepareFile(path, made.value.pdf);
  try {
    const check = await made.value.check(await prepared.read());
    if (check !== null) return fail({ name: "pdf-check-failed", check });
    return (await prepared.place())
      ? succeed(path)
      : fail({ name: "output-locked" });
  } finally {
    await prepared.discard();
  }
}
```

In `src/core/error-names.ts`, replace:

```ts
  "cv-version-newer",
```

with:

```ts
  "cv-version-newer",
  "cv-character-unsupported",
  "cv-too-long",
  "cv-text-too-small",
  "theme-not-found",
  "theme-invalid",
  "browser-not-found",
  "pdf-check-failed",
  "output-locked",
```

In `src/messages/en.ts`, replace:

```ts
    "The CV comes from a newer version of the tool. It is left untouched.",
```

with:

```ts
    "The CV comes from a newer version of the tool. It is left untouched.",
  "cv-character-unsupported":
    "The fonts of the theme lack a character that these fields hold:",
  "cv-too-long": "The text does not fit in the page.",
  "cv-text-too-small": "The scale of the CV makes the text too small.",
  "theme-not-found": "The theme of the CV does not exist.",
  "theme-invalid": "A file of the theme is missing or refused:",
  "browser-not-found":
    "Google Chrome is not installed: it makes the PDF, and no other browser is used instead.",
  "pdf-check-failed": "The PDF failed a check, and was not kept:",
  "output-locked":
    "Another program holds the file or the folder to write. Close it, then try again.",
```

In `src/messages/en.ts`, replace:

```ts
  doctor           says whether the tool is ready, and where your data lives
  cv new <name>    creates a CV to fill

Options:
  --from <name>    with cv new, copies this CV
  --json           writes the result as JSON
  --help           shows this help`;
```

with:

```ts
  doctor             says whether the tool is ready, and where your data lives
  cv new <name>      creates a CV to fill
  cv preview <name>  makes its PDF, always in the same file, to look at it

Options:
  --from <name>      with cv new, copies this CV
  --json             writes the result as JSON
  --help             shows this help`;
```

In `src/messages/en.ts`, replace:

```ts
  new: (path: string) => `CV created: ${path}`,
};

export function problemReport(problem: CvProblem): string {
  const fields = "fields" in problem ? problem.fields : [];
  return [
    errorMessages[problem.name],
    ...fields.map((field) => `  ${field}`),
  ].join("\n");
}
```

with:

```ts
  new: (path: string) => `CV created: ${path}`,
  preview: (path: string) => `Preview made: ${path}`,
};

const checkMessages = {
  page: "it is not one A4 page",
  area: "a text is outside the page",
  text: "the text is not the one of the CV, or not in its order",
  fonts: "a font is not one of the theme, or it is not embedded as it should be",
  tags: "the tags do not follow the titles, or hold a figure or a form field",
} satisfies Record<PdfCheck, string>;

export function problemReport(problem: MakingProblem): string {
  return [
    errorMessages[problem.name],
    ...detailsOf(problem).map((detail) => `  ${detail}`),
  ].join("\n");
}

function detailsOf(problem: MakingProblem): readonly string[] {
  const least = `${String(smallestPoints)} pt`;
  switch (problem.name) {
    case "cv-invalid":
    case "cv-character-unsupported":
      return problem.fields;
    case "cv-too-long": {
      if (problem.fit === null) {
        return [`Even at ${least}, the least, it does not. Shorten the text.`];
      }
      const { scale, points } = problem.fit;
      return [
        `Shorten it, or write "scale": ${String(scale)} in the CV: the text will be ${String(points)} pt.`,
      ];
    }
    case "cv-text-too-small":
      return [
        `It would be ${String(problem.points)} pt, and the least is ${least}.`,
      ];
    case "theme-invalid": {
      const { file, refused } = problem;
      return [refused === null ? file : `${file}: ${refused}`];
    }
    case "pdf-check-failed":
      return [checkMessages[problem.check]];
    default:
      return [];
  }
}
```

In `src/messages/en.ts`, replace:

```ts
import type { CvProblem } from "../core/cv/problems.ts";
```

with:

```ts
import { smallestPoints } from "../core/cv/length.ts";
import type { PdfCheck } from "../core/cv/pdf-check.ts";
import type { MakingProblem } from "../core/cv/problems.ts";
```

In `src/cli/cv.ts`, replace:

```ts
const actions = {
  new: (order: NewCv, store: CvStore): Promise<Result<string, CvProblem>> =>
    createCv(order, store),
};
```

with:

```ts
type Action = (
  order: NewCv,
  studio: Studio,
) => Promise<Result<string, MakingProblem>>;

const actions = {
  new: createCv,
  preview: previewCv,
} satisfies Record<string, Action>;
```

In `src/cli/cv.ts`, replace:

```ts
  const { environment, fileSystem, disk } = ports;
```

with:

```ts
  const { environment, fileSystem, ...tools } = ports;
```

In `src/cli/cv.ts`, replace:

```ts
  const result = await actions[action](order, { disk, paths });
```

with:

```ts
  const result = await actions[action](order, { ...tools, paths });
```

In `src/cli/cv.ts`, replace:

```ts
function problemOutcome(problem: CvProblem, json: boolean): Outcome {
```

with:

```ts
function problemOutcome(problem: MakingProblem, json: boolean): Outcome {
```

In `src/cli/cv.ts`, replace:

```ts
import type { CvStore } from "../core/cv/load-cv.ts";
import type { CvProblem } from "../core/cv/problems.ts";
```

with:

```ts
import type { Studio } from "../core/cv/make-cv.ts";
import { previewCv } from "../core/cv/preview-cv.ts";
import type { MakingProblem } from "../core/cv/problems.ts";
```

In `src/cli/run.ts`, replace:

```ts
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { Disk } from "../core/disk.ts";
```

with:

```ts
import type { Studio } from "../core/cv/make-cv.ts";
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
```

In `src/cli/run.ts`, replace:

```ts
export interface Ports {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
  readonly disk: Disk;
}
```

with:

```ts
export interface Ports extends Omit<Studio, "paths"> {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
}
```

In `src/cli/run.ts`, replace:

```ts
  if (name === undefined || others.length > 0) {
```

with:

```ts
  const isTooMuch =
    others.length > 0 || (from !== undefined && action !== "new");
  if (name === undefined || isTooMuch) {
```

In `src/cli/main.ts`, replace:

```ts
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import type { Outcome } from "./outcome.ts";
```

with:

```ts
import { fileURLToPath } from "node:url";
import { openChrome } from "../adapters/chrome.ts";
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import { readPdf } from "../adapters/pdf.ts";
import type { Outcome } from "./outcome.ts";
```

In `src/cli/main.ts`, replace:

```ts
    const environment = readEnvironment();
    return await run(args, { environment, fileSystem, disk });
```

with:

```ts
    return await run(args, {
      environment: readEnvironment(),
      fileSystem,
      disk,
      defaultTheme: fileURLToPath(
        new URL("../../themes/default", import.meta.url),
      ),
      openBrowser: () => openChrome(),
      readPdf,
    });
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts cv new <name> [--from <name>] [--json]
```

with:

```md
node src/cli/main.ts cv new <name> [--from <name>] [--json]
node src/cli/main.ts cv preview <name> [--json]
```

In `docs/CLI.md`, replace:

```md
The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
```

with:

```md
`cv preview` makes the PDF of a CV with the Google Chrome of the machine, always in the same file, to look at it while you write.
It reads this PDF again before it replaces the old one: a PDF that fails a check is not kept. **Look at it all the same**: a text
that is white on white passes the checks.

The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
```

In `docs/CLI.md`, replace:

```md
`cv new` adds `path`, the one of the new CV: do not publish it either. `cv-invalid` adds `fields`, the path of each wrong field,
such as `basics.contacts[0].text`, never what it holds.
```

with:

```md
The `cv` commands add `path`, the one of what they wrote: do not publish it either. Some errors add what explains them, never a
text of the CV:

- `cv-invalid` and `cv-character-unsupported`: `fields`, the path of each field, such as `basics.contacts[0].text`.
- `cv-too-long`: `fit`, with the largest `scale` that fits and the size of the text in `points`, or `null` when the text has to be
  shortened.
- `cv-text-too-small`: `points`, the size that the text would have. The least is 7.2.
- `theme-invalid`: `file`, and `refused`, what was refused in it, or `null` when it is missing or cannot be read.
- `pdf-check-failed`: `check`, which is `page`, `area`, `text`, `fonts` or `tags`.
```

In `docs/CLI.md`, add after the row of `cv-version-newer`:

```md
| `cv-character-unsupported` | `20` | the fonts of the theme lack a character of the CV |
| `cv-too-long` | `20` | the text leaves the area that the theme gives it |
| `cv-text-too-small` | `20` | the scale of the CV makes its running text smaller than 7.2 pt |
| `theme-not-found` | `20` | no theme has this name |
| `theme-invalid` | `20` | a file of the theme is missing or refused |
| `browser-not-found` | `20` | Google Chrome is not installed |
| `pdf-check-failed` | `20` | the PDF fails a check: it is not kept |
| `output-locked` | `20` | another program holds what has to be replaced |
```

In `docs/CLI.md`, add after the row of `schemas/cv-1.json`:

```md
| themes/ | your themes, one folder each. `default` is always the one of the tool |
| previews/ | the last preview of each CV |
```

In `README.md`, replace:

```md
**State**: the CV engine is being written. `doctor` says whether the tool is ready, and `cv new` creates a CV. Next, in this
order: the PDF of a CV, the skills, the France Travail API, the dashboard.
```

with:

```md
**State**: the CV engine is being written. `doctor` says whether the tool is ready, `cv new` creates a CV, and `cv preview` makes
its PDF. Next, in this order: the history of the PDFs sent, the skills, the France Travail API, the dashboard.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/preview-cv.test.ts src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md README.md
```

```
git commit -m "Preview a CV"
```
