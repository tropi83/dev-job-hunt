---
title: List the applications
order: 2
issue: 81
github:
  state: closed
  pr: 85
  merged_at: 2027-01-01T15:16:38Z
  synced_at: 2027-01-01T15:39:55.818Z
---

# List the applications

`application list` shows each application of the data folder and where it stands, the latest change first. It is how a person follows what they
sent, and how a skill knows which offers were already answered. An application that cannot be read is shown with its problem, and does not
hide the others.

**Files**

- Create: `src/core/jobs/list-applications.ts`, `src/cli/data-folder.ts`, `src/cli/applications.ts`
- Modify: `src/core/jobs/application.ts`, `src/core/cv/data-paths.ts`, `src/cli/cv.ts`, `src/cli/run.ts`, `src/messages/en.ts`, `docs/CLI.md`
- Test: `src/core/jobs/list-applications.test.ts`, `src/cli/run.test.ts`

**Interfaces**

- Consumes, from `src/core/jobs/application.ts`: `Application`, `ApplicationProblem` and `loadApplication(name, store)`. From
  `src/testing/application.ts`: `exampleApplication`.
- Produces, in `src/core/jobs/list-applications.ts`: `listApplications(store: CvStore): Promise<ApplicationList>`, where `ApplicationList` is
  `{ applications: ListedApplication[]; problems: BrokenApplication[] }`.
- Produces, in `src/core/jobs/application.ts`: `lastStep(steps)`, the one that says where an application stands.
- Produces, in `src/cli/data-folder.ts`: `inDataFolder(ports, json, use): Promise<Outcome>`, which refuses a data folder that must not be used
  before `use` receives its paths.

- [ ] **Write the failing test**

Create `src/core/jobs/list-applications.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { listApplications } from "./list-applications.ts";

const paths = dataPaths("/data", "linux");
const { cv, offer, steps } = exampleApplication;

const write = (changes: object = {}) =>
  JSON.stringify({ ...exampleApplication, ...changes });

test("without an application, the list is empty", async () => {
  assert.deepEqual(await listApplications({ disk: memoryDisk(), paths }), {
    applications: [],
    problems: [],
  });
});

test("the application that changed last comes first, without its changes of the CV", async () => {
  const sent = [...steps, { on: "2027-01-08", state: "sent" }];
  const disk = memoryDisk({
    "/data/applications/first/application.json": write(),
    "/data/applications/second/application.json": write({ steps: sent }),
  });
  assert.deepEqual(await listApplications({ disk, paths }), {
    applications: [
      { name: "second", cv, offer, steps: sent },
      { name: "first", cv, offer, steps },
    ],
    problems: [],
  });
});

test("what cannot be read is shown with its problem, and hides nothing", async () => {
  const disk = memoryDisk({
    "/data/applications/My offers/application.json": write(),
    "/data/applications/broken/application.json": "{",
    "/data/applications/good/application.json": write(),
    "/data/applications/only-an-offer/offer.md": "An offer",
    "/data/applications/wrong/application.json": write({ steps: [] }),
  });
  const { applications, problems } = await listApplications({ disk, paths });
  assert.deepEqual(
    applications.map(({ name }) => name),
    ["good"],
  );
  assert.deepEqual(problems, [
    { application: "My offers", error: "application-name-invalid" },
    { application: "broken", error: "application-unreadable" },
    { application: "only-an-offer", error: "application-not-found" },
    { application: "wrong", error: "application-invalid", fields: ["steps"] },
  ]);
});

test("a file that a system or a person left among the folders is not an application", async () => {
  const disk = memoryDisk({
    "/data/applications/.DS_Store": "",
    "/data/applications/desktop.ini": "",
    "/data/applications/notes.txt": "",
  });
  const { applications, problems } = await listApplications({ disk, paths });
  assert.deepEqual([...applications, ...problems], []);
});
```

In `src/cli/run.test.ts`, replace:

```ts
test("a skill that is refused is shown by its path, and never by its name", async () => {
```

with:

