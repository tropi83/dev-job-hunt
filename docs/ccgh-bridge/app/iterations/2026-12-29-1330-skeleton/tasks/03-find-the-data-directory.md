---
title: Find the data folder
order: 3
issue: 4
github:
  state: closed
  pr: 10
  merged_at: 2026-12-29T19:11:29Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Find the data folder

`doctor` says where the user's data lives, and whether it can live there. It is the first function that goes through all the layers:
a logic without I/O, ports, their adapters, and `main.ts`, which connects them.

**Files**

- Create: `src/core/data-dir/ports.ts`, `src/core/data-dir/locate.ts`, `src/core/data-dir/check.ts`
- Create: `src/adapters/environment.ts`, `src/adapters/file-system.ts`
- Modify: `src/core/error-names.ts`, `src/messages/fr.ts`, `src/cli/run.ts`, `src/cli/main.ts`, `docs/CLI.md`
- Test: `src/core/data-dir/locate.test.ts`, `src/core/data-dir/check.test.ts`, `src/adapters/file-system.test.ts`,
  `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `errorNames`, `errorMessages`, `exitCodes`, `toJson` and `Outcome`; `run(args)`, which becomes
  `run(args, ports): Promise<Outcome>`.
- Produces: `Environment`, `FileSystem`, `locateDataDir(environment)`, `checkDataDir(location, platform, fileSystem)`,
  `readEnvironment()`, `fileSystem` and `doctorReport(report)`.

**Criteria**

- [ ] A folder placed in a git repository is refused, even through a link, and even if it does not exist yet.
- [ ] `doctor` never creates the folder, and leaves nothing in a folder that exists.
- [ ] A folder where writing is forbidden is seen on Windows too, where the rights alone do not tell.
- [ ] Each new name of error has its sentence, its scenario and its line in `docs/CLI.md`.

## The core

- [ ] **Write the failing tests**

`src/core/data-dir/locate.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDataDir } from "./locate.ts";
import type { Environment } from "./ports.ts";

const windows: Environment = {
  platform: "win32",
  homeDir: "C:\\Users\\example",
  variables: { APPDATA: "C:\\Users\\example\\AppData\\Roaming" },
};
const linux: Environment = {
  platform: "linux",
  homeDir: "/home/example",
  variables: {},
};
const macOs: Environment = {
  platform: "darwin",
  homeDir: "/Users/example",
  variables: {},
};

const systemDirs: [string, Environment, string][] = [
  ["Windows", windows, "C:\\Users\\example\\AppData\\Roaming\\dev-job-hunt"],
  [
    "Windows without APPDATA",
    { ...windows, variables: {} },
    "C:\\Users\\example\\AppData\\Roaming\\dev-job-hunt",
  ],
  ["Linux", linux, "/home/example/.local/share/dev-job-hunt"],
  [
    "Linux with XDG_DATA_HOME",
    { ...linux, variables: { XDG_DATA_HOME: "/data" } },
    "/data/dev-job-hunt",
  ],
  [
    "Linux with a relative XDG_DATA_HOME, which its specification says to ignore",
    { ...linux, variables: { XDG_DATA_HOME: "data" } },
    "/home/example/.local/share/dev-job-hunt",
  ],
  ["macOS", macOs, "/Users/example/Library/Application Support/dev-job-hunt"],
];

for (const [title, environment, path] of systemDirs) {
  test(`the folder of the system: ${title}`, () => {
    assert.deepEqual(locateDataDir(environment), { path, source: "system" });
  });
}

test("DEV_JOB_HUNT_DATA_DIR chooses another folder", () => {
  const variables = {
    ...windows.variables,
    DEV_JOB_HUNT_DATA_DIR: "D:\\data",
  };
  assert.deepEqual(locateDataDir({ ...windows, variables }), {
    path: "D:\\data",
    source: "variable",
  });
});

test("an empty DEV_JOB_HUNT_DATA_DIR is the same as none", () => {
  const variables = { DEV_JOB_HUNT_DATA_DIR: "" };
  assert.equal(locateDataDir({ ...linux, variables }).source, "system");
});
```

`src/core/data-dir/check.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDataDir } from "./check.ts";
import type { FileSystem } from "./ports.ts";

type Entry = "dir" | "read-only dir" | "file" | { readonly linkTo: string };

