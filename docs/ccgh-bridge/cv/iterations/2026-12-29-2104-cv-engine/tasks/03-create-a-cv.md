---
title: Create a CV
order: 3
issue: 35
github:
  state: closed
  pr: 46
  merged_at: 2026-12-30T16:37:39Z
  synced_at: 2026-12-30T19:40:46.967Z
---

# Create a CV

`cv new <name>` writes a CV to fill in the data folder. With `--from <name>`, it copies another one, and the copy keeps the name of its
origin. It is the first command that writes somebody's data: the data folder is checked first, an existing CV is never replaced, and the
files are for their owner only.

**Files**

- Create: `src/core/disk.ts`, `src/core/cv/data-paths.ts`, `src/core/cv/load-cv.ts`, `src/core/cv/create-cv.ts`,
  `src/adapters/or-else.ts`, `src/adapters/disk.ts`, `src/cli/cv.ts`, `src/testing/memory-disk.ts`
- Modify: `src/core/cv/problems.ts`, `src/core/error-names.ts`, `src/messages/en.ts`, `src/adapters/file-system.ts`, `src/cli/run.ts`,
  `src/cli/main.ts`, `docs/CLI.md`, `docs/ARCHITECTURE.md`, `README.md`
- Test: `src/core/cv/create-cv.test.ts`, `src/adapters/disk.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `Result`, `succeed`, `fail`; `CvProblem`; `isName`; `readCv(content)`; `cvSchema()`; `currentVersion`; `exampleCv`; `Cv`.
  From the skeleton: `locateDataDir`, `checkDataDir`, `errorNames`, `errorMessages`, `exitCodes`, `toJson`, `Outcome`,
  `run(args, ports)`.
- Produces:
  - `Disk`: `readText(path)`, `createFile(path, content): Promise<boolean>`, `replaceFile(path, content): Promise<boolean>`
  - `dataPaths(folder, platform): DataPaths`, with `cv(name)` and `schema`
  - `CvStore`, which is `{ disk, paths }`
  - `loadCv(name, store): Promise<Result<Cv, CvProblem>>`, `createCv(order, store): Promise<Result<string, CvProblem>>`
  - `CvProblem`, with three more names: `cv-name-invalid`, `cv-not-found`, `cv-already-exists`
  - `problemReport(problem)` and `cvReport`, in the messages; `runCv(action, options, ports)`, in the command line
  - `memoryDisk(files)`, for the tests

- [ ] **Write the failing test**

Create `src/testing/memory-disk.ts`:

```ts
import type { Disk } from "../core/disk.ts";

type Content = string | Uint8Array;

