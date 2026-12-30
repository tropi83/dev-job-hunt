---
title: Keep every export
order: 10
issue: 42
github:
  state: closed
  pr: 53
  merged_at: 2026-12-30T17:07:52Z
  synced_at: 2026-12-30T19:40:46.972Z
---

# Keep every export

`cv export <name>` makes the PDF to send, in a new folder of `exports/`, with a copy of the content and a small file that says how it was
made. It always makes the PDF again from the content, never from a preview. The folder is prepared beside the others, checked, then takes
its name in one step: an export that fails does not exist, and none is ever overwritten.

**Files**

- Create: `src/core/cv/history.ts`, `src/core/cv/export-cv.ts`, `src/adapters/tool.ts`
- Modify: `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts`, `src/core/cv/data-paths.ts`, `src/messages/en.ts`,
  `src/cli/cv.ts`, `src/cli/run.ts`, `src/cli/main.ts`, `docs/CLI.md`, `README.md`
- Test: `src/core/cv/history.test.ts`, `src/core/cv/export-cv.test.ts`, `src/adapters/tool.test.ts`, `src/adapters/disk.test.ts`,
  `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `makeCv(name, studio)`, `Studio`, `MadeCv`; `Disk` and its adapter; `ThemeFiles`; `themeIn(folder)`, `inventedBrowser()`,
  `readInventedPdf`, `memoryDisk()`.
- Produces:
  - `folderName(date, name, label)`, `pdfName(basics)`, `jsonName(basics)` and `fingerprint(files)`
  - `Disk.prepareFolder(parent, files): Promise<PreparedFolder>`, with `read(file)`, `place(path)`, which gives `placed`, `taken` or `locked`,
    and `discard()`
  - `Exporter`, which is `Studio` with `now()` and `describeTool()`; `ToolDescription { version, commit, hasUncommittedChanges }`
  - the command `cv export`

- [ ] **Write the failing test**

Create `src/core/cv/history.test.ts`:

```ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";

const basics = {
  firstName: "Camille",
  lastName: "EXEMPLE",
  label: "Web developer",
};
const date = new Date(2026, 0, 5, 9, 3, 7);

test("the folder of an export is sorted by its date and its time", () => {
  assert.equal(
    folderName(date, "fictional-workshop", "Web developer"),
    "2026-01-05_090307_fictional-workshop_web-developer",
  );
});

test("the files bear the name of the person", () => {
  assert.equal(pdfName(basics), "CV_Camille_EXEMPLE_Web_developer.pdf");
  assert.equal(jsonName(basics), "cv-exemple-camille.json");
});

test("only letters without accents and digits remain in the names", () => {
  const label = "D\u00e9veloppeuse \u0153uvres / C++ (.NET) ..\\";
  assert.equal(
    folderName(date, "web", label),
    "2026-01-05_090307_web_developpeuse-oeuvres-c-net",
  );
  assert.equal(
    pdfName({ ...basics, firstName: "Ana\u00ebl-Zo\u00e9", label }),
    "CV_Anael_Zoe_EXEMPLE_Developpeuse_oeuvres_C_NET.pdf",
  );
});

test("a name without any such letter is left out", () => {
  const none = { firstName: "\u4e16", lastName: "\u754c", label: "\u4e16" };
  assert.equal(folderName(date, "web", none.label), "2026-01-05_090307_web");
  assert.equal(pdfName(none), "CV.pdf");
  assert.equal(jsonName(none), "cv.json");
});

test("a long name is cut, without a separator at its end", () => {
  const label = `${"a".repeat(59)} b`;
  assert.ok(folderName(date, "web", label).endsWith(`_${"a".repeat(59)}`));
  const long = pdfName({ ...basics, label: "word ".repeat(100) });
  assert.ok(long.length <= 104);
  assert.match(long, /[a-z]\.pdf$/u);
});

