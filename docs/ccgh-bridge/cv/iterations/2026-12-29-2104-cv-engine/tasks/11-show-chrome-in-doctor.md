---
title: Show Chrome in doctor
order: 11
issue: 43
github:
  state: closed
  pr: 54
  merged_at: 2026-12-30T17:11:41Z
  synced_at: 2026-12-30T19:40:46.970Z
---

# Show Chrome in doctor

`doctor` says whether the tool is ready: it now has to open Google Chrome, and shows its version. It also shows what a preview or an export
that was cut has left in the data folder, and never deletes it: only the person knows whether another export is running.

**Files**

- Create: `src/core/cv/leftovers.ts`
- Modify: `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts`, `src/core/cv/data-paths.ts`, `src/messages/en.ts`,
  `src/cli/run.ts`, `docs/CLI.md`
- Test: `src/core/cv/leftovers.test.ts`, `src/adapters/disk.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `OpenBrowser`; `checkDataDir(location, platform, fileSystem)`; `dataPaths(folder, platform)`; the files and folders that
  `Disk.prepareFile` and `Disk.prepareFolder` write, whose names start with `.prepared-`.
- Produces:
  - `findLeftovers(store): Promise<string[]>`, the paths
  - `Disk.readNames(folder): Promise<readonly string[]>`, and `preparedPrefix`
  - `browser` and `leftovers` in the JSON of `doctor`

- [ ] **Write the failing test**

Create `src/core/cv/leftovers.test.ts`:

```ts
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
```

In `src/testing/memory-disk.ts`, replace:

```ts
    createFile: (path, content) => {
```

with:

```ts
    readNames: (path) => {
      const names = [...files.keys()]
        .filter((it) => it.startsWith(`${path}/`))
        .map((it) => it.slice(path.length + 1).split("/")[0] ?? "");
      return Promise.resolve([...new Set(names)]);
    },
    createFile: (path, content) => {
```

In `src/adapters/disk.test.ts`, add at the end:

```ts
test("the names of a folder are read, hidden ones included", async (t) => {
  const path = folder(t);
  await disk.createFile(join(path, ".prepared-1", "a.txt"), "");
  await disk.createFile(join(path, "web.pdf"), "");
  assert.deepEqual(await disk.readNames(path), [".prepared-1", "web.pdf"]);
  assert.deepEqual(await disk.readNames(join(path, "absent")), []);
});
```

In `src/cli/run.test.ts`, replace:

```ts
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nEverything is ready\.\n$/,
```

with:

```ts
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nGoogle Chrome: 1\.2\.3\nEverything is ready\.\n$/,
```

In `src/cli/run.test.ts`, replace:

```ts
      dataDir: { path: "/data", source: "variable", exists: true },
    },
  );
});
```

with:

```ts
      dataDir: { path: "/data", source: "variable", exists: true },
      browser: { name: "chrome", version: "1.2.3" },
      leftovers: [],
    },
  );
});

test("doctor closes the browser it opened", async () => {
  const log: string[] = [];
  const openBrowser = inventedBrowser({ log });
  await run(["doctor"], machineWith({}, { openBrowser }));
  assert.deepEqual(log, ["close"]);
});

test("doctor shows every problem, and not only the first one", async () => {
  const openBrowser = () => Promise.resolve(null);
  const ports = { ...machine("data"), openBrowser };
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.problemFound);
  assert.match(text.stdout, /must be absolute/);
  assert.match(text.stdout, /Google Chrome is not installed/);
  assert.doesNotMatch(text.stdout, /ready/);

  const json = await run(["doctor", "--json"], ports);
  const { errors, browser } = JSON.parse(json.stdout) as Record<
    string,
    unknown
  >;
  assert.deepEqual(errors, ["data-dir-relative", "browser-not-found"]);
  assert.equal(browser, null);
});

test("doctor shows what an export that was cut has left, and leaves it there", async () => {
  const path = "/data/exports/.prepared-1";
  const disk = memoryDisk({ [`${path}/a.pdf`]: "" });
  const ports = machineWith({}, { disk });
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.ok(text.stdout.includes(`  ${path}\n`));
  const json = await run(["doctor", "--json"], ports);
  assert.deepEqual(
    (JSON.parse(json.stdout) as { leftovers: unknown }).leftovers,
    [path],
  );
  assert.ok(disk.files.has(`${path}/a.pdf`));
});
```

In `src/cli/main.test.ts`, add at the end:

```ts
test("doctor shows the version of the real Chrome", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "doctor-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const { status, stdout, stderr } = start(["doctor"], {
    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
  });
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /^Google Chrome: \d+\.[\d.]+$/m);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/leftovers.test.ts src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
```

Expected: `leftovers.test.ts` fails with `ERR_MODULE_NOT_FOUND`, `disk.readNames` is not a function, and `doctor` does not speak of Chrome.

- [ ] **Write the implementation**

In `src/core/disk.ts`, replace:

```ts
/** What the core asks of the disk to keep somebody's data. The folders that miss are created. */
```

with:

```ts
/** How the name of what waits for its place starts. A program that is cut leaves it behind. */
export const preparedPrefix = ".prepared-";

/** What the core asks of the disk to keep somebody's data. The folders that miss are created. */
```

In `src/core/disk.ts`, replace:

```ts
  /** Never replaces a file: false when there is one already. */
```

with:

```ts
  /** The names in a folder, in their order. None when it does not exist. */
  readonly readNames: (path: string) => Promise<readonly string[]>;
  /** Never replaces a file: false when there is one already. */
```

In `src/adapters/disk.ts`, replace:

```ts
  createFile: (path, content) =>