/** A disk in memory, for the tests. The paths of `locked` are held by another program. */
export function memoryDisk(
  initial: Readonly<Record<string, Content>> = {},
  { locked = [] }: { locked?: readonly string[] } = {},
): Disk & { readonly files: Map<string, Content> } {
  const files = new Map(Object.entries(initial));
  return {
    files,
    readText: (path) => {
      const content = files.get(path);
      if (content === undefined) return Promise.resolve(null);
      return Promise.resolve(
        typeof content === "string"
          ? content
          : new TextDecoder().decode(content),
      );
    },
    createFile: (path, content) => {
      if (files.has(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
    replaceFile: (path, content) => {
      if (locked.includes(path)) return Promise.resolve(false);
      files.set(path, content);
      return Promise.resolve(true);
    },
  };
}
```

Create `src/core/cv/create-cv.test.ts`:

```ts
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
```

Create `src/adapters/disk.test.ts`:

```ts
import assert from "node:assert/strict";
import {
  closeSync,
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
```

In `src/cli/run.test.ts`, replace:

```ts
import { errorNames, type ErrorName } from "../core/error-names.ts";
```

with:

```ts
import { exampleCv } from "../core/cv/example.ts";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
```

In `src/cli/run.test.ts`, replace:

```ts
/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(dataDir: string, existing: readonly string[] = []): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
```

with:

```ts
/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(
  dataDir: string,
  existing: readonly string[] = [],
  disk = memoryDisk(),
): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    disk,
```

In `src/cli/run.test.ts`, replace:

```ts
interface Scenario {
```

with:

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

interface Scenario {
```

In `src/cli/run.test.ts`, replace:

```ts
    ports: machine("/read-only", ["/read-only"]),
  },
};
```

with:

```ts
    ports: machine("/read-only", ["/read-only"]),
  },
  "cv-name-invalid": {
    args: ["cv", "new", "My CV"],
    exitCode: exitCodes.usage,
    ports: machineWith({}),
  },
  "cv-not-found": {
    args: ["cv", "new", "web", "--from", "absent"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({}),
  },
  "cv-already-exists": {
    args: ["cv", "new", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ web: "{}" }),
  },
  "cv-unreadable": {
    args: ["cv", "new", "web", "--from", "broken"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ broken: "{" }),
  },
  "cv-invalid": {
    args: ["cv", "new", "web", "--from", "wrong"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ wrong: JSON.stringify({ ...exampleCv, scale: 9 }) }),
  },
  "cv-version-newer": {
    args: ["cv", "new", "web", "--from", "newer"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ newer: '{ "version": 99 }' }),
  },
};
```

In `src/cli/run.test.ts`, replace:

```ts
test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

with:

```ts
test("cv new shows the path of the new CV", async () => {
  const text = await run(["cv", "new", "web"], machineWith({}));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(text.stdout, /\/data\/cvs\/web\.json\n$/);

  const json = await run(["cv", "new", "web", "--json"], machineWith({}));
  assert.deepEqual(JSON.parse(json.stdout), {
    schema: 1,
    ok: true,
    errors: [],
    path: "/data/cvs/web.json",
  });
});

test("a wrong field is shown by its path, in text and in JSON", async () => {
  const { args, ports } = scenarios["cv-invalid"];
  assert.ok(ports);
  assert.match((await run(args, ports)).stderr, /^ {2}scale$/m);
  const json = await run([...args, "--json"], ports);
  assert.deepEqual((JSON.parse(json.stdout) as { fields: string[] }).fields, [
    "scale",
  ]);
});

test("the data folder is checked before a CV is written", async () => {
  const disk = memoryDisk();
  const repository = ["/repository", "/repository/.git"];
  const ports = machine("/repository/data", repository, disk);
  const { exitCode, stderr } = await run(["cv", "new", "web"], ports);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /git repository/);
  assert.equal(disk.files.size, 0);
});

test("a cv command that is incomplete, or given too much, is a usage error", async () => {
  const wrong: [string[], ErrorName][] = [
    [["cv"], "command-unknown"],
    [["cv", "fly", "web"], "command-unknown"],
    [["cv", "new"], "arguments-invalid"],
    [["cv", "new", "web", "again"], "arguments-invalid"],
    [["doctor", "--from", "web"], "arguments-invalid"],
  ];
  for (const [args, error] of wrong) {
    const json = await run([...args, "--json"], machineWith({}));
    assert.equal(json.exitCode, exitCodes.usage, args.join(" "));
    assert.deepEqual((JSON.parse(json.stdout) as { errors: unknown }).errors, [
      error,
    ]);
  }
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

In `src/cli/main.test.ts`, replace:

```ts
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
```

with:

```ts
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
```

In `src/cli/main.test.ts`, add at the end:

```ts
test("cv new writes a CV in a real folder, then a copy of it", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-new-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  assert.equal(start(["cv", "new", "web"], { env }).status, 0);
  const copy = start(["cv", "new", "copy", "--from", "web"], { env });
  assert.equal(copy.status, 0);
  assert.ok(copy.stdout.includes(join(dataDir, "cvs", "copy.json")));
  assert.deepEqual(readdirSync(join(dataDir, "cvs")).toSorted(), [
    "copy.json",
    "web.json",
  ]);
  assert.deepEqual(readdirSync(join(dataDir, "schemas")), ["cv-1.json"]);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/create-cv.test.ts src/adapters/disk.test.ts "src/cli/*.test.ts"
```

Expected: the modules `create-cv.ts` and `disk.ts` are not found, and `cv` is an unknown command.

- [ ] **Write the implementation**

Create `src/core/disk.ts`:

```ts
/** What the core asks of the disk to keep somebody's data. The folders that miss are created. */
export interface Disk {
  /** The text of a file, or null when there is none. */
  readonly readText: (path: string) => Promise<string | null>;
  /** Never replaces a file: false when there is one already. */
  readonly createFile: (path: string, content: string) => Promise<boolean>;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
  readonly replaceFile: (
    path: string,
    content: string | Uint8Array,
  ) => Promise<boolean>;
}
```

Create `src/core/cv/data-paths.ts`:

```ts
import { posix, win32 } from "node:path";
import { currentVersion } from "./migrations.ts";

/** Where each thing lives in the data folder. The names it receives have been checked. */
export interface DataPaths {
  readonly cv: (name: string) => string;
  readonly schema: string;
}

export function dataPaths(
  folder: string,
  platform: NodeJS.Platform,
): DataPaths {
  const { join } = platform === "win32" ? win32 : posix;
  return {
    cv: (name) => join(folder, "cvs", `${name}.json`),
    schema: join(folder, "schemas", `cv-${String(currentVersion)}.json`),
  };
}
```

In `src/core/cv/problems.ts`, replace:

```ts
export type CvProblem =
```

with:

```ts
export type CvProblem =
  | { readonly name: "cv-name-invalid" }
  | { readonly name: "cv-not-found" }
  | { readonly name: "cv-already-exists" }
```

Create `src/core/cv/load-cv.ts`:

```ts
import type { Disk } from "../disk.ts";
import { fail, type Result } from "../result.ts";
import type { DataPaths } from "./data-paths.ts";
import type { Cv } from "./format.ts";
import { isName } from "./name.ts";
import type { CvProblem } from "./problems.ts";
import { readCv } from "./read-cv.ts";

/** The data folder, once it is known to be ready. */
export interface CvStore {
  readonly disk: Disk;
  readonly paths: DataPaths;
}

export async function loadCv(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<Cv, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content = await disk.readText(paths.cv(name));
  return content === null ? fail({ name: "cv-not-found" }) : readCv(content);
}
```

Create `src/core/cv/create-cv.ts`:

```ts
import { fail, succeed, type Result } from "../result.ts";
import { exampleCv } from "./example.ts";
import { cvSchema, type Cv } from "./format.ts";
import { loadCv, type CvStore } from "./load-cv.ts";
import { isName } from "./name.ts";
import type { CvProblem } from "./problems.ts";

export interface NewCv {
  readonly name: string;
  /** The name of the CV to copy. Without it, the new CV holds the example. */
  readonly from?: string | undefined;
}

/** Writes a new CV, and gives its path. */
export async function createCv(
  { name, from }: NewCv,
  store: CvStore,
): Promise<Result<string, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content =
    from === undefined ? succeed(exampleCv) : await copyOf(from, store);
  if (!content.ok) return content;

  const { disk, paths } = store;
  const path = paths.cv(name);
  const json = `${JSON.stringify(content.value, null, 2)}\n`;
  if (!(await disk.createFile(path, json))) {
    return fail({ name: "cv-already-exists" });
  }
  await refreshSchema(store);
  return succeed(path);
}

async function copyOf(
  from: string,
  store: CvStore,
): Promise<Result<Cv, CvProblem>> {
  const origin = await loadCv(from, store);
  if (!origin.ok) return origin;
  const { basics, sections, ...settings } = origin.value;
  const { $schema } = exampleCv;
  return succeed({ ...settings, $schema, from, basics, sections });
}

/** The schema only helps to write: one that another program holds will be written the next time. */
async function refreshSchema({ disk, paths }: CvStore): Promise<void> {
  const schema = cvSchema();
  if ((await disk.readText(paths.schema)) !== schema) {
    await disk.replaceFile(paths.schema, schema);
  }
}
```

In `src/core/error-names.ts`, replace:

```ts
  "data-dir-not-writable",
```

with:

```ts
  "data-dir-not-writable",
  "cv-name-invalid",
  "cv-not-found",
  "cv-already-exists",
  "cv-unreadable",
  "cv-invalid",
  "cv-version-newer",
```

Create `src/adapters/or-else.ts`:

```ts
/** The fallback for the system errors expected here. Any other one is unexpected. */
export async function orElse<T, F>(
  codes: readonly string[],
  result: Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await result;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      codes.includes(String(error.code))
    ) {
      return fallback;
    }
    throw error;
  }
}
```

In `src/adapters/file-system.ts`, replace:

```ts
import type { FileSystem } from "../core/data-dir/ports.ts";
```

with:

```ts
import type { FileSystem } from "../core/data-dir/ports.ts";
import { orElse } from "./or-else.ts";
```

In `src/adapters/file-system.ts`, replace:

```ts
  return true;
}

/** The fallback for the system errors expected here. Any other one is unexpected. */
async function orElse<T, F>(
  codes: string[],
  result: Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await result;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      codes.includes(String(error.code))
    ) {
      return fallback;
    }
    throw error;
  }
}
```

with:

```ts
  return true;
}
```

Create `src/adapters/disk.ts`:

```ts
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { Disk } from "../core/disk.ts";
import { orElse } from "./or-else.ts";

// What Windows answers when another program holds a file.
const heldCodes = ["EPERM", "EACCES", "EBUSY"];

export const disk: Disk = {
  readText: (path) =>
    orElse(["ENOENT", "ENOTDIR"], readFile(path, "utf8"), null),
  createFile: (path, content) =>
    orElse(["EEXIST"], writeNew(path, content), false),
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

/** For their owner only. Windows ignores these rights, and gives those of the parent folder. */
async function writeNew(
  path: string,
  content: string | Uint8Array,
): Promise<true> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const file = await open(path, "wx", 0o600);
  try {
    await file.writeFile(content);
    await file.close();
  } catch (error) {
    await file.close();
    await rm(path, { force: true });
    throw error;
  }
  return true;
}
```

Create `src/cli/cv.ts`:

```ts
import { createCv, type NewCv } from "../core/cv/create-cv.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import type { CvStore } from "../core/cv/load-cv.ts";
import type { CvProblem } from "../core/cv/problems.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Result } from "../core/result.ts";
import { cvReport, errorMessages, problemReport } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export type CvAction = keyof typeof actions;

const actions = {
  new: (order: NewCv, store: CvStore): Promise<Result<string, CvProblem>> =>
    createCv(order, store),
};

export function isCvAction(text: string | undefined): text is CvAction {
  return text !== undefined && Object.hasOwn(actions, text);
}

/** Runs one command on a CV, once the data folder is known to be ready. */
export async function runCv(
  action: CvAction,
  { json, ...order }: NewCv & { readonly json: boolean },
  ports: Ports,
): Promise<Outcome> {
  const { environment, fileSystem, disk } = ports;
  const { platform } = environment;
  const location = locateDataDir(environment);
  const { problem } = await checkDataDir(location, platform, fileSystem);
  if (problem !== null) {
    return {
      exitCode: exitCodes.problemFound,
      stdout: json ? toJson([problem]) : "",
      stderr: json ? "" : `${errorMessages[problem]}\n`,
    };
  }
  const paths = dataPaths(location.path, platform);
  const result = await actions[action](order, { disk, paths });
  if (!result.ok) return problemOutcome(result.problem, json);
  const path = result.value;
  return {
    exitCode: exitCodes.ok,
    stdout: json ? toJson([], { path }) : `${cvReport[action](path)}\n`,
    stderr: "",
  };
}

function problemOutcome(problem: CvProblem, json: boolean): Outcome {
  const { name, ...details } = problem;
  return {
    exitCode:
      name === "cv-name-invalid" ? exitCodes.usage : exitCodes.problemFound,
    stdout: json ? toJson([name], details) : "",
    stderr: json ? "" : `${problemReport(problem)}\n`,
  };
}
```

In `src/cli/run.ts`, replace:

```ts
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { ErrorName } from "../core/error-names.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
```

with:

```ts
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { Disk } from "../core/disk.ts";
import type { ErrorName } from "../core/error-names.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/en.ts";
import { isCvAction, runCv } from "./cv.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
```

In `src/cli/run.ts`, replace:

```ts
  readonly fileSystem: FileSystem;
}
```

with:

```ts
  readonly fileSystem: FileSystem;
  readonly disk: Disk;
}
```

In `src/cli/run.ts`, replace:

```ts
  const [command, ...rest] = parsed.positionals;
  if (command !== "doctor") return usageError("command-unknown", json);
  if (rest.length > 0) return usageError("arguments-invalid", json);
  return await doctor(json, ports);
}
```

with:

```ts
  const [command, ...rest] = parsed.positionals;
  const { from } = parsed.values;
  if (command === "doctor") {
    if (rest.length > 0 || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await doctor(json, ports);
  }
  const [action, name, ...others] = rest;
  if (command !== "cv" || !isCvAction(action)) {
    return usageError("command-unknown", json);
  }
  if (name === undefined || others.length > 0) {
    return usageError("arguments-invalid", json);
  }
  return await runCv(action, { name, from, json }, ports);
}
```

In `src/cli/run.ts`, replace:

```ts
      options: { json: { type: "boolean" }, help: { type: "boolean" } },
```

with:

```ts
      options: {
        json: { type: "boolean" },
        help: { type: "boolean" },
        from: { type: "string" },
      },
```

In `src/cli/main.ts`, replace:

```ts
import { readEnvironment } from "../adapters/environment.ts";
```

with:

```ts
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
```

In `src/cli/main.ts`, replace:

```ts
    return await run(args, { environment: readEnvironment(), fileSystem });
```

with:

```ts
    const environment = readEnvironment();
    return await run(args, { environment, fileSystem, disk });
```

In `src/messages/en.ts`, replace:

```ts
import type { DataDirReport } from "../core/data-dir/check.ts";
```

with:

```ts
import type { CvProblem } from "../core/cv/problems.ts";
import type { DataDirReport } from "../core/data-dir/check.ts";
```

In `src/messages/en.ts`, replace:

```ts
  "data-dir-not-writable": "The data folder cannot be written.",
```

with:

```ts
  "data-dir-not-writable": "The data folder cannot be written.",
  "cv-name-invalid":
    "The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most.",
  "cv-not-found": "No CV has this name.",
  "cv-already-exists": "A CV has this name already. It is left untouched.",
  "cv-unreadable": "The file of the CV is not valid JSON.",
  "cv-invalid": "Some fields of the CV are missing, empty or wrong:",
  "cv-version-newer":
    "The CV comes from a newer version of the tool. It is left untouched.",
```

In `src/messages/en.ts`, replace:

```ts
Commands:
  doctor    says whether the tool is ready, and where your data lives

Options:
  --json    writes the result as JSON
  --help    shows this help`;
```

with:

```ts
Commands:
  doctor           says whether the tool is ready, and where your data lives
  cv new <name>    creates a CV to fill

Options:
  --from <name>    with cv new, copies this CV
  --json           writes the result as JSON
  --help           shows this help`;

/** What each command says of the file it wrote. */
export const cvReport = {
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

In `docs/CLI.md`, replace:

````md
```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.
````

with:

````md
```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts cv new <name> [--from <name>] [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.

`cv new` creates a CV to fill in the folder of your data, and never replaces one. It starts from the CV of an invented person.
With `--from`, it copies one of yours instead, and the copy keeps the name of its origin.

The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
Windows keeps for itself, such as `con` or `nul`.
````

In `docs/CLI.md`, replace:

```md
do not publish this output.
```

with:

```md
do not publish this output.

`cv new` adds `path`, the one of the new CV: do not publish it either. `cv-invalid` adds `fields`, the path of each wrong field,
such as `basics.contacts[0].text`, never what it holds.
```

In `docs/CLI.md`, add after the row of `data-dir-not-writable`:

```md
| `cv-name-invalid` | `2` | the name of a CV is not accepted |
| `cv-not-found` | `20` | no CV has this name |
| `cv-already-exists` | `20` | `cv new` would replace a CV |
| `cv-unreadable` | `20` | the file of the CV is not JSON |
| `cv-invalid` | `20` | fields of the CV are missing, empty or wrong |
| `cv-version-newer` | `20` | the CV comes from a newer version of the tool |
```

In `docs/CLI.md`, replace:

```md
## Seeing the whole of an unexpected error
```

with:

```md
It holds:

| Path              | Holds                                                                               |
| ----------------- | ----------------------------------------------------------------------------------- |
| cvs/              | your CVs, one JSON file each                                                        |
| schemas/cv-1.json | the description of this format, which helps an editor to complete and to check them |

On Linux and macOS, the tool creates these files for you only. On Windows, they take the rights of the folder that holds them.

## Seeing the whole of an unexpected error
```

In `docs/ARCHITECTURE.md`, add before the row of `tools/guard`:

```md
| `src/testing` | what several tests share. The program never imports it | |
```

In `README.md`, replace:

```md
**State**: the skeleton. A single command, `doctor`, says whether the tool is ready. Next, in this order: the CV engine, the
skills, the France Travail API, the dashboard.
```

with:

```md
**State**: the CV engine is being written. `doctor` says whether the tool is ready, and `cv new` creates a CV. Next, in this
order: the PDF of a CV, the skills, the France Travail API, the dashboard.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/create-cv.test.ts src/adapters/disk.test.ts "src/cli/*.test.ts"
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md docs/ARCHITECTURE.md README.md
```

```
git commit -m "Create a CV"
```
