---
title: Open an application by its name
order: 7
issue: 112
github:
  state: closed
  pr: 119
  merged_at: 2027-01-01T21:07:54Z
  synced_at: 2027-01-01T21:23:57.480Z
---

# Open an application by its name

`application edit <name>` opens the page that the tasks before have made. This task connects it to the real files, the real export and the
date of the machine, and says what could not be saved when the command stops. It also tells people about the command: in the help, in the
documents, and in the skill that prepares an application, which now has to read the files again before it changes them.

**Files**

- Create: `src/cli/edit-application.ts`
- Modify: `src/cli/edit.ts`, `src/cli/cv.ts`, `src/cli/run.ts`, `src/messages/en.ts`, `docs/CLI.md`, `docs/ARCHITECTURE.md`, `README.md`,
  `skills/prepare-application/SKILL.md`
- Test: `src/cli/run.test.ts`, `src/cli/main.test.ts`, `src/cli/skills.test.ts`

**Interfaces**

- Consumes, from `src/core/jobs/edit/`: `openApplication`, `openLetter`, `openCvPage`, `applicationCalls`. Each session has `unsaved()`,
  which gives what would lose something of the person. From `src/core/cv/history.ts`: `dayOf(date)`.
- Consumes: `first` of `servePage`, the file that the address opens.
- Produces, in `src/cli/edit.ts`: `serveEditor({ name, theme, first }, open, ports)`, which serves a page until the person stops the command.
- Produces, in `src/cli/edit-application.ts`: `runEditApplication(name, ports)`.
- Produces: the command `application edit <name>`.

- [ ] **Write the failing test**

In `src/cli/run.test.ts`, replace:

```ts
    servePage: async ({ folder, calls }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body) => calls[name]?.(body) ?? assert.fail());
      return {
        address: "http://127.0.0.1:1/#secret",
```

with:

```ts
    servePage: async ({ folder, calls, first = "" }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body) => calls[name]?.(body) ?? assert.fail());
      return {
        address: `http://127.0.0.1:1/${first}#secret`,
```

In `src/cli/run.test.ts`, replace:

```ts
    [["application", "export"], "arguments-invalid"],
```

with:

```ts
    [["application", "export"], "arguments-invalid"],
    [["application", "edit", "workshop"], "arguments-invalid"],
    [["application", "edit"], "arguments-invalid"],
    [["application", "edit", "a", "b"], "arguments-invalid"],
    [["application", "edit", "a", "--from", "web"], "arguments-invalid"],
```

In `src/cli/run.test.ts`, replace:

```ts
test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

with:

```ts
const workshop = "/data/applications/workshop";
const editWorkshop = ["application", "edit", "workshop"];

const writeLabel = (value: string, revision = 0) => ({
  change: { do: "write", field: "basics.label", value },
  revision,
});

/** A machine with the application "workshop", and what somebody does in its editor. */
function machineToEdit(
  use?: (
    ask: (name: string, body?: unknown) => Promise<unknown>,
    ports: Ports,
  ) => unknown,
  said: string[] = [],
  application: object = exampleApplication,
): Ports {
  const ports: Ports = {
    ...machineWithApplication(JSON.stringify(application)),
    editor: editorWith(
      (ask) => use?.((name, body = {}) => ask(name, body), ports),
      said,
    ),
  };
  return ports;
}

test("application edit opens the page of the application, and saves what is changed", async () => {
  const said: string[] = [];
  const ports = machineToEdit(async (ask) => {
    await ask("application/change", writeLabel("Tester"));
    await ask("letter/change", { change: "Dear team", revision: 0 });
  }, said);
  assert.deepEqual(await run(editWorkshop, ports), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  const [address = "", ...after] = said;
  const page = "http://127.0.0.1:1/application.html#secret";
  assert.ok(address.startsWith(`Editing workshop: ${page}\n`));
  assert.deepEqual(after, [`opened ${page}`, "closed"]);
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  assert.match(String(saved), /"label": "Tester"/u);
  const letter = await ports.disk.readText(`${workshop}/letter.txt`);
  assert.equal(letter, "Dear team");
});

test("application edit writes nothing by being opened, even when a file changes meanwhile", async () => {
  const ports = machineToEdit(async (ask, { disk }) => {
    await ask("application/open");
    await ask("letter/open");
    await disk.replaceFile(`${workshop}/letter.txt`, "From Claude");
  });
  const { exitCode } = await run(editWorkshop, ports);
  assert.equal(exitCode, exitCodes.ok);
  const { disk } = ports;
  assert.equal(
    await disk.readText(`${workshop}/application.json`),
    JSON.stringify(exampleApplication),
  );
  assert.equal(await disk.readText(`${workshop}/letter.txt`), "From Claude");
});

test("application edit says each thing that it could not save", async () => {
  const ports = machineToEdit(async (ask, { disk }) => {
    await ask("application/change", writeLabel(""));
    await disk.replaceFile(`${workshop}/letter.txt`, "From Claude");
    await ask("letter/change", { change: "Mine", revision: 0 });
    await ask("open");
    await ask("change", setLabel(""));
  });
  const { exitCode, stdout, stderr } = await run(editWorkshop, ports);
  assert.deepEqual([exitCode, stdout], [exitCodes.problemFound, ""]);
  assert.match(
    stderr,
    /^Some fields of the application.*\n {2}changes\.label/u,
  );
  assert.match(stderr, /^Another program changed.*\n {2}letter\.txt$/mu);
  assert.match(stderr, /^Some fields of the CV.*\n {2}basics\.label$/mu);
  const letter = await ports.disk.readText(`${workshop}/letter.txt`);
  assert.equal(letter, "From Claude");
});

test("an export made from the editor is the one of application export", async () => {
  const filesAfter = async (args: string[], ports: Ports) => {
    await ports.disk.replaceFile(`${workshop}/letter.txt`, "Dear team");
    const outcome = await run(args, ports);
    assert.equal(outcome.exitCode, exitCodes.ok, outcome.stderr);
    const files: [string, unknown][] = [];
    for (const folder of await ports.disk.readNames("/data/exports")) {
      for (const name of ["export.json", "letter.txt"]) {
        const path = `/data/exports/${folder}/${name}`;
        files.push([path, await ports.disk.readText(path)]);
      }
    }
    return files;
  };
  const exported = await filesAfter(
    ["application", "export", "workshop"],
    machineToEdit(),
  );
  assert.equal(exported.length, 2);
  const editor = machineToEdit((ask) => ask("application/export"));
  assert.deepEqual(await filesAfter(editWorkshop, editor), exported);
});

test("an application is sent on the date of the machine, even just after midnight", async () => {
  const ports = machineToEdit(async (ask) => {
    await ask("application/export");
    await ask("application/send");
  });
  const now = () => new Date(2027, 0, 5, 0, 3);
  await run(editWorkshop, { ...ports, now });
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  const { steps } = JSON.parse(String(saved)) as typeof exampleApplication;
  assert.deepEqual(steps.at(-1), { on: "2027-01-05", state: "sent" });
});

test("application edit opens with a skill that the CV does not hold, to remove it", async () => {
  const skills = [{ name: "Tools", keywords: ["Invented", "Git"] }];
  const ports = machineToEdit(
    async (ask) => {
      const change = { do: "leave", group: 0, skill: 0 };
      await ask("application/change", { change, revision: 0 });
    },
    [],
    { ...exampleApplication, changes: { skills } },
  );
  assert.equal((await run(editWorkshop, ports)).exitCode, exitCodes.ok);
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  assert.doesNotMatch(String(saved), /Invented/u);
});

test("application edit opens nothing when something is missing", async () => {
  const said: string[] = [];
  const nobody = () => undefined;
  const wrong: [Ports, RegExp][] = [
    [machineToEdit(nobody, said, {}), /^Some fields of the application/u],
    [
      machineToEdit(nobody, said, { ...exampleApplication, cv: "absent" }),
      /^No CV has this name/u,
    ],
  ];
  const ports = machineToEdit(nobody, said);
  const none = { openBrowser: () => Promise.resolve(null) };
  const without = { ...ports, editor: { ...ports.editor, ...none } };
  wrong.push([without, /^Google Chrome/u]);
  for (const [machine, sentence] of wrong) {
    const { exitCode, stderr } = await run(editWorkshop, machine);
    assert.equal(exitCode, exitCodes.problemFound);
    assert.match(stderr, sentence);
  }
  const absent = await run(["application", "edit", "absent"], ports);
  assert.match(absent.stderr, /^No application has this name/u);
  const { exitCode } = await run(["application", "edit", "My Job"], ports);
  assert.equal(exitCode, exitCodes.usage);
  assert.deepEqual(said, []);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

In `src/cli/main.test.ts`, replace:

```ts
test("cv edit serves the real page until it is stopped", async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-edit-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { ...process.env, DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  const child = spawn(
    process.execPath,
    ["--import", withoutWindow, main, "cv", "edit", "web"],
    { env, stdio: "pipe" },
  );
```

with:

```ts
/** A real editor, in a data folder that holds the CV "web". It opens no window. */
async function openEditor(
  t: TestContext,
  args: string[],
  prepare: (dataDir: string) => void = () => undefined,
) {
  const dataDir = mkdtempSync(join(tmpdir(), "edit-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { ...process.env, DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  prepare(dataDir);
  const child = spawn(
    process.execPath,
    ["--import", withoutWindow, main, ...args],
    { env, stdio: "pipe" },
  );
```

In `src/cli/main.test.ts`, replace:

```ts
  const { origin, hash } = new URL(address);
  assert.match(await (await fetch(origin)).text(), /editor\.js/u);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  const answer = await fetch(`${origin}/change`, {
    method: "POST",
    headers: { "x-secret": hash.slice(1) },
    body: JSON.stringify({ change, revision: 0 }),
  });
  assert.equal(answer.status, 200);
  const cv = readFileSync(join(dataDir, "cvs", "web.json"), "utf8");
  assert.match(cv, /"label": "Tester"/u);

  const ended = new Promise((resolve) => child.on("exit", resolve));
  child.stdin.write("\n");
  assert.equal(await ended, 0, output);
  assert.match(output, /Everything is saved\.\n$/u);
});
```

with:

```ts
  const { origin, pathname, hash } = new URL(address);
  return {
    page: await (await fetch(origin + pathname)).text(),
    ask: async (name: string, body: object) => {
      const answer = await fetch(`${origin}/${name}`, {
        method: "POST",
        headers: { "x-secret": hash.slice(1) },
        body: JSON.stringify(body),
      });
      assert.equal(answer.status, 200);
    },
    read: (...path: string[]) => readFileSync(join(dataDir, ...path), "utf8"),
    stop: async () => {
      const ended = new Promise((resolve) => child.on("exit", resolve));
      child.stdin.write("\n");
      assert.equal(await ended, 0, output);
      assert.match(output, /Everything is saved\.\n$/u);
    },
  };
}

test("cv edit serves the real page until it is stopped", async (t) => {
  const args = ["cv", "edit", "web"];
  const { page, ask, read, stop } = await openEditor(t, args);
  assert.match(page, /editor\.js/u);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  await ask("change", { change, revision: 0 });
  assert.match(read("cvs", "web.json"), /"label": "Tester"/u);
  await stop();
});

test("application edit serves the real page of an application until it is stopped", async (t) => {
  const args = ["application", "edit", "workshop"];
  const folder = ["applications", "workshop"];
  const { page, ask, read, stop } = await openEditor(t, args, (dataDir) => {
    mkdirSync(join(dataDir, ...folder), { recursive: true });
    writeFileSync(
      join(dataDir, ...folder, "application.json"),
      JSON.stringify(exampleApplication),
    );
  });
  assert.match(page, /application\.js/u);
  const change = { do: "write", field: "basics.label", value: "Tester" };
  await ask("application/change", { change, revision: 0 });
  await ask("letter/change", { change: "Dear team", revision: 0 });
  assert.match(read(...folder, "application.json"), /"label": "Tester"/u);
  assert.equal(read(...folder, "letter.txt"), "Dear team");
  await stop();
});
```

In `src/cli/main.test.ts`, replace:

```ts
import { test } from "node:test";
import { fileURLToPath } from "node:url";
```

with:

```ts
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { exampleApplication } from "../testing/application.ts";
```

In `src/cli/skills.test.ts`, add at the end:

```ts
test("an application that exists is read again before it is changed", () => {
  const text = textOf("prepare-application");
  assert.match(text, /`\{\{tool\}\} application edit <name>`/u);
  assert.match(text, /read its files again/u);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/cli/run.test.ts src/cli/main.test.ts src/cli/skills.test.ts
```

Expected: the tests of `application edit` fail, because the command does not exist, and the one of the skill because it does not name it.

- [ ] **Write the implementation**

In `src/messages/en.ts`, replace:

```ts
  application export <name>
                     makes the one to send, and keeps it with the letter
```

with:

```ts
  application export <name>
                     makes the one to send, and keeps it with the letter
  application edit <name>
                     opens both in Google Chrome, to correct them
```

In `src/messages/en.ts`, replace:

```ts
type AnyProblem = ApplyingProblem | EditProblem | ApplicationEditProblem;
```

with:

```ts
export type AnyProblem = ApplyingProblem | EditProblem | ApplicationEditProblem;
```

In `src/cli/cv.ts`, replace:

```ts
import type { EditProblem } from "../core/cv/edit/session.ts";
```

with:

```ts
```

In `src/cli/cv.ts`, replace:

```ts
import { cvReport, problemReport } from "../messages/en.ts";
```

with:

```ts
import { cvReport, problemReport, type AnyProblem } from "../messages/en.ts";
```

In `src/cli/cv.ts`, replace:

```ts
export function problemOutcome(
  problem: ApplyingProblem | EditProblem,
  json: boolean,
): Outcome {
```

with:

```ts
export function problemOutcome(problem: AnyProblem, json: boolean): Outcome {
```

Write `src/cli/edit.ts` again:

```ts
import type { OpenBrowser } from "../core/browser.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer, type Measurer } from "../core/cv/edit/measurer.ts";
import type { Calls, ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exportContent } from "../core/cv/export-cv.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import type { Theme } from "../core/theme/theme.ts";
import {
  allSaved,
  editing,
  editorWords,
  editProblem,
  exportReport,
  pageReport,
  problemReport,
  type AnyProblem,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export interface EditorPorts {
  /** The folder of the page that the tool brings. */
  readonly folder: string;
  readonly servePage: ServePage;
  /** The browser that measures and exports. Ctrl+C does not stop it: the command closes it. */
  readonly openBrowser: OpenBrowser;
  /** Opens an address in the Chrome of the person. */
  readonly openPage: (address: string) => void;
  /** Ends when the person stops the command. */
  readonly untilStopped: () => Promise<void>;
  /** Writes in the terminal at once: the command goes on. */
  readonly say: (text: string) => void;
}

/** Shows a CV in the browser, and saves it there until the person stops the command. */
export async function runEdit(name: string, ports: Ports): Promise<Outcome> {
  return await inDataFolder(ports, false, async (paths) => {
    const store = { ...ports, paths };
    const opened = await openSession(name, store);
    if (!opened.ok) return problemOutcome(opened.problem, false);
    const session = opened.value;
    const theme = await loadThemeOf(session.state().cv, store);
    if (!theme.ok) return problemOutcome(theme.problem, false);

    const { openBrowser } = ports.editor;
    const origin = { name, source: { cv: name }, files: [] };
    const open = (measurer: Measurer) => ({
      calls: editorCalls({
        ...{ session, theme: theme.value, words: editorWords, measurer },
        exportCv: (cv) => exportContent(cv, origin, { ...store, openBrowser }),
        describe: editProblem,
        describePage: pageReport,
        describeExport: exportReport,
      }),
      unsaved: async () => {
        const finished = await session.finished();
        return finished.ok ? [] : [finished.problem];
      },
    });
    return await serveEditor({ name, theme: theme.value }, open, ports);
  });
}

interface Served {
  readonly name: string;
  readonly theme: Theme;
  /** The file of the page that the address opens. */
  readonly first?: string;
}

interface OpenEditor {
  readonly calls: Calls;
  /** What could not be saved, once the page is closed. */
  readonly unsaved: () => Promise<readonly AnyProblem[]>;
}

/** Shows a page until the person stops the command, then says what could not be saved. */
export async function serveEditor(
  { name, theme, ...page }: Served,
  open: (measurer: Measurer) => OpenEditor,
  { editor }: Ports,
): Promise<Outcome> {
  const { folder, servePage, openBrowser, openPage, untilStopped, say } =
    editor;
  const measurer = await openMeasurer(theme, openBrowser);
  if (measurer === null) {
    return problemOutcome({ name: "browser-not-found" }, false);
  }
  const { calls, unsaved } = open(measurer);
  try {
    const server = await servePage({ folder, calls, ...page });
    say(editing(name, server.address));
    openPage(server.address);
    await untilStopped();
    await server.close();
  } finally {
    await measurer.close();
  }
  const problems = await unsaved();
  if (problems.length === 0) {
    return { exitCode: exitCodes.ok, stdout: `${allSaved}\n`, stderr: "" };
  }
  return {
    exitCode: exitCodes.problemFound,
    stdout: "",
    stderr: problems.map((it) => `${problemReport(it)}\n`).join(""),
  };
}
```

Create `src/cli/edit-application.ts`:

```ts
import { editorCalls } from "../core/cv/edit/calls.ts";
import type { Measurer } from "../core/cv/edit/measurer.ts";
import { dayOf } from "../core/cv/history.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import { applicationCalls } from "../core/jobs/edit/calls.ts";
import { openCvPage } from "../core/jobs/edit/cv-page.ts";
import { openLetter } from "../core/jobs/edit/letter.ts";
import { openApplication } from "../core/jobs/edit/session.ts";
import { exportApplication } from "../core/jobs/make-application.ts";
import {
  applicationWords,
  editorWords,
  editProblem,
  exportReport,
  letterReport,
  pageReport,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { serveEditor } from "./edit.ts";
import type { Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Shows an application, its letter and its CV in the browser, until the person stops the command. */
export async function runEditApplication(
  name: string,
  ports: Ports,
): Promise<Outcome> {
  return await inDataFolder(ports, false, async (paths) => {
    const store = { ...ports, paths };
    const opened = await openApplication(name, store);
    if (!opened.ok) return problemOutcome(opened.problem, false);
    const application = opened.value;
    const loaded = await loadThemeOf(application.cv(), store);
    if (!loaded.ok) return problemOutcome(loaded.problem, false);
    const theme = loaded.value;
    const letter = await openLetter(name, store);

    const { openBrowser } = ports.editor;
    const { cv } = application.state().value;
    const open = (measurer: Measurer) => {
      const cvPage = openCvPage(cv, store, (session) =>
        editorCalls({
          ...{ session, theme, words: editorWords, measurer },
          ...{ describe: editProblem, describePage: pageReport },
          describeExport: exportReport,
        }),
      );
      const calls = applicationCalls({
        ...{ application, letter, cvPage, theme, measurer },
        words: applicationWords,
        readOffer: () => ports.disk.readText(paths.offer(name)),
        exportAll: () => exportApplication({ name }, { ...store, openBrowser }),
        today: () => dayOf(ports.now()),
        describe: {
          ...{ problem: editProblem, page: pageReport },
          ...{ export: exportReport, letter: letterReport },
        },
      });
      const unsaved = async () => {
        const problems = [
          await application.unsaved(),
          await letter.unsaved(),
          await cvPage.unsaved(),
        ];
        return problems.filter((it) => it !== null);
      };
      return { calls, unsaved };
    };
    const first = "application.html";
    return await serveEditor({ name, theme, first }, open, ports);
  });
}
```

In `src/cli/run.ts`, replace:

```ts
import { runEdit, type EditorPorts } from "./edit.ts";
```

with:

```ts
import { runEditApplication } from "./edit-application.ts";
import { runEdit, type EditorPorts } from "./edit.ts";
```

In `src/cli/run.ts`, replace:

```ts
  if (command === "cv" && actionName === "edit") {
    const isTooMuch = json || from !== undefined || others.length > 0;
    return name === undefined || isTooMuch
      ? usageError("arguments-invalid", json)
      : await runEdit(name, ports);
  }
```

with:

```ts
  if (
    (command === "cv" || command === "application") &&
    actionName === "edit"
  ) {
    const isTooMuch = json || from !== undefined || others.length > 0;
    if (name === undefined || isTooMuch) {
      return usageError("arguments-invalid", json);
    }
    const edit = command === "cv" ? runEdit : runEditApplication;
    return await edit(name, ports);
  }
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts application export <name> [--json]
```

with:

```md
node src/cli/main.ts application export <name> [--json]
node src/cli/main.ts application edit <name>
```

In `docs/CLI.md`, replace:

```md
`application list` shows each application with its last step, the latest first. One that cannot be read is shown with its problem, and the
```

with:

```md
`application edit` opens an application in your Google Chrome, as `cv edit` does for a CV, with the same keys. It has three tabs: the CV as it
will be sent, the letter, and the offer, which is only read.

- On the sheet, you write the title and the profile. The rest is greyed, because it belongs to your CV: **Open your CV** goes there, and what
  you change there changes all your applications.
- In the panel, you tick the skills of your CV that you want to show, and move them. A skill that your CV does not hold cannot be added.
- The size of the text is the one of this application only: `scale` in its `changes`.
- What differs from your CV is listed, each with a button that takes the one of the CV again. A text that you changed here no longer follows
  your CV.
- **Copy** puts the letter in the clipboard. Undo and Redo act on the tab that is shown.
- **Mark as sent** appears after an export, and writes the date in the application. It sends nothing: you answer the offer yourself.

When you stop it with something that could not be saved, the command says each reason.

`application list` shows each application with its last step, the latest first. One that cannot be read is shown with its problem, and the
```

In `docs/ARCHITECTURE.md`, replace:

```md
| `src/editor/page`   | the page of `cv edit`: JavaScript that the browser runs as it is       | anything but types                                                                     |
```

with:

```md
| `src/editor/page`   | the pages of the editor: JavaScript that the browser runs as it is     | anything but types                                                                     |
```

In `docs/ARCHITECTURE.md`, replace:

```md
- **Something in the editor**: what it does to a CV in `src/core/cv/edit`, where the tests need no browser. The page only shows what the
  program gives, and sends what the person asks. Its texts come from `src/messages`.
```

with:

```md
- **Something in the editor**: what it does to a CV in `src/core/cv/edit`, and to an application in `src/core/jobs/edit`, where the tests need no
  browser. Both save their files with `src/core/cv/edit/file-session.ts`. A page only shows what the program gives, and sends what the person
  asks. Its texts come from `src/messages`.
```

In `README.md`, replace:

```md
your browser, `cv preview` shows its PDF, and `cv export` makes and keeps the one to send. With Claude Code, one skill finds and sorts
offers, and another one adapts a CV to an offer and writes the letter. Next: the applications in the editor, the France Travail API and
the dashboard.
```

with:

```md
your browser, `cv preview` shows its PDF, and `cv export` makes and keeps the one to send. With Claude Code, one skill finds and sorts
offers, and another one adapts a CV to an offer and writes the letter, which you correct with `application edit`. Next: the France Travail
API and the dashboard.
```

In `README.md`, replace:

```md
Run `skills install` again after each update of the tool or of Node, or if you move the tool.
```

with:

````md
To correct an application yourself, its title, its profile, its skills or its letter, open it by its name:

```
node src/cli/main.ts application edit <name>
```

It opens in your browser, as your CV does, with the offer beside it.

Run `skills install` again after each update of the tool or of Node, or if you move the tool.
````

In `skills/prepare-application/SKILL.md`, replace:

```md
Leave out of `changes` what does not have to change. Nothing else of the CV can change: not an experience, not a date.
```

with:

```md
Leave out of `changes` what does not have to change. Nothing else of the CV can change: not an experience, not a date. `scale` is the size of
the text, which the person chooses in the editor: never add it, and never remove it.
```

In `skills/prepare-application/SKILL.md`, replace:

```md
Ask whether all of it is true and suits them. Correct and show it again until they say yes.
```

with:

```md
Ask whether all of it is true and suits them. Correct and show it again until they say yes.

They can also correct it by themselves, in their browser. Give them the command, whole, to run in a terminal of their own, because it runs
until Ctrl+C: `{{tool}} application edit <name>`. Never run it yourself.

They may have changed the application since you wrote it. **Before you change it again, read its files again**, and keep what they wrote.
```

In `skills/prepare-application/SKILL.md`, replace:

```md
When the person says what happened, and never before, add a step at the end of `steps`, with its date: `sent`, `interview`, `accepted`, `refused`, or
```

with:

```md
The editor may have marked the application as sent already: read its file first.

When the person says what happened, and never before, add a step at the end of `steps`, with its date: `sent`, `interview`, `accepted`, `refused`, or
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/cli/*.test.ts"
pnpm run format
git add src docs README.md skills
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Open an application by its name"
```