```ts
test("application list shows where each application stands", async () => {
  const ports = machineWithApplication(application());
  const text = await run(["application", "list"], ports);
  assert.deepEqual(text, {
    exitCode: exitCodes.ok,
    stdout:
      "2027-01-04  prepared   workshop: Full stack developer, Fictional Workshop\n",
    stderr: "",
  });

  const { cv, offer, steps } = exampleApplication;
  const json = await run(["application", "list", "--json"], ports);
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: true, errors: [] },
    applications: [{ name: "workshop", cv, offer, steps }],
    problems: [],
  });
});

test("application list says that there is none yet", async () => {
  const text = await run(["application", "list"], machineWith({}));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.equal(text.stdout, "No application yet.\n");
});

test("application list shows what it cannot read, and ends with the code of a problem", async () => {
  const ports = machineWithApplication(application({ steps: [] }));
  const text = await run(["application", "list"], ports);
  assert.equal(text.exitCode, exitCodes.problemFound);
  assert.equal(text.stdout, "");
  assert.match(text.stderr, /^workshop: Some fields.*\n {2}steps\n$/);

  const json = await run(["application", "list", "--json"], ports);
  assert.equal(json.exitCode, exitCodes.problemFound);
  assert.equal(json.stderr, "");
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: false, errors: ["application-invalid"] },
    applications: [],
    problems: [
      {
        application: "workshop",
        error: "application-invalid",
        fields: ["steps"],
      },
    ],
  });
});

test("application list looks for nothing in a folder that must not be used", async () => {
  const { exitCode, stderr } = await run(
    ["application", "list"],
    machine("data"),
  );
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /must be absolute/);
});

test("a skill that is refused is shown by its path, and never by its name", async () => {
```

In `src/cli/run.test.ts`, replace:

```ts
    [["application", "export"], "arguments-invalid"],
```

with:

```ts
    [["application", "export"], "arguments-invalid"],
    [["application", "list", "workshop"], "arguments-invalid"],
    [["application", "list", "--from", "web"], "arguments-invalid"],
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/list-applications.test.ts src/cli/run.test.ts
```

Expected: the first file fails, because its module does not exist. In `src/cli/run.test.ts`, the four tests of `application list` and the one of the wrong
commands fail, because the command is unknown.

- [ ] **Write the implementation**

Create `src/core/jobs/list-applications.ts`:

```ts
import type { CvStore } from "../cv/load-cv.ts";
import {
  lastStep,
  loadApplication,
  type Application,
  type ApplicationProblem,
} from "./application.ts";

export interface ListedApplication extends Pick<
  Application,
  "cv" | "offer" | "steps"
> {
  readonly name: string;
}

export interface BrokenApplication {
  readonly application: string;
  readonly error: ApplicationProblem["name"];
  readonly fields?: readonly string[];
}

export interface ApplicationList {
  readonly applications: readonly ListedApplication[];
  readonly problems: readonly BrokenApplication[];
}

/** Every application, the latest change first. One that cannot be read hides no other. */
export async function listApplications(
  store: CvStore,
): Promise<ApplicationList> {
  const applications: ListedApplication[] = [];
  const problems: BrokenApplication[] = [];
  for (const name of await store.disk.readNames(store.paths.applications)) {
    // No folder of an application has a dot in its name: this is a file, often one of the system.
    if (name.includes(".")) continue;
    const loaded = await loadApplication(name, store);
    if (loaded.ok) {
      const { cv, offer, steps } = loaded.value;
      applications.push({ name, cv, offer, steps });
    } else {
      const { name: error, ...details } = loaded.problem;
      problems.push({ application: name, error, ...details });
    }
  }
  const date = ({ steps }: ListedApplication) => lastStep(steps).on;
  applications.sort((a, b) => date(b).localeCompare(date(a)));
  return { applications, problems };
}
```

Create `src/cli/data-folder.ts`:

```ts
import { dataPaths, type DataPaths } from "../core/cv/data-paths.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import { errorMessages } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Runs `use` once the data folder is known to be ready. Before, nothing in it is read nor written. */
export async function inDataFolder(
  { environment, fileSystem }: Ports,
  json: boolean,
  use: (paths: DataPaths) => Promise<Outcome>,
): Promise<Outcome> {
  const { platform } = environment;
  const location = locateDataDir(environment);
  const { problem } = await checkDataDir(location, platform, fileSystem);
  if (problem === null) return await use(dataPaths(location.path, platform));
  return {
    exitCode: exitCodes.problemFound,
    stdout: json ? toJson([problem]) : "",
    stderr: json ? "" : `${errorMessages[problem]}\n`,
  };
}
```

Create `src/cli/applications.ts`:

```ts
import { listApplications } from "../core/jobs/list-applications.ts";
import { applicationLines, brokenApplicationLines } from "../messages/en.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export async function runList(json: boolean, ports: Ports): Promise<Outcome> {
  return await inDataFolder(ports, json, async (paths) => {
    const list = await listApplications({ disk: ports.disk, paths });
    const errors = [...new Set(list.problems.map(({ error }) => error))];
    const isBroken = errors.length > 0;
    return {
      exitCode: isBroken ? exitCodes.problemFound : exitCodes.ok,
      stdout: json ? toJson(errors, list) : applicationLines(list),
      stderr: json ? "" : brokenApplicationLines(list),
    };
  });
}
```

In `src/core/jobs/application.ts`, replace:

```ts
export type Changes = Application["changes"];
```

with:

```ts
export type Changes = Application["changes"];

/** Where the application stands. The format refuses one without a step. */
export function lastStep(steps: Application["steps"]) {
  return steps.reduce((_, step) => step);
}
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  /** The file that describes an application. */
```