test("the fingerprint of a theme is the one that sha256sum gives of its list", async () => {
  const files = { "theme.json": "{}", "fonts/a.ttf": "font" };
  const encoded = (it: Record<string, string>) =>
    new Map(
      Object.entries(it).map(([path, text]) => [
        path,
        new TextEncoder().encode(text),
      ]),
    );
  const sha256 = (text: string) =>
    createHash("sha256").update(text).digest("hex");
  const list = `${sha256("font")}  fonts/a.ttf\n${sha256("{}")}  theme.json\n`;
  assert.equal(await fingerprint(encoded(files)), sha256(list));

  for (const other of [
    { ...files, "theme.json": "{ }" },
    { "theme.json": "{}", "fonts/b.ttf": "font" },
  ]) {
    assert.notEqual(await fingerprint(encoded(other)), sha256(list));
  }
});
```

In `src/testing/memory-disk.ts`, replace:

```ts
    prepareFile: (path, content) => {
```

with:

```ts
    prepareFolder: (parent, contents) => {
      const prepared = `${parent}/.prepared/`;
      for (const [name, content] of contents) {
        files.set(prepared + name, content);
      }
      const discard = () => {
        for (const [name] of contents) files.delete(prepared + name);
        return Promise.resolve();
      };
      return Promise.resolve({
        read: (name) => {
          const now = files.get(prepared + name) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
        place: async (path) => {
          if (locked.includes(path)) return "locked";
          const isTaken = [...files.keys()].some((it) =>
            it.startsWith(`${path}/`),
          );
          if (isTaken) return "taken";
          for (const [name, content] of contents) {
            files.set(`${path}/${name}`, content);
          }
          await discard();
          return "placed";
        },
        discard,
      });
    },
    prepareFile: (path, content) => {
```

Create `src/core/cv/export-cv.test.ts`:

```ts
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
```

Create `src/adapters/tool.test.ts`:

```ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { describeTool } from "./tool.ts";

// A git hook that runs these tests gives them the variables of its own repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

function git(folder: string, ...args: string[]): string {
  const settings = ["user.name=Example", "user.email=example@example.com"];
  settings.push("commit.gpgsign=false", "init.defaultBranch=main");
  return execFileSync(
    "git",
    [...settings.flatMap((it) => ["-c", it]), ...args],
    { cwd: folder, env, encoding: "utf8" },
  ).trim();
}

/** A folder that looks like the one of the tool, outside any repository. */
function toolFolder(t: TestContext, ...inside: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "tool-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const folder = join(root, ...inside);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), '{ "version": "1.2.3" }');
  return folder;
}

function commitAll(folder: string): string {
  git(folder, "init", "--quiet");
  git(folder, "add", "--all");
  git(folder, "commit", "--quiet", "--message", "Example");
  return git(folder, "rev-parse", "HEAD");
}

const unknown = { version: "1.2.3", commit: null, hasUncommittedChanges: null };

test("the commit of the tool is read, and whether something changed since", async (t) => {
  const folder = toolFolder(t);
  const commit = commitAll(folder);
  const expected = { version: "1.2.3", commit };
  assert.deepEqual(await describeTool(folder), {
    ...expected,
    hasUncommittedChanges: false,
  });
  writeFileSync(join(folder, "new.txt"), "");
  assert.deepEqual(await describeTool(folder), {
    ...expected,
    hasUncommittedChanges: true,
  });
});

test("a copy inside another repository does not take its commit", async (t) => {
  const folder = toolFolder(t, "copies", "tool");
  commitAll(join(folder, "..", ".."));
  assert.deepEqual(await describeTool(folder), unknown);
});

test("a copy outside any repository, or without a commit, has none", async (t) => {
  const folder = toolFolder(t);
  assert.deepEqual(await describeTool(folder), unknown);
  git(folder, "init", "--quiet");
  assert.deepEqual(await describeTool(folder), unknown);
});

test("the variables of a git hook do not lead to another repository", async (t) => {
  const other = toolFolder(t);
  commitAll(other);
  const folder = toolFolder(t);
  const commit = commitAll(folder);
  const before = process.env["GIT_DIR"];
  process.env["GIT_DIR"] = join(other, ".git");
  t.after(() => {
    if (before === undefined) delete process.env["GIT_DIR"];
    else process.env["GIT_DIR"] = before;
  });
  assert.equal((await describeTool(folder)).commit, commit);
});

test("the version is the one of the project", async () => {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const { version } = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ) as { version: string };
  assert.equal((await describeTool(root)).version, version);
});
```

In `src/adapters/disk.test.ts`, add at the end:

```ts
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
```

In `src/adapters/disk.test.ts`, replace:

```ts
  closeSync,
  mkdtempSync,
```

with:

```ts
  closeSync,
  mkdirSync,
  mkdtempSync,
```

In `src/cli/run.test.ts`, replace:

```ts
    readPdf: readInventedPdf,
    environment: {
```

with:

```ts
    readPdf: readInventedPdf,
    now: () => new Date(2026, 11, 30, 14, 32, 7),
    describeTool: () =>
      Promise.resolve({
        version: "1.0.0",
        commit: null,
        hasUncommittedChanges: null,
      }),
    environment: {
```

In `src/cli/run.test.ts`, replace:

```ts
test("each problem says what to do, and its JSON holds the details", async () => {
```

with:

```ts
test("cv export shows the path of the PDF, in its own folder", async () => {
  const { exitCode, stdout } = await run(
    ["cv", "export", "web", "--json"],
    machineWith(web()),
  );
  assert.equal(exitCode, exitCodes.ok);
  assert.equal(
    (JSON.parse(stdout) as { path: string }).path,
    "/data/exports/2026-12-30_143207_web_web-developer/CV_Camille_EXEMPLE_Web_developer.pdf",
  );
});

test("each problem says what to do, and its JSON holds the details", async () => {
```

In `src/cli/main.test.ts`, add at the end:

```ts
test("cv export makes its own PDF, whatever the preview holds", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-export-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  mkdirSync(join(dataDir, "previews"));
  writeFileSync(join(dataDir, "previews", "web.pdf"), "falsified");
  const { status, stderr } = start(["cv", "export", "web"], { env });
  assert.deepEqual([status, stderr], [0, ""]);

  const [folder = "", ...others] = readdirSync(join(dataDir, "exports"));
  assert.match(folder, /^\d{4}-\d\d-\d\d_\d{6}_web_web-developer$/u);
  assert.deepEqual(others, []);
  const path = join(dataDir, "exports", folder);
  assert.deepEqual(readdirSync(path).toSorted(), [
    "CV_Camille_EXEMPLE_Web_developer.pdf",
    "cv-exemple-camille.json",
    "export.json",
  ]);
  const pdf = readFileSync(join(path, "CV_Camille_EXEMPLE_Web_developer.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/history.test.ts src/core/cv/export-cv.test.ts src/adapters/tool.test.ts
node --test src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
```

Expected: the first three files fail with `ERR_MODULE_NOT_FOUND`, `disk.prepareFolder` is not a function, and `cv export` is an unknown
command.

- [ ] **Write the implementation**

Create `src/core/cv/history.ts`:

```ts
import type { ThemeFiles } from "../theme/theme.ts";
import type { Cv } from "./format.ts";

type Identity = Pick<Cv["basics"], "firstName" | "lastName" | "label">;

/** The folder of an export. In the order of the names, it is in the order of time. */
export function folderName(date: Date, name: string, label: string): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [
    String(date.getFullYear()),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join("-");
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(two)
    .join("");
  return [day, time, name, slug([label])].filter(Boolean).join("_");
}

/** The name that the person who receives the CV sees. */
export function pdfName({ firstName, lastName, label }: Identity): string {
  const words = ["CV", ...[firstName, lastName, label].flatMap(asciiWords)];
  return `${cut(words.join("_"), 100)}.pdf`;
}

export function jsonName({ firstName, lastName }: Identity): string {
  return `${["cv", slug([lastName, firstName])].filter(Boolean).join("-")}.json`;
}

/**
 * Says whether two themes are the same. It is the SHA-256 of a list with the one of each file and
 * its path, in the order of the paths, as the command sha256sum writes it.
 */
export async function fingerprint(files: ThemeFiles): Promise<string> {
  const lines = await Promise.all(
    [...files.keys()]
      .sort()
      .map(
        async (path) =>
          `${await sha256(files.get(path) ?? new Uint8Array())}  ${path}\n`,
      ),
  );
  return await sha256(new TextEncoder().encode(lines.join("")));
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return new Uint8Array(digest).toHex();
}

function slug(texts: readonly string[]): string {
  return cut(texts.flatMap(asciiWords).join("-").toLowerCase(), 60);
}

/** Letters without accents and digits: every system and every form on a site accept them. */
function asciiWords(text: string): string[] {
  const letters: Readonly<Record<string, string>> = {
    "\u0153": "oe",
    "\u0152": "OE",
    "\u00e6": "ae",
    "\u00c6": "AE",
    "\u00df": "ss",
  };
  return text
    .replace(/[\u0153\u0152\u00e6\u00c6\u00df]/gu, (it) => letters[it] ?? it)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^A-Za-z\d]+/u)
    .filter(Boolean);
}

function cut(text: string, longest: number): string {
  return text.slice(0, longest).replace(/[-_]+$/u, "");
}
```

Create `src/core/cv/export-cv.ts`:

```ts
import { fail, succeed, type Result } from "../result.ts";
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";
import { makeCv, type Studio } from "./make-cv.ts";
import { currentVersion } from "./migrations.ts";
import type { MakingProblem } from "./problems.ts";

export interface ToolDescription {
  readonly version: string;
  /** Null when the tool is not at the root of a repository of its own. */
  readonly commit: string | null;
  readonly hasUncommittedChanges: boolean | null;
}

export interface Exporter extends Studio {
  readonly now: () => Date;
  readonly describeTool: () => Promise<ToolDescription>;
}

/** Makes a CV to send, in a folder of its own, and gives the path of its PDF. */
export async function exportCv(
  { name }: { readonly name: string },
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const { disk, paths, now, describeTool } = exporter;
  const made = await makeCv(name, exporter);
  if (!made.ok) return made;
  const { cv, theme, pdf, browserVersion, check } = made.value;
  const date = now();
  const details = {
    version: 1,
    date: date.toISOString(),
    cv: name,
    theme: { name: cv.theme, sha256: await fingerprint(theme.files) },
    chrome: browserVersion,
    tool: await describeTool(),
  };
  // The copy is one folder deeper than the CV: the way to its schema is longer.
  const $schema = `../../schemas/cv-${String(currentVersion)}.json`;
  const copy = { ...cv, $schema };
  const file = pdfName(cv.basics);
  const prepared = await disk.prepareFolder(
    paths.exports,
    new Map<string, string | Uint8Array>([
      [file, pdf],
      [jsonName(cv.basics), `${JSON.stringify(copy, null, 2)}\n`],
      ["export.json", `${JSON.stringify(details, null, 2)}\n`],
    ]),
  );
  try {
    const failed = await check(await prepared.read(file));
    if (failed !== null) {
      return fail({ name: "pdf-check-failed", check: failed });
    }
    const wanted = folderName(date, name, cv.basics.label);
    for (let number = 1; ; number++) {
      const folder = number === 1 ? wanted : `${wanted}-${String(number)}`;
      const result = await prepared.place(paths.exported(folder));
      if (result === "placed") return succeed(paths.exported(folder, file));
      if (result === "locked") return fail({ name: "output-locked" });
    }
  } finally {
    await prepared.discard();
  }
}
```

In `src/core/disk.ts`, replace:

```ts
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

with:

```ts
  /** Writes a whole folder in this one, under a name that nobody looks for. */
  readonly prepareFolder: (
    parent: string,
    files: ReadonlyMap<string, string | Uint8Array>,
  ) => Promise<PreparedFolder>;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

In `src/core/disk.ts`, add at the end:

```ts
/** A folder that waits for its name. */
export interface PreparedFolder {
  readonly read: (file: string) => Promise<Uint8Array>;
  /** In one step, and never over another folder, which is then `taken`. */
  readonly place: (path: string) => Promise<"placed" | "taken" | "locked">;
  /** Removes it, unless it has its place. */
  readonly discard: () => Promise<void>;
}
```

In `src/adapters/disk.ts`, replace:

```ts
  prepareFile,
```

with:

```ts
  prepareFile,
  prepareFolder,
```

In `src/adapters/disk.ts`, add at the end:

```ts
async function prepareFolder(
  parent: string,
  files: ReadonlyMap<string, string | Uint8Array>,
): Promise<PreparedFolder> {
  const prepared = join(parent, `.prepared-${randomUUID()}`);
  const discard = () => rm(prepared, { recursive: true, force: true });
  try {
    for (const [name, content] of files) {
      await writeNew(join(prepared, name), content);
    }
  } catch (error) {
    await discard();
    throw error;
  }
  return {
    read: (file) => readFile(join(prepared, file)),
    place: (path) => placeFolder(prepared, path),
    discard,
  };
}

async function placeFolder(
  prepared: string,
  path: string,
): Promise<"placed" | "taken" | "locked"> {
  // Linux would put the folder in the place of an empty one, without a word.
  if (await fileSystem.exists(path)) return "taken";
  const moved = orElse(
    heldCodes,
    rename(prepared, path).then(() => "placed" as const),
    "locked" as const,
  );
  const result = await orElse(
    ["ENOTEMPTY", "EEXIST"],
    moved,
    "taken" as const,
  );
  // Windows gives the same answer for a folder that is held and for a name taken since.
  const isTaken = result === "locked" && (await fileSystem.exists(path));
  return isTaken ? "taken" : result;
}
```

In `src/adapters/disk.ts`, replace:

```ts
import type { Disk, PreparedFile } from "../core/disk.ts";
```

with:

```ts
import type { Disk, PreparedFile, PreparedFolder } from "../core/disk.ts";
import { fileSystem } from "./file-system.ts";
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly preview: (name: string) => string;
```

with:

```ts
  readonly preview: (name: string) => string;
  readonly exports: string;
  /** An export, or one of its files. */
  readonly exported: (folder: string, file?: string) => string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    preview: (name) => join(folder, "previews", `${name}.pdf`),
```

with:

```ts
    preview: (name) => join(folder, "previews", `${name}.pdf`),
    exports: join(folder, "exports"),
    exported: (name, file = "") => join(folder, "exports", name, file),
```

Create `src/adapters/tool.ts`:

```ts
import { execFile } from "node:child_process";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ToolDescription } from "../core/cv/export-cv.ts";

/** Says which version of the tool is in this folder. */
export async function describeTool(folder: string): Promise<ToolDescription> {
  const { version } = JSON.parse(
    await readFile(join(folder, "package.json"), "utf8"),
  ) as { version: string };
  const commit = (await isRepository(folder))
    ? await git(folder, "rev-parse", "--verify", "HEAD")
    : null;
  if (commit === null) {
    return { version, commit, hasUncommittedChanges: null };
  }
  const changes = await git(folder, "status", "--porcelain");
  return {
    version,
    commit,
    hasUncommittedChanges: changes === null ? null : changes !== "",
  };
}

/** A copy of the tool inside another repository must not pass for it. */
async function isRepository(folder: string): Promise<boolean> {
  const root = await git(folder, "rev-parse", "--show-toplevel");
  return (
    root !== null && (await realpath(root)) === (await realpath(folder))
  );
}

/** What git answers, or null when it refuses or is not installed. */
async function git(folder: string, ...args: string[]): Promise<string | null> {
  // The variables that git gives to its hooks would lead it to another repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  try {
    const { stdout } = await promisify(execFile)("git", args, {
      cwd: folder,
      env,
      windowsHide: true,
    });
    return stdout.trim();
  } catch {
    return null;
  }
}
```

In `src/messages/en.ts`, replace:

```ts
  cv preview <name>  makes its PDF, always in the same file, to look at it
```

with:

```ts
  cv preview <name>  makes its PDF, always in the same file, to look at it
  cv export <name>   makes the PDF to send, and keeps it with its content
```

In `src/messages/en.ts`, replace:

```ts
  preview: (path: string) => `Preview made: ${path}`,
```

with:

```ts
  preview: (path: string) => `Preview made: ${path}`,
  export: (path: string) => `Export made: ${path}`,
```

In `src/cli/cv.ts`, replace:

```ts
  studio: Studio,
```

with:

```ts
  exporter: Exporter,
```

In `src/cli/cv.ts`, replace:

```ts
  preview: previewCv,
```

with:

```ts
  preview: previewCv,
  export: exportCv,
```

In `src/cli/cv.ts`, replace:

```ts
import type { Studio } from "../core/cv/make-cv.ts";
```

with:

```ts
import { exportCv, type Exporter } from "../core/cv/export-cv.ts";
```

In `src/cli/run.ts`, replace:

```ts
import type { Studio } from "../core/cv/make-cv.ts";
```

with:

```ts
import type { Exporter } from "../core/cv/export-cv.ts";
```

In `src/cli/run.ts`, replace:

```ts
export interface Ports extends Omit<Studio, "paths"> {
```

with:

```ts
export interface Ports extends Omit<Exporter, "paths"> {
```

In `src/cli/main.ts`, replace:

```ts
import { readPdf } from "../adapters/pdf.ts";
```

with:

```ts
import { readPdf } from "../adapters/pdf.ts";
import { describeTool } from "../adapters/tool.ts";
```

In `src/cli/main.ts`, replace:

```ts
const args = process.argv.slice(2);
```

with:

```ts
const args = process.argv.slice(2);
const toolFolder = fileURLToPath(new URL("../..", import.meta.url));
```

In `src/cli/main.ts`, replace:

```ts
      defaultTheme: fileURLToPath(
        new URL("../../themes/default", import.meta.url),
      ),
      openBrowser: () => openChrome(),
      readPdf,
```

with:

```ts
      defaultTheme: join(toolFolder, "themes", "default"),
      openBrowser: () => openChrome(),
      readPdf,
      now: () => new Date(),
      describeTool: () => describeTool(toolFolder),
```

In `src/cli/main.ts`, replace:

```ts
import { fileURLToPath } from "node:url";
```

with:

```ts
import { join } from "node:path";
import { fileURLToPath } from "node:url";
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts cv preview <name> [--json]
```

with:

```md
node src/cli/main.ts cv preview <name> [--json]
node src/cli/main.ts cv export <name> [--json]
```

In `docs/CLI.md`, replace:

```md
The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
```

with:

```md
`cv export` makes the PDF to send, always from the CV, never from a preview. Each export has a folder of its own, which is never
replaced nor deleted, with three files: the PDF, the content it was made from, and `export.json`. This last one holds the date, the
theme and its fingerprint, the version of Chrome, and the version of the tool, with its commit when it is known.

The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
```

In `docs/CLI.md`, add after the row of `previews/`:

```md
| exports/ | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
```

In `docs/CLI.md`, replace:

```md
On Linux and macOS, the tool creates these files for you only. On Windows, they take the rights of the folder that holds them.
```

with:

```md
The fingerprint of a theme says whether two exports used the same one. In its folder, with Git Bash or on Linux:
`find * -type f | LC_ALL=C sort | xargs sha256sum -t | sha256sum`.

On Linux and macOS, the tool creates these files for you only. On Windows, they take the rights of the folder that holds them.
```

In `README.md`, replace:

```md
**State**: the CV engine is being written. `doctor` says whether the tool is ready, `cv new` creates a CV, and `cv preview` makes
its PDF. Next, in this order: the history of the PDFs sent, the skills, the France Travail API, the dashboard.
```

with:

```md
**State**: the CV engine is ready. `doctor` says whether the tool is ready, `cv new` creates a CV, `cv preview` shows its PDF, and
`cv export` makes and keeps the one to send. Next, in this order: the skills, the France Travail API, the dashboard.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/history.test.ts src/core/cv/export-cv.test.ts src/adapters/tool.test.ts
node --test src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md README.md
```

```
git commit -m "Keep every export"
```