/** A file system in memory: only the entries given exist, with the root. */
function memory(
  entries: Record<string, Entry>,
): FileSystem & { readonly tried: string[] } {
  const all: Record<string, Entry> = { "/": "dir", ...entries };
  const tried: string[] = [];
  return {
    tried,
    exists: (path) => Promise.resolve(path in all),
    realPath: (path) => {
      const entry = all[path];
      if (entry === undefined) return Promise.resolve(null);
      if (typeof entry === "string") return Promise.resolve(path);
      return Promise.resolve(entry.linkTo in all ? entry.linkTo : null);
    },
    isDirectory: (path) =>
      Promise.resolve(all[path] === "dir" || all[path] === "read-only dir"),
    canCreateFileIn: (path) => {
      tried.push(path);
      return Promise.resolve(all[path] === "dir");
    },
  };
}

const check = (path: string, fileSystem: FileSystem) =>
  checkDataDir({ path, source: "variable" }, "linux", fileSystem);

test("a folder that exists and can be written is ready", async () => {
  const report = await check("/data", memory({ "/data": "dir" }));
  assert.deepEqual(report, {
    path: "/data",
    source: "variable",
    exists: true,
    problem: null,
  });
});

test("a folder that does not exist yet is no problem, and nothing is written", async () => {
  const fileSystem = memory({});
  const report = await check("/data/me", fileSystem);
  assert.equal(report.exists, false);
  assert.equal(report.problem, null);
  assert.deepEqual(fileSystem.tried, []);
});

test("a relative path is refused", async () => {
  assert.equal(
    (await check("data", memory({}))).problem,
    "data-dir-relative",
  );
});