with:

```ts
  readonly applications: string;
  /** The file that describes an application. */
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    application: (name) =>
```

with:

```ts
    applications: join(folder, "applications"),
    application: (name) =>
```

In `src/cli/cv.ts`, replace:

```ts
import { dataPaths } from "../core/cv/data-paths.ts";
import { exportCv, type Exporter } from "../core/cv/export-cv.ts";
```

with:

```ts
import { exportCv, type Exporter } from "../core/cv/export-cv.ts";
```

In `src/cli/cv.ts`, replace:

```ts
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import {
```

with:

```ts
import {
```

In `src/cli/cv.ts`, replace:

```ts
import { cvReport, errorMessages, problemReport } from "../messages/en.ts";
```

with:

```ts
import { cvReport, problemReport } from "../messages/en.ts";
import { inDataFolder } from "./data-folder.ts";
```

In `src/cli/cv.ts`, replace:

```ts
  const { environment, fileSystem, ...tools } = ports;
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
  const result = await act(order, { ...tools, paths });
  if (!result.ok) return problemOutcome(result.problem, json);
  const path = result.value;
  return {
    exitCode: exitCodes.ok,
    stdout: json ? toJson([], { path }) : `${cvReport[name](path)}\n`,
    stderr: "",
  };
}
```

with:

```ts
  return await inDataFolder(ports, json, async (paths) => {
    const result = await act(order, { ...ports, paths });
    if (!result.ok) return problemOutcome(result.problem, json);
    const path = result.value;
    return {
      exitCode: exitCodes.ok,
      stdout: json ? toJson([], { path }) : `${cvReport[name](path)}\n`,
      stderr: "",
    };
  });
}
```

In `src/cli/run.ts`, replace:

```ts
import { findCvAction, runCv } from "./cv.ts";
```

with:

```ts
import { runList } from "./applications.ts";
import { findCvAction, runCv } from "./cv.ts";
```

In `src/cli/run.ts`, replace:

```ts
  const [actionName, name, ...others] = rest;
```

with:

```ts
  const [actionName, name, ...others] = rest;
  if (command === "application" && actionName === "list") {
    if (name !== undefined || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await runList(json, ports);
  }
```

In `src/messages/en.ts`, replace:

```ts
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
```

with:

```ts
import { lastStep } from "../core/jobs/application.ts";
import type { ApplicationList } from "../core/jobs/list-applications.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
```

In `src/messages/en.ts`, replace:

```ts
  application preview <name>
```

with:

```ts
  application list   shows where each of your applications stands
  application preview <name>
```

In `src/messages/en.ts`, replace:

```ts
export function problemReport(problem: ApplyingProblem): string {
```

with:

```ts
/** One line for each application that could be read. */
export function applicationLines({
  applications,
  problems,
}: ApplicationList): string {
  if (applications.length === 0 && problems.length === 0) {
    return "No application yet.\n";
  }
  return applications
    .map(({ name, offer, steps }) => {
      const { on, state } = lastStep(steps);
      return `${on}  ${state.padEnd(9)}  ${name}: ${offer.title}, ${offer.company}\n`;
    })
    .join("");
}

/** What is wrong with each of the others. */
export function brokenApplicationLines({ problems }: ApplicationList): string {
  return problems
    .map(({ application, error, fields = [] }) =>
      [
        `${application}: ${errorMessages[error]}\n`,
        ...fields.map((field) => `  ${field}\n`),
      ].join(""),
    )
    .join("");
}

export function problemReport(problem: ApplyingProblem): string {
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts application preview <name> [--json]
```

with:

```md
node src/cli/main.ts application list [--json]
node src/cli/main.ts application preview <name> [--json]
```

In `docs/CLI.md`, replace:

```md
The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
```

with:

```md
`application list` shows each application with its last step, the latest first. One that cannot be read is shown with its problem, and the
others are shown all the same.

The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
```

In `docs/CLI.md`, replace:

```md
The `cv` commands, `application preview` and `application export` add `path`, the one of what they wrote: do not publish it either.
```

with:

```md
`application list` adds `applications`, with the `name`, the `cv`, the `offer` and the `steps` of each one, and `problems`, with the name of
the `application`, its `error`, and its `fields` when there are some. The last step says where an application stands. Any problem gives the
code `20`, even the name of a folder that is not accepted. Do not publish this output: it says where you apply.

The `cv` commands, `application preview` and `application export` add `path`, the one of what they wrote: do not publish it either.
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/jobs/*.test.ts" src/cli/run.test.ts
pnpm run format
git add docs/CLI.md src
pnpm run check
```

Then, for real, in an invented data folder: `application list` with no application, with two, and with a broken one.

- [ ] **Commit**

```
git commit -m "List the applications"
```
