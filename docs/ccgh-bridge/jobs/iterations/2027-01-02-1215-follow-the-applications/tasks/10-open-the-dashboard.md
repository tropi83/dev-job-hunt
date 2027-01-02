---
title: Open the dashboard
order: 10
issue: 151
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.004Z
---

# Open the dashboard

Everything is there, and no command shows it yet. This task brings `dashboard`, which opens the table in a window of Google Chrome without
tabs nor address bar, and the pages of the repository that describe it. It runs until Ctrl+C: the next task makes it stop by itself.

**Files**

- Modify: `src/cli/dashboard.ts`, `src/cli/run.ts`, `src/cli/edit.ts`, `src/cli/main.ts`, `src/adapters/open-page.ts`,
  `src/messages/en.ts`, `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md`
- Test: `src/cli/run.test.ts`, `src/cli/main.test.ts`, `src/adapters/open-page.test.ts`

**Interfaces**

- Consumes: `openTable(studio)`, from "Open an application from the table"; `openStudio(paths, ports)` and `endOf(problems)`, from "Open
  several applications in one program".
- Produces: `runDashboard(ports)`; `openWindow(address)` in `EditorPorts` and in `src/adapters/open-page.ts`; `showing(address)` in
  `src/messages/en.ts`.

- [ ] **Write the failing test**

In `src/adapters/open-page.test.ts`, add at the end:

```ts
test("a window of its own has no tab, on each system", () => {
  const shown = `--app=${address}`;
  assert.deepEqual(openingCommand("win32", address, true), [
    "cmd",
    ["/d", "/c", "start", "", "chrome", shown],
  ]);
  assert.deepEqual(openingCommand("darwin", address, true), [
    "open",
    ["-na", "Google Chrome", "--args", shown],
  ]);
  assert.deepEqual(openingCommand("linux", address, true), [
    "google-chrome",
    [shown],
  ]);
});
```

In `src/cli/run.test.ts`, replace:

```ts
  use: (
    ask: (name: string, body: unknown) => Promise<unknown>,
  ) => unknown = () => undefined,
```

with:

```ts
  use: (ask: Ask) => unknown = () => undefined,
```

In `src/cli/run.test.ts`, replace:

```ts
/** An editor without a browser: `use` does what the person would, then it is stopped. */
```

with:

```ts
/** Asks as the page that is opened first, or as the one that has this key. */
type Ask = (name: string, body: unknown, page?: string) => Promise<unknown>;

/** An editor without a browser: `use` does what the person would, then it is stopped. */
```

In `src/cli/run.test.ts`, replace:

```ts
    servePage: async ({ folder, calls, first = "" }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body) => calls[name]?.(body) ?? assert.fail());
```

with:

```ts
    servePage: async ({ folder, calls, callsOf, first = "" }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body, page) => {
        const own = page === undefined ? calls : callsOf?.(page);
        return own?.[name]?.(body) ?? assert.fail(name);
      });
```

In `src/cli/run.test.ts`, replace:

```ts
    openPage: (address) => {
      said.push(`opened ${address}`);
    },
```

with:

```ts
    openPage: (address) => {
      said.push(`opened ${address}`);
    },
    openWindow: (address) => {
      said.push(`window ${address}`);
    },
```

In `src/cli/run.test.ts`, replace:

```ts
    [["doctor", "--from", "web"], "arguments-invalid"],
  ];
```

with:

```ts
    [["doctor", "--from", "web"], "arguments-invalid"],
    [["dashboard"], "arguments-invalid"],
    [["dashboard", "workshop"], "arguments-invalid"],
    [["dashboard", "--from", "web"], "arguments-invalid"],
  ];
```

In `src/cli/run.test.ts`, replace:

```ts
test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

with:

```ts
test("dashboard opens the table in its window, and the application that is chosen", async () => {
  const said: string[] = [];
  const ports = machineWithApplication(application());
  const editor = editorWith(async (ask) => {
    const change = { do: "addStep", state: "sent" };
    await ask("table/change", { name: "workshop", change });
    const body = { kind: "application", name: "workshop" };
    const { key } = (await ask("table/page", body)) as { key: string };
    await ask("application/change", writeLabel("Tester"), key);
  }, said);
  assert.deepEqual(await run(["dashboard"], { ...ports, editor }), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  const [address = "", ...after] = said;
  const page = "http://127.0.0.1:1/dashboard.html#secret";
  assert.ok(address.startsWith(`Your applications: ${page}\n`));
  assert.deepEqual(after, [`window ${page}`, "closed"]);
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  assert.match(String(saved), /"label": "Tester"/u);
  assert.match(String(saved), /"on": "2026-12-30"/u);
});

test("dashboard opens without any application nor CV, and writes nothing", async () => {
  const said: string[] = [];
  const ports = machineWith({}, { editor: editorWith(undefined, said) });
  const before = (ports.disk as ReturnType<typeof memoryDisk>).files.size;
  const { exitCode } = await run(["dashboard"], ports);
  assert.equal(exitCode, exitCodes.ok);
  assert.equal(said.length, 3);
  const { files } = ports.disk as ReturnType<typeof memoryDisk>;
  assert.equal(files.size, before);
});

test("dashboard opens nothing without Chrome or without a right folder", async () => {
  const said: string[] = [];
  const editor = editorWith(undefined, said);
  const none = { openBrowser: () => Promise.resolve(null) };
  const without = machineWith(web(), { editor: { ...editor, ...none } });
  const repository = ["/repository", "/repository/.git"];
  const inside = { ...machine("/repository/data", repository), editor };
  for (const [ports, sentence] of [
    [without, /^Google Chrome/u],
    [inside, /git repository/u],
  ] as const) {
    const { exitCode, stderr } = await run(["dashboard"], ports);
    assert.equal(exitCode, exitCodes.problemFound);
    assert.match(stderr, sentence);
  }
  assert.deepEqual(said, []);
});

test("dashboard opens one browser for a theme, and closes it", async () => {
  const log: string[] = [];
  const open = inventedBrowser({ log });
  const openBrowser = () => {
    log.push("browser");
    return open();
  };
  const body = { kind: "application", name: "workshop" };
  const nobody = { ...editorWith(), openBrowser };
  const ports = machineWithApplication(application());
  await run(["dashboard"], { ...ports, editor: nobody });
  assert.deepEqual(log, ["browser", "close"]);

  log.length = 0;
  const twice = editorWith(async (ask) => {
    await ask("table/page", body);
    await ask("table/page", body);
  });
  await run(["dashboard"], { ...ports, editor: { ...twice, openBrowser } });
  assert.deepEqual(log, ["browser", "close"]);
});

test("dashboard says each thing that it could not save, in every application", async () => {
  const editor = editorWith(async (ask) => {
    for (const kind of ["application", "cv"]) {
      const name = kind === "cv" ? "web" : "workshop";
      const { key } = (await ask("table/page", { kind, name })) as {
        key: string;
      };
      const call = kind === "cv" ? "change" : "application/change";
      await ask(call, writeLabel(""), key);
    }
  });
  const ports = { ...machineWithApplication(application()), editor };
  const { exitCode, stdout, stderr } = await run(["dashboard"], ports);
  assert.deepEqual([exitCode, stdout], [exitCodes.problemFound, ""]);
  assert.equal(stderr.match(/^Some fields/gmu)?.length, 2);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

In `src/cli/main.test.ts`, replace:

```ts
      "child.spawn = (command, args, options) => args.some((it) => it.startsWith('http://127.0.0.1:'))" +
```

with:

```ts
      "child.spawn = (command, args, options) => args.some((it) => /^(--app=)?http:/.test(it))" +
```

In `src/cli/main.test.ts`, replace:

```ts
    ask: async (name: string, body: object) => {
      const answer = await fetch(`${origin}/${name}`, {
        method: "POST",
        headers: { "x-secret": hash.slice(1) },
        body: JSON.stringify(body),
      });
      assert.equal(answer.status, 200);
    },
```

with:

```ts
    ask: async (name: string, body: object, key?: string) => {
      const own: Record<string, string> = key ? { "x-page": key } : {};
      const answer = await fetch(`${origin}/${name}`, {
        method: "POST",
        headers: { "x-secret": hash.slice(1), ...own },
        body: JSON.stringify(body),
      });
      assert.equal(answer.status, 200);
      return (await answer.json()) as { readonly key?: string };
    },
```

In `src/cli/main.test.ts`, replace:

```ts
    stop: async () => {
```

with:

```ts
    stop: async (option = "") => {
```

In `src/cli/main.test.ts`, replace:

```ts
      assert.ok(output.includes(`shown ${address}\n`), "a window was opened");
```

with:

```ts
      assert.ok(output.includes(`shown ${option}${address}\n`), output);
```

In `src/cli/main.test.ts`, replace:

```ts
test("doctor shows the version of the real Chrome", (t) => {
```

with:

```ts
test("dashboard serves the table and an application, in a window without tabs", async (t) => {
  const { page, ask, read, stop } = await openEditor(t, ["dashboard"]);
  assert.match(page, /dashboard\.js/u);
  const form = { company: "Invented Bakery", title: "Tester", url: "" };
  const last = { cv: "web", state: "sent", on: "2027-01-08" };
  await ask("table/add", { ...form, ...last });
  const name = "invented-bakery-tester";
  const { key } = await ask("table/page", { kind: "application", name });
  const change = { do: "set", field: "basics.label", value: "Baker" };
  await ask("application/change", { change, revision: 0 }, key);
  const saved = read("applications", name, "application.json");
  assert.match(saved, /"label": "Baker"/u);
  await ask("table/trash", { name });
  const { length } = await readTrash(ask);
  assert.equal(length, 1);
  await stop("--app=");
});

async function readTrash(
  ask: (name: string, body: object) => Promise<object>,
): Promise<readonly unknown[]> {
  const { trash } = (await ask("table/read", {})) as { trash: unknown[] };
  return trash;
}

test("doctor shows the version of the real Chrome", (t) => {
```

- [ ] **Run it to verify it fails**

```
node --test src/adapters/open-page.test.ts src/cli/run.test.ts src/cli/main.test.ts
```

Expected: the command `dashboard` is unknown, and a window is opened as a page.

- [ ] **Write the implementation**

In `src/adapters/open-page.ts`, replace:

```ts
/** Opens an address in the Google Chrome of the person. Nothing is said when it cannot. */
export function openPage(address: string): void {
  const [command, args] = openingCommand(process.platform, address);
```

with:

```ts
/** Opens an address in the Google Chrome of the person. Nothing is said when it cannot. */
export function openPage(address: string): void {
  start(openingCommand(process.platform, address));
}

/** Does the same in a window of its own, without tabs nor address bar. */
export function openWindow(address: string): void {
  start(openingCommand(process.platform, address, true));
}

function start([command, args]: [string, string[]]): void {
```

In `src/adapters/open-page.ts`, replace:

```ts
  address: string,
): [string, string[]] {
  switch (platform) {
    case "win32":
      // The empty text is the title of a window: without it, `start` takes the next one for it.
      return ["cmd", ["/d", "/c", "start", "", "chrome", address]];
    case "darwin":
      return ["open", ["-a", "Google Chrome", address]];
    default:
      return ["google-chrome", [address]];
  }
```

with:

```ts
  address: string,
  isWindow = false,
): [string, string[]] {
  const shown = isWindow ? `--app=${address}` : address;
  switch (platform) {
    case "win32":
      // The empty text is the title of a window: without it, `start` takes the next one for it.
      return ["cmd", ["/d", "/c", "start", "", "chrome", shown]];
    case "darwin":
      // A Chrome that is open only reads an option when another one is started, which then ends.
      return isWindow
        ? ["open", ["-na", "Google Chrome", "--args", shown]]
        : ["open", ["-a", "Google Chrome", shown]];
    default:
      return ["google-chrome", [shown]];
  }
```

In `src/cli/edit.ts`, replace:

```ts
  readonly openPage: (address: string) => void;
```

with:

```ts
  readonly openPage: (address: string) => void;
  /** Does the same in a window without tabs. */
  readonly openWindow: (address: string) => void;
```

Write `src/cli/dashboard.ts` again:

```ts
import type { OpenBrowser } from "../core/browser.ts";
import { tableCalls } from "../core/jobs/dashboard/calls.ts";
import { openPages } from "../core/jobs/dashboard/open-pages.ts";
import {
  showing,
  tableTexts,
  tableWords,
  type AnyProblem,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { openApplicationPage } from "./edit-application.ts";
import { endOf, openCv, openStudio, type EditorStudio } from "./edit.ts";
import type { Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Shows every application in a window, and opens those that the person chooses. */
export async function runDashboard(ports: Ports): Promise<Outcome> {
  const { folder, servePage, openWindow, untilStopped, say } = ports.editor;
  return await inDataFolder(ports, false, async (paths) => {
    const browser = await openFirst(ports.editor.openBrowser);
    if (browser === null) {
      return problemOutcome({ name: "browser-not-found" }, false);
    }
    const editor = { ...ports.editor, openBrowser: browser.open };
    const studio = openStudio(paths, { ...ports, editor });
    try {
      const { calls, callsOf, unsaved } = openTable(studio);
      const first = "dashboard.html";
      const server = await servePage({ folder, calls, callsOf, first });
      say(showing(server.address));
      openWindow(server.address);
      await untilStopped();
      await server.close();
      return endOf(await unsaved());
    } finally {
      await studio.benches.close();
      await browser.close();
    }
  });
}

/** What the page of the table may ask, and the pages that it opens. */
export function openTable(studio: EditorStudio) {
  const pages = openPages<AnyProblem>(({ kind, name }) => {
    const open = kind === "cv" ? openCv : openApplicationPage;
    return open(name, studio);
  });
  const calls = tableCalls({
    ...{ ...studio, words: tableWords, texts: tableTexts },
    openPage: pages.open,
  });
  return { calls, callsOf: pages.callsOf, unsaved: pages.unsaved };
}

/**
 * Opens a browser now, to know that there is one, and gives it to the first who asks: an application
 * then opens without waiting for it. Gives null when there is none.
 */
async function openFirst(openBrowser: OpenBrowser) {
  let first = await openBrowser();
  if (first === null) return null;
  const take = () => {
    const taken = first;
    first = null;
    return taken;
  };
  return {
    open: async () => take() ?? (await openBrowser()),
    close: async () => {
      await take()?.close();
    },
  };
}
```

In `src/cli/run.ts`, replace:

```ts
import { runEditApplication } from "./edit-application.ts";
```

with:

```ts
import { runDashboard } from "./dashboard.ts";
import { runEditApplication } from "./edit-application.ts";
```

In `src/cli/run.ts`, replace:

```ts
    return await doctor(json, ports);
  }
```

with:

```ts
    return await doctor(json, ports);
  }
  if (command === "dashboard") {
    if (rest.length > 0 || json || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await runDashboard(ports);
  }
```

In `src/cli/main.ts`, replace:

```ts
import { openPage } from "../adapters/open-page.ts";
```

with:

```ts
import { openPage, openWindow } from "../adapters/open-page.ts";
```

In `src/cli/main.ts`, replace:

```ts
        ...{ servePage, openPage, untilStopped },
```

with:

```ts
        ...{ servePage, openPage, openWindow, untilStopped },
```

In `src/messages/en.ts`, replace:

```ts
  doctor             says whether the tool is ready, and where your data lives
```

with:

```ts
  doctor             says whether the tool is ready, and where your data lives
  dashboard          shows all your applications in a window, to follow and open them
```

In `src/messages/en.ts`, replace:

```ts
export const allSaved = "Everything is saved.";
```

with:

```ts
/** What the dashboard says when it starts. */
export function showing(address: string): string {
  return [
    `Your applications: ${address}`,
    "Keep this address for you: it opens them while this command runs.",
    "Press Ctrl+C here to stop.\n",
  ].join("\n");
}

export const allSaved = "Everything is saved.";
```

In `README.md`, replace:

```md
offers, and another one adapts a CV to an offer and writes the letter, which you correct with `application edit`. Next: the France Travail
API and the dashboard.
```

with:

```md
offers, and another one adapts a CV to an offer and writes the letter, which you correct with `application edit`. `dashboard` shows all your
applications. Next: the France Travail API.
```

In `README.md`, replace:

```md
## With Claude Code
```

with:

````md
## Follow your applications

```
node src/cli/main.ts dashboard
```

It opens a window with every application: where each one stands, since when, and your note. Sort them, search a word, or show one step only.
Click on one to open it. You can also add an application that you sent without Claude, and put one in the trash.

## With Claude Code
````

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts cv new <name> [--from <name>] [--json]
```

with:

```md
node src/cli/main.ts dashboard
node src/cli/main.ts cv new <name> [--from <name>] [--json]
```

In `docs/CLI.md`, replace:

```md
`cv new` creates a CV to fill in the folder of your data, and never replaces one. It starts from the CV of an invented person.
```

with:

```md
`dashboard` shows all your applications in a window of Google Chrome without tabs. The command runs until you press Ctrl+C in the terminal. It
has no JSON. Each change is in the folder of your data at once, and what Claude wrote appears when you come back to the window.

- A click on the name of a column sorts by it, and a second click the other way. The search looks in the company, the job and the note, and
  does not need the accents. The buttons above the table show one step or several.
- A click on a row opens the application, as `application edit` does, and **All applications** comes back. **Your CV** opens your CV.
- Another step is written with the date of today. **Undo** takes it back.
- **Details** corrects the company, the job, the link and the dates, and removes a step, except when there is only one.
- **Add an application** is for those that you sent without Claude. It asks which CV, when you have several, and needs at least one.
- **Move to the trash** moves the whole folder of the application to `trash/`, without what you exported. **Put back**, under the table, brings
  it back. The tool never empties the trash: delete its folders yourself when you want to.
- When another program changed the same thing meanwhile, nothing is replaced, and the page says it.

Its address is only for you, as the one of `cv edit`. When you stop it with something that could not be saved, it says each reason.

`cv new` creates a CV to fill in the folder of your data, and never replaces one. It starts from the CV of an invented person.
```

In `docs/CLI.md`, replace:

```md
| criteria.md       | what you look for, written by the skill that finds offers. The tool does not read it          |
```

with:

```md
| trash/            | the applications that you moved there, each in a folder named after the date and the time     |
| criteria.md       | what you look for, written by the skill that finds offers. The tool does not read it          |
```

In `docs/ARCHITECTURE.md`, replace:

```md
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

with:

```md
- **Something in the table of the applications**: what it does in `src/core/jobs/dashboard`. Each action reads the file again, changes one
  thing and replaces it. The table opens the editors in the same program: each page that is opened has a key, which chooses the calls that it
  may make, and no page gives a path.
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/adapters/open-page.test.ts src/cli/run.test.ts src/cli/main.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src README.md docs/CLI.md docs/ARCHITECTURE.md
git commit -m "Open the dashboard"
```