test("a folder in a git repository is refused, and nothing is written there", async () => {
  const fileSystem = memory({
    "/repository": "dir",
    "/repository/.git": "dir",
    "/repository/data": "dir",
  });
  assert.equal(
    (await check("/repository/data", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.deepEqual(fileSystem.tried, []);
});

test("a folder that does not exist yet is refused in a git repository", async () => {
  // In a worktree, .git is a file.
  const fileSystem = memory({ "/repository": "dir", "/repository/.git": "file" });
  assert.equal(
    (await check("/repository/a/b", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a link into a git repository is refused", async () => {
  const fileSystem = memory({
    "/repository": "dir",
    "/repository/.git": "dir",
    "/link": { linkTo: "/repository" },
  });
  assert.equal(
    (await check("/link", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.equal(
    (await check("/link/data", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a file, or a link that leads nowhere, is not a folder", async () => {
  const fileSystem = memory({
    "/file": "file",
    "/link": { linkTo: "/absent" },
  });
  for (const path of [
    "/file",
    "/file/data",
    "/link",
    "/link/data",
  ]) {
    assert.equal(
      (await check(path, fileSystem)).problem,
      "data-dir-not-a-folder",
      path,
    );
  }
});

test("a folder that cannot be written is refused", async () => {
  const report = await check(
    "/data",
    memory({ "/data": "read-only dir" }),
  );
  assert.equal(report.exists, true);
  assert.equal(report.problem, "data-dir-not-writable");
});
```

- [ ] **See them fail**: `node --test "src/core/**/*.test.ts"`. The two files fail, because their modules do not exist.

- [ ] **Write the code**

`src/core/error-names.ts` becomes:

```ts
/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
  "data-dir-relative",
  "data-dir-in-git-repo",
  "data-dir-not-a-folder",
  "data-dir-not-writable",
] as const;

export type ErrorName = (typeof errorNames)[number];
```

`src/core/data-dir/ports.ts`:

```ts
/** What the program knows of the machine it runs on. */
export interface Environment {
  readonly platform: NodeJS.Platform;
  readonly homeDir: string;
  readonly variables: Readonly<Record<string, string | undefined>>;
}

/** What the core asks of the disk. */
export interface FileSystem {
  /** Whether something bears this name, even a link that leads nowhere. */
  readonly exists: (path: string) => Promise<boolean>;
  /** The path with its links resolved, or null when it leads nowhere. */
  readonly realPath: (path: string) => Promise<string | null>;
  readonly isDirectory: (path: string) => Promise<boolean>;
  /** Tries for real, and leaves nothing behind: permissions alone do not tell on Windows. */
  readonly canCreateFileIn: (path: string) => Promise<boolean>;
}
```

`src/core/data-dir/locate.ts`:

```ts
import { posix, win32 } from "node:path";
import type { Environment } from "./ports.ts";

const folderName = "dev-job-hunt";

export interface DataDirLocation {
  readonly path: string;
  readonly source: "variable" | "system";
}

/** Where the user's data lives. Nothing is read nor created here. */
export function locateDataDir(environment: Environment): DataDirLocation {
  const chosen = environment.variables["DEV_JOB_HUNT_DATA_DIR"] ?? "";
  if (chosen !== "") return { path: chosen, source: "variable" };
  return { path: systemDataDir(environment), source: "system" };
}

function systemDataDir({ platform, homeDir, variables }: Environment): string {
  if (platform === "win32") {
    const roaming =
      variables["APPDATA"] ?? win32.join(homeDir, "AppData", "Roaming");
    return win32.join(roaming, folderName);
  }
  if (platform === "darwin") {
    return posix.join(homeDir, "Library", "Application Support", folderName);
  }
  // The XDG specification says to ignore a relative path.
  const xdg = variables["XDG_DATA_HOME"] ?? "";
  const share = posix.isAbsolute(xdg)
    ? xdg
    : posix.join(homeDir, ".local", "share");
  return posix.join(share, folderName);
}
```

`src/core/data-dir/check.ts`:

```ts
import { posix, win32 } from "node:path";
import type { ErrorName } from "../error-names.ts";
import type { DataDirLocation } from "./locate.ts";
import type { FileSystem } from "./ports.ts";

export interface DataDirReport extends DataDirLocation {
  readonly exists: boolean;
  readonly problem: Extract<ErrorName, `data-dir-${string}`> | null;
}

/** Says whether the user's data can live there. Never creates the folder. */
export async function checkDataDir(
  location: DataDirLocation,
  platform: NodeJS.Platform,
  fileSystem: FileSystem,
): Promise<DataDirReport> {
  const { isAbsolute, dirname, join } = platform === "win32" ? win32 : posix;
  const report = (
    exists: boolean,
    problem: DataDirReport["problem"],
  ): DataDirReport => ({
    ...location,
    exists,
    problem,
  });
  if (!isAbsolute(location.path)) return report(false, "data-dir-relative");

  const exists = await fileSystem.exists(location.path);
  // A folder that is not there yet will be created in its closest parent that is.
  let closest = location.path;
  while (!(await fileSystem.exists(closest)) && dirname(closest) !== closest) {
    closest = dirname(closest);
  }
  const real = await fileSystem.realPath(closest);
  if (real === null || !(await fileSystem.isDirectory(real))) {
    return report(exists, "data-dir-not-a-folder");
  }
  if (await isInGitRepository(real))
    return report(exists, "data-dir-in-git-repo");
  if (exists && !(await fileSystem.canCreateFileIn(real))) {
    return report(exists, "data-dir-not-writable");
  }
  return report(exists, null);

  async function isInGitRepository(path: string): Promise<boolean> {
    if (await fileSystem.exists(join(path, ".git"))) return true;
    const parent = dirname(path);
    return parent !== path && (await isInGitRepository(parent));
  }
}
```

- [ ] **See these tests pass**: `node --test "src/core/**/*.test.ts"`, 16 tests. `tsc` still asks for the sentences of the new names:
  they come below.

## The adapters

- [ ] **Write the failing test**: `src/adapters/file-system.test.ts`, on real temporary folders

```ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileSystem } from "./file-system.ts";

function folder(t: TestContext): string {
  const path = realpathSync.native(mkdtempSync(join(tmpdir(), "file-system-")));
  t.after(() => {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
  });
  return path;
}

/** Nobody may write in the folder any more. It can still be removed at the end of the test. */
function forbidWriting(path: string): void {
  if (process.platform === "win32") {
    const everyone = "*S-1-1-0"; // Its name changes with the language of Windows.
    execFileSync("icacls", [path, "/deny", `${everyone}:(WD)`]);
  } else {
    chmodSync(path, 0o500);
  }
}

test("a file is created then removed: the folder is left as it was", async (t) => {
  const path = folder(t);
  assert.equal(await fileSystem.canCreateFileIn(path), true);
  assert.deepEqual(readdirSync(path), []);
});

test("a folder where writing is forbidden is seen", async (t) => {
  const path = folder(t);
  forbidWriting(path);
  assert.equal(await fileSystem.canCreateFileIn(path), false);
});

test("a link is resolved, and one that leads nowhere exists without a real path", async (t) => {
  const path = folder(t);
  const target = join(path, "target");
  const link = join(path, "link");
  mkdirSync(target);
  symlinkSync(target, link, "junction"); // Windows asks no privilege for a junction.
  assert.equal(await fileSystem.realPath(link), target);
  rmSync(target, { recursive: true });
  assert.equal(await fileSystem.realPath(link), null);
  assert.equal(await fileSystem.exists(link), true);
});

test("files, folders and what is missing are told apart", async (t) => {
  const path = folder(t);
  const file = join(path, "file");
  writeFileSync(file, "");
  assert.equal(await fileSystem.isDirectory(path), true);
  assert.equal(await fileSystem.isDirectory(file), false);
  assert.equal(await fileSystem.exists(join(path, "absent")), false);
  assert.equal(await fileSystem.realPath(join(path, "absent")), null);
  assert.equal(await fileSystem.exists(join(file, "below")), false);
});
```

- [ ] **See it fail**: `node --test "src/adapters/*.test.ts"`.

- [ ] **Write the code**

`src/adapters/environment.ts`:

```ts
import { homedir } from "node:os";
import type { Environment } from "../core/data-dir/ports.ts";

export function readEnvironment(): Environment {
  return {
    platform: process.platform,
    homeDir: homedir(),
    variables: process.env,
  };
}
```

`src/adapters/file-system.ts`:

```ts
import { randomUUID } from "node:crypto";
import { lstat, open, realpath, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FileSystem } from "../core/data-dir/ports.ts";

export const fileSystem: FileSystem = {
  exists: (path) =>
    orElse(
      ["ENOENT", "ENOTDIR"],
      lstat(path).then(() => true),
      false,
    ),
  realPath: (path) => orElse(["ENOENT", "ENOTDIR"], realpath(path), null),
  isDirectory: async (path) => (await stat(path)).isDirectory(),
  canCreateFileIn: (path) =>
    orElse(["EACCES", "EPERM", "EROFS"], createThenRemove(path), false),
};

async function createThenRemove(folder: string): Promise<true> {
  const path = join(folder, `.dev-job-hunt-${randomUUID()}.tmp`);
  const file = await open(path, "wx"); // Never opens a file that is already there.
  try {
    await file.close();
  } finally {
    await rm(path, { force: true });
  }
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

- [ ] **See these tests pass**: `node --test "src/adapters/*.test.ts"`, 4 tests.

## The command `doctor`

- [ ] **Write the failing tests**

`src/cli/run.test.ts` becomes:

```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run, type Ports } from "./run.ts";

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(dataDir: string, existing: readonly string[] = []): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    environment: {
      platform: "linux",
      homeDir: "/home/example",
      variables: { DEV_JOB_HUNT_DATA_DIR: dataDir },
    },
    fileSystem: {
      exists: (path) => Promise.resolve(exists(path)),
      realPath: (path) => Promise.resolve(exists(path) ? path : null),
      isDirectory: (path) => Promise.resolve(!path.endsWith("file")),
      canCreateFileIn: (path) =>
        Promise.resolve(!path.endsWith("read-only")),
    },
  };
}

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
  readonly ports?: Ports;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios: Record<Exclude<ErrorName, "unexpected">, Scenario> = {
  "command-unknown": { args: ["fly"], exitCode: exitCodes.usage },
  "arguments-invalid": {
    args: ["doctor", "--color"],
    exitCode: exitCodes.usage,
  },
  "data-dir-relative": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("data"),
  },
  "data-dir-in-git-repo": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/repository/data", ["/repository", "/repository/.git"]),
  },
  "data-dir-not-a-folder": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/file", ["/file"]),
  },
  "data-dir-not-writable": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/read-only", ["/read-only"]),
  },
};

for (const [name, { args, exitCode, ports = machine("") }] of Object.entries(
  scenarios,
)) {
  test(`${name}: exit code ${String(exitCode)}, in text and in JSON`, async () => {
    const text = await run(args, ports);
    assert.equal(text.exitCode, exitCode);
    assert.notEqual(text.stdout + text.stderr, "");

    const json = await run([...args, "--json"], ports);
    assert.equal(json.exitCode, exitCode);
    const { schema, ok, errors } = JSON.parse(json.stdout) as Record<
      string,
      unknown
    >;
    assert.deepEqual(
      { schema, ok, errors },
      { schema: 1, ok: false, errors: [name] },
    );
    assert.equal(json.stderr, "");
  });
}

test("a usage error leaves the standard output empty", async () => {
  assert.equal((await run(["fly"], machine(""))).stdout, "");
});

test("a missing command is refused, and so is an argument too many", async () => {
  assert.equal((await run([], machine(""))).exitCode, exitCodes.usage);
  assert.equal(
    (await run(["doctor", "again"], machine(""))).exitCode,
    exitCodes.usage,
  );
});

test("--help --json holds the help in the JSON", async () => {
  const { exitCode, stdout } = await run(["--help", "--json"], machine(""));
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Usage/);
});

test("doctor shows the folder, where it comes from, and that all is ready", async () => {
  const ports = machine("/data", ["/data"]);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nEverything is ready\.\n$/,
  );

  assert.deepEqual(
    JSON.parse((await run(["doctor", "--json"], ports)).stdout),
    {
      schema: 1,
      ok: true,
      errors: [],
      dataDir: { path: "/data", source: "variable", exists: true },
    },
  );
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
  const page = readFileSync(
    new URL("../../docs/CLI.md", import.meta.url),
    "utf8",
  );
  const firstCells = [...page.matchAll(/^\| `([^`]+)`/gm)].map(
    ([, cell]) => cell,
  );
  const expected = [...Object.values(exitCodes).map(String), ...errorNames];
  assert.deepEqual(firstCells.toSorted(), expected.toSorted());
});
```

`src/cli/main.test.ts` gains three imports and a test:

```diff
--- a/src/cli/main.test.ts
+++ b/src/cli/main.test.ts
@@ -1,5 +1,8 @@
 import assert from "node:assert/strict";
 import { spawnSync } from "node:child_process";
+import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
+import { tmpdir } from "node:os";
+import { join } from "node:path";
 import { test } from "node:test";
 import { fileURLToPath } from "node:url";
 
@@ -75,3 +78,18 @@
   const { stderr } = start(["--help"], { broken: true, env });
   assert.equal(stderr, "Unexpected error (Error, EIO).\n");
 });
+
+test("doctor refuses a real folder in a git repository, and does not create it", (t) => {
+  const repository = mkdtempSync(join(tmpdir(), "doctor-"));
+  t.after(() => {
+    rmSync(repository, { recursive: true, force: true });
+  });
+  mkdirSync(join(repository, ".git"));
+  const dataDir = join(repository, "data");
+  const { status, stdout } = start(["doctor"], {
+    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
+  });
+  assert.equal(status, 20);
+  assert.match(stdout, /git repository/);
+  assert.equal(existsSync(dataDir), false);
+});
```

- [ ] **See them fail**: `node --test "src/cli/*.test.ts"`. `doctor` is still an unknown command, and `docs/CLI.md` does not know the
  new names.

- [ ] **Write the code**

`src/messages/fr.ts` becomes:

```ts
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Unexpected error",
  "command-unknown": "Unknown command.",
  "arguments-invalid": "Unknown option or argument.",
  "data-dir-relative": "The path of the data folder must be absolute.",
  "data-dir-in-git-repo":
    "The data folder is in a git repository, once its links are resolved: it could be published.",
  "data-dir-not-a-folder":
    "The data folder is a file, or a link that leads nowhere.",
  "data-dir-not-writable": "The data folder cannot be written.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Commands:
  doctor    says whether the tool is ready, and where your data lives

Options:
  --json    writes the result as JSON
  --help    shows this help`;

export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
  const origin =
    source === "variable"
      ? "the variable DEV_JOB_HUNT_DATA_DIR"
      : "the folder of the system";
  const state = exists ? "exists" : "will be created at the first write";
  return [
    `Data folder: ${path}`,
    `Chosen by: ${origin}`,
    ...(problem === null
      ? [`State: ${state}`, "Everything is ready."]
      : [`Problem: ${errorMessages[problem]}`]),
  ].join("\n");
}
```

`src/cli/run.ts` becomes:

```ts
import { parseArgs } from "node:util";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { ErrorName } from "../core/error-names.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/fr.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

/** What the commands need of the outside world. main.ts gives the real one, a test an invented one. */
export interface Ports {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
}

export async function run(
  args: readonly string[],
  ports: Ports,
): Promise<Outcome> {
  const json = asksForJson(args);
  const parsed = parse(args);
  if (parsed === null) return usageError("arguments-invalid", json);
  if (parsed.values.help === true) {
    return {
      exitCode: exitCodes.ok,
      stdout: json ? toJson([], { help }) : `${help}\n`,
      stderr: "",
    };
  }
  const [command, ...rest] = parsed.positionals;
  if (command !== "doctor") return usageError("command-unknown", json);
  if (rest.length > 0) return usageError("arguments-invalid", json);
  return await doctor(json, ports);
}

async function doctor(
  json: boolean,
  { environment, fileSystem }: Ports,
): Promise<Outcome> {
  const location = locateDataDir(environment);
  const report = await checkDataDir(location, environment.platform, fileSystem);
  const { problem, ...dataDir } = report;
  return {
    exitCode: problem === null ? exitCodes.ok : exitCodes.problemFound,
    stdout: json
      ? toJson(problem === null ? [] : [problem], { dataDir })
      : `${doctorReport(report)}\n`,
    stderr: "",
  };
}

/** Read apart from the other arguments: a wrong option must not turn the JSON off. */
export function asksForJson(args: readonly string[]): boolean {
  return args.includes("--json");
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      options: { json: { type: "boolean" }, help: { type: "boolean" } },
    });
  } catch (error) {
    if (isParseArgsError(error)) return null;
    throw error;
  }
}

function isParseArgsError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("ERR_PARSE_ARGS_")
  );
}

function usageError(name: ErrorName, json: boolean): Outcome {
  return {
    exitCode: exitCodes.usage,
    stdout: json ? toJson([name]) : "",
    stderr: json ? "" : `${errorMessages[name]}\n${seeHelp}\n`,
  };
}
```

`src/cli/main.ts` becomes:

```ts
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);

async function outcomeOf(): Promise<Outcome> {
  try {
    return await run(args, { environment: readEnvironment(), fileSystem });
  } catch (error) {
    return describeUnexpected(error, {
      json: asksForJson(args),
      wholeError: showsWholeErrors(process.env),
    });
  }
}

const outcome = await outcomeOf();
process.stdout.write(outcome.stdout);
process.stderr.write(outcome.stderr);
// Not process.exit(), which can cut the output short.
process.exitCode = outcome.exitCode;
```

`docs/CLI.md` becomes:

````md
# The command line

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.

This page is the only place that describes the exit codes and the names of errors. A test compares it with the code.

## Exit codes

One code for each family. The exact cause is in the JSON.

| Code | Meaning                              |
| ---- | ------------------------------------ |
| `0`  | all is well                          |
| `1`  | unexpected error                     |
| `2`  | a command or an option written wrong |
| `20` | the command found a problem          |

Node keeps 1 and most codes from 3 to 14 for itself: those of the project start at 20.

## The JSON

With `--json`, the standard output only holds JSON, on one line:

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` changes when a field disappears or changes its meaning. A field that is added does not change it.
- `errors` holds names of the list below. It is empty when `ok` is `true`.

`doctor` adds `dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
do not publish this output.

## Names of errors

| Name                    | Code | When                                                           |
| ----------------------- | ---- | -------------------------------------------------------------- |
| `unexpected`            | `1`  | an error that the program did not expect                       |
| `command-unknown`       | `2`  | the command does not exist, or it is missing                   |
| `arguments-invalid`     | `2`  | an option or an argument is not recognized                     |
| `data-dir-relative`     | `20` | the path of the data folder is not absolute                    |
| `data-dir-in-git-repo`  | `20` | the folder is in a git repository, once its links are resolved |
| `data-dir-not-a-folder` | `20` | this path is a file, or a link that leads nowhere              |
| `data-dir-not-writable` | `20` | the folder exists, but it cannot be written                    |

## The data folder

| System  | Folder                                                                 |
| ------- | ---------------------------------------------------------------------- |
| Windows | `%APPDATA%\dev-job-hunt`                                               |
| Linux   | `$XDG_DATA_HOME/dev-job-hunt`, otherwise `~/.local/share/dev-job-hunt` |
| macOS   | `~/Library/Application Support/dev-job-hunt`                           |

The variable `DEV_JOB_HUNT_DATA_DIR` chooses another one, by an absolute path. When it is empty, it does not count.

On Windows, a program started from some applications sees a private copy of `%APPDATA%`. If your data seems to be missing, compare
with what `doctor` shows in a terminal, and choose a folder with the variable.

## Seeing the whole of an unexpected error

The program only shows the type and the system code of an unexpected error: its message often holds a path, so a name. With the
variable `DEV_JOB_HUNT_DEBUG=1`, it also shows the message and the stack, on the error output. The JSON never holds them, and the
variable is ignored in CI, where the logs are public.
````

- [ ] **See the tests pass**: `pnpm run check`. The 66 tests pass, 38 of them in `src`, and the other checks are clean.

- [ ] **Commit**

```
git add src docs/CLI.md
```

```
git commit -m "Say where the user's data lives, and whether it can"
```