```

with:

```ts
  readNames: async (path) =>
    (await orElse(["ENOENT"], readdir(path), [])).toSorted(),
  createFile: (path, content) =>
```

In `src/adapters/disk.ts`, replace:

```ts
  const prepared = join(dirname(path), `.prepared-${randomUUID()}`);
```

with:

```ts
  const prepared = join(dirname(path), preparedPrefix + randomUUID());
```

In `src/adapters/disk.ts`, replace:

```ts
  const prepared = join(parent, `.prepared-${randomUUID()}`);
```

with:

```ts
  const prepared = join(parent, preparedPrefix + randomUUID());
```

In `src/adapters/disk.ts`, replace:

```ts
import type { Disk, PreparedFile, PreparedFolder } from "../core/disk.ts";
```

with:

```ts
import {
  preparedPrefix,
  type Disk,
  type PreparedFile,
  type PreparedFolder,
} from "../core/disk.ts";
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly preview: (name: string) => string;
```

with:

```ts
  readonly previews: string;
  /** Whatever the folder of the previews holds. */
  readonly previewed: (file: string) => string;
  readonly preview: (name: string) => string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    preview: (name) => join(folder, "previews", `${name}.pdf`),
```

with:

```ts
    previews: join(folder, "previews"),
    previewed: (file) => join(folder, "previews", file),
    preview: (name) => join(folder, "previews", `${name}.pdf`),
```

Create `src/core/cv/leftovers.ts`:

```ts
import { preparedPrefix } from "../disk.ts";
import type { CvStore } from "./load-cv.ts";

/** What an export or a preview that was cut, or that is running, has in the data folder. */
export async function findLeftovers({
  disk,
  paths,
}: CvStore): Promise<string[]> {
  const inExports = await disk.readNames(paths.exports);
  const inPreviews = await disk.readNames(paths.previews);
  const isLeft = (name: string) => name.startsWith(preparedPrefix);
  return [
    ...inExports.filter(isLeft).map((name) => paths.exported(name)),
    ...inPreviews.filter(isLeft).map((name) => paths.previewed(name)),
  ];
}
```

In `src/messages/en.ts`, replace:

```ts
export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
```

with:

```ts
export interface DoctorReport {
  readonly dataDir: DataDirReport;
  readonly browserVersion: string | null;
  readonly leftovers: readonly string[];
}

export function doctorReport({
  dataDir: { path, source, exists, problem },
  browserVersion,
  leftovers,
}: DoctorReport): string {
```

In `src/messages/en.ts`, replace:

```ts
    ...(problem === null
      ? [`State: ${state}`, "Everything is ready."]
      : [`Problem: ${errorMessages[problem]}`]),
  ].join("\n");
```

with:

```ts
    problem === null
      ? `State: ${state}`
      : `Problem: ${errorMessages[problem]}`,
    browserVersion === null
      ? `Problem: ${errorMessages["browser-not-found"]}`
      : `Google Chrome: ${browserVersion}`,
    ...(leftovers.length === 0
      ? []
      : [
          "Left by an export or a preview that was cut. Delete it if none is running:",
          ...leftovers.map((it) => `  ${it}`),
        ]),
    ...(problem === null && browserVersion !== null
      ? ["Everything is ready."]
      : []),
  ].join("\n");
```

In `src/cli/run.ts`, replace:

```ts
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
```

with:

```ts
  { environment, fileSystem, disk, openBrowser }: Ports,
): Promise<Outcome> {
  const { platform } = environment;
  const location = locateDataDir(environment);
  const report = await checkDataDir(location, platform, fileSystem);
  const { problem, ...dataDir } = report;
  const paths = dataPaths(location.path, platform);
  // Nothing is looked for in a folder that must not be used.
  const leftovers = problem === null ? await findLeftovers({ disk, paths }) : [];
  const browserVersion = await versionOf(openBrowser);
  const errors: ErrorName[] = [
    ...(problem === null ? [] : [problem]),
    ...(browserVersion === null ? (["browser-not-found"] as const) : []),
  ];
  const browser =
    browserVersion === null
      ? null
      : { name: "chrome", version: browserVersion };
  return {
    exitCode: errors.length === 0 ? exitCodes.ok : exitCodes.problemFound,
    stdout: json
      ? toJson(errors, { dataDir, browser, leftovers })
      : `${doctorReport({ dataDir: report, browserVersion, leftovers })}\n`,
    stderr: "",
  };
}

/** Opens the browser for real: one that cannot start would not make a PDF either. */
async function versionOf(openBrowser: OpenBrowser): Promise<string | null> {
  const browser = await openBrowser();
  await browser?.close();
  return browser?.version ?? null;
}
```

In `src/cli/run.ts`, replace:

```ts
import { parseArgs } from "node:util";
```

with:

```ts
import { parseArgs } from "node:util";
import type { OpenBrowser } from "../core/browser.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { findLeftovers } from "../core/cv/leftovers.ts";
```

In `docs/CLI.md`, replace:

```md
`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.
```

with:

```md
`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it. It opens Google
Chrome and shows its version. It also shows what an export or a preview that was cut has left in this folder, whose name starts with
`.prepared-`: it is yours to delete, once no other export is running.
```

In `docs/CLI.md`, replace:

```md
`doctor` adds `dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
```

with:

```md
`doctor` adds `browser`, with its `name` and its `version`, or `null`, `leftovers`, the paths of what was left by a cut, and
`dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/leftovers.test.ts src/adapters/disk.test.ts src/cli/run.test.ts src/cli/main.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md
```

```
git commit -m "Show Chrome in doctor"
```
