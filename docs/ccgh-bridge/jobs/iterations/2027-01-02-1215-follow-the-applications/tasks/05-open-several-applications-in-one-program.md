---
title: Open several applications in one program
order: 5
issue: 146
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.006Z
---

# Open several applications in one program

`application edit` was written for one application: its server answers one page, and its Chrome measures one theme. The table has to open
several of them, one after the other or in two windows, without ever mixing them. This task gives each page that is opened a key of its own,
lets the server answer for that page, and shares the Chrome that measures between the applications of a same theme. `cv edit` and
`application edit` are built on the same pieces, and behave as before.

Opening the same application twice gives two pages, as two programs would: what one writes, the other one sees as a change made elsewhere.
What could not be saved is the exception: the page that holds it is given again.

**Files**

- Create: `src/core/in-turn.ts`, `src/core/cv/edit/benches.ts`, `src/core/jobs/dashboard/open-pages.ts`
- Modify: `src/core/cv/edit/file-session.ts`, `src/core/cv/edit/page-server.ts`, `src/adapters/page-server.ts`, `src/cli/edit.ts`,
  `src/cli/edit-application.ts`
- Test: `src/core/cv/edit/benches.test.ts`, `src/core/jobs/dashboard/open-pages.test.ts`, `src/adapters/page-server.test.ts`

**Interfaces**

- Consumes: `openMeasurer`, `loadThemeOf`, `editorCalls` and `applicationCalls`.
- Produces: `oneAfterTheOther()`; `openBenches(studio)`, with `of(cv)`, which gives `{ theme, measurer }`, and `close()`; `OpenPage`,
  `PageOf` and `openPages(make)`, with `open`, `callsOf(key)` and `unsaved`; `callsOf` in `ServePage`, for the calls that have the header
  `x-page`; `EditorStudio`, `openStudio(paths, ports)`, `openCv`, `openApplicationPage` and `endOf(problems)` in `src/cli`.

- [ ] **Write the failing test**

Create `src/core/cv/edit/benches.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedBrowser } from "../../../testing/browser.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { themeIn } from "../../../testing/theme.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import { openBenches } from "./benches.ts";

function opened() {
  const log: string[] = [];
  const open = inventedBrowser({ log });
  let isInstalled = true;
  const disk = memoryDisk(themeIn("/tool/theme"));
  const benches = openBenches({
    ...{ disk, paths: dataPaths("/data", "linux") },
    defaultTheme: "/tool/theme",
    openBrowser: () => {
      if (!isInstalled) return Promise.resolve(null);
      log.push("browser");
      return open();
    },
  });
  return {
    ...{ benches, log, disk },
    remove: () => (isInstalled = false),
    install: () => (isInstalled = true),
  };
}

test("the CVs of a same theme share one browser, even when they are opened together", async () => {
  const { benches, log } = opened();
  const both = [exampleCv, { ...exampleCv, scale: 0.9 }];
  const [one, other] = await Promise.all(both.map(benches.of));
  assert.ok(one?.ok && other?.ok);
  assert.equal(one.value, other.value);
  assert.equal(await one.value.measurer.check(exampleCv), null);
  assert.deepEqual(log, ["browser", "open"]);
  await benches.close();
  assert.deepEqual(log, ["browser", "open", "close"]);
});

test("another theme has its own, and all are closed", async () => {
  const { benches, log, disk } = opened();
  for (const [path, bytes] of Object.entries(themeIn("/data/themes/mine"))) {
    disk.files.set(path, bytes);
  }
  const one = await benches.of(exampleCv);
  const other = await benches.of({ ...exampleCv, theme: "mine" });
  assert.ok(one.ok && other.ok);
  assert.notEqual(one.value.measurer, other.value.measurer);
  await benches.close();
  assert.deepEqual(log, ["browser", "browser", "close", "close"]);
});

test("what failed is tried again the next time", async () => {
  const { benches, remove, install, disk } = opened();
  const mine = { ...exampleCv, theme: "mine" };
  const problemOf = async (cv = exampleCv) => {
    const bench = await benches.of(cv);
    return bench.ok ? null : bench.problem;
  };
  assert.deepEqual(await problemOf(mine), { name: "theme-not-found" });
  remove();
  assert.deepEqual(await problemOf(), { name: "browser-not-found" });
  install();
  for (const [path, bytes] of Object.entries(themeIn("/data/themes/mine"))) {
    disk.files.set(path, bytes);
  }
  assert.deepEqual([await problemOf(), await problemOf(mine)], [null, null]);
});
```

Create `src/core/jobs/dashboard/open-pages.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { fail, succeed } from "../../result.ts";
import { openPages, type PageOf } from "./open-pages.ts";

const workshop: PageOf = { kind: "application", name: "workshop" };

/** Pages that only say which one they are, and what they could not save. */
function opened() {
  const made: string[] = [];
  const unsaved = new Map<string, string>();
  const pages = openPages<string>(({ kind, name }) => {
    if (name === "broken") return Promise.resolve(fail("it is broken"));
    const own = `${kind} ${name} ${String(made.length + 1)}`;
    made.push(own);
    return Promise.resolve(
      succeed({
        calls: { who: () => Promise.resolve({ own }) },
        unsaved: () => {
          const problem = unsaved.get(own);
          return Promise.resolve(problem === undefined ? [] : [problem]);
        },
      }),
    );
  });
  const open = async (of: PageOf) => {
    const page = await pages.open(of);
    return page.ok ? page.value : assert.fail(page.problem);
  };
  const who = async (key: string) => await pages.callsOf(key)?.who?.({});
  return { ...{ made, unsaved, pages, open, who } };
}

test("each page that is opened only speaks of its own file", async () => {
  const { open, who } = opened();
  const one = await open(workshop);
  const other = await open({ kind: "application", name: "other" });
  const cv = await open({ kind: "cv", name: "workshop" });
  assert.deepEqual(await who(one), { own: "application workshop 1" });
  assert.deepEqual(await who(other), { own: "application other 2" });
  assert.deepEqual(await who(cv), { own: "cv workshop 3" });
});

test("a file that is opened again starts again, and the other window keeps its page", async () => {
  const { open, who } = opened();
  const one = await open(workshop);
  const again = await open(workshop);
  assert.notEqual(one, again);
  assert.deepEqual(await who(one), { own: "application workshop 1" });
  assert.deepEqual(await who(again), { own: "application workshop 2" });
});

test("what could not be saved is given again, and only that", async () => {
  const { open, unsaved, pages } = opened();
  const one = await open(workshop);
  unsaved.set("application workshop 1", "a text is empty");
  assert.deepEqual(await pages.unsaved(), ["a text is empty"]);
  assert.equal(await open(workshop), one);
  assert.notEqual(await open({ kind: "cv", name: "workshop" }), one);
  unsaved.clear();
  assert.notEqual(await open(workshop), one);
  assert.deepEqual(await pages.unsaved(), []);
});

test("a page that cannot be opened has no key, and no other key leads anywhere", async () => {
  const { open, pages } = opened();
  const broken = await pages.open({ kind: "application", name: "broken" });
  assert.deepEqual(broken, { ok: false, problem: "it is broken" });
  await open(workshop);
  for (const key of ["", "workshop", "2", "toString", "../1"]) {
    assert.equal(pages.callsOf(key), null);
  }
});
```

In `src/adapters/page-server.test.ts`, replace:

```ts
    fail: () => Promise.reject(new Error("open /example/secret")),
  },
});
```

with:

```ts
    fail: () => Promise.reject(new Error("open /example/secret")),
  },
  callsOf: (page) =>
    page === "1" ? { who: () => Promise.resolve({ page }) } : null,
});
```

In `src/adapters/page-server.test.ts`, add at the end:

```ts
test("a call that says its page is only answered by the calls of this page", async () => {
  const of = (page: string) => ({
    headers: { "x-secret": secret, "x-page": page },
  });
  const answer = await ask("/who", of("1"));
  assert.deepEqual(JSON.parse(answer.text), { page: "1" });
  assert.equal((await ask("/echo", of("1"))).status, 404);
  assert.equal((await ask("/who", of("2"))).status, 404);
  assert.equal((await ask("/echo", of(""))).status, 404);
  assert.equal((await ask("/who")).status, 404);
  assert.equal((await ask("/who", { headers: { "x-page": "1" } })).status, 403);
});

test("without several pages, no call can name one", async () => {
  const calls = { who: () => Promise.resolve({}) };
  const other = await servePage({ folder, calls });
  try {
    const { origin, hash: own } = new URL(other.address);
    const headers = { "x-secret": own.slice(1), "x-page": "1" };
    const answer = await fetch(`${origin}/who`, {
      ...{ method: "POST", headers, body: "{}" },
    });
    assert.equal(answer.status, 404);
  } finally {
    await other.close();
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/edit/benches.test.ts src/core/jobs/dashboard/open-pages.test.ts src/adapters/page-server.test.ts
```

Expected: the two new files do not exist, and the server answers every call in the same way, whatever page it names.

- [ ] **Write the implementation**

Create `src/core/in-turn.ts`:

```ts
/** Gives a function that waits for the end of what it was given before, even when it failed. */
export function oneAfterTheOther() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(act: () => Promise<T>): Promise<T> => {
    const next = last.then(act);
    last = next.catch(() => null);
    return next;
  };
}
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts

/** Gives a function that waits for the end of what it was given before, even when it failed. */
function oneAfterTheOther() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(act: () => Promise<T>): Promise<T> => {
    const next = last.then(act);
    last = next.catch(() => null);
    return next;
  };
}
```

with:

```ts
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts
import type { Disk } from "../../disk.ts";
```

with:

```ts
import type { Disk } from "../../disk.ts";
import { oneAfterTheOther } from "../../in-turn.ts";
```

Create `src/core/cv/edit/benches.ts`:

```ts
import { oneAfterTheOther } from "../../in-turn.ts";
import { fail, succeed, type Result } from "../../result.ts";
import type { ThemeProblem } from "../../theme/problems.ts";
import type { Theme } from "../../theme/theme.ts";
import type { Cv } from "../format.ts";
import { loadThemeOf, type Studio } from "../make-cv.ts";
import { openMeasurer, type Measurer } from "./measurer.ts";

/** What the page of a CV is made and measured with. */
export interface Bench {
  readonly theme: Theme;
  readonly measurer: Measurer;
}

export type BenchProblem =
  ThemeProblem | { readonly name: "browser-not-found" };

export interface Benches {
  /** The one of the theme of this CV. It opens a browser the first time. */
  readonly of: (cv: Cv) => Promise<Result<Bench, BenchProblem>>;
  readonly close: () => Promise<void>;
}

/** Keeps one browser for each theme, for all the pages that are open. */
export function openBenches(studio: Omit<Studio, "readPdf">): Benches {
  const benches = new Map<string, Bench>();
  const inTurn = oneAfterTheOther();

  async function open(cv: Cv): Promise<Result<Bench, BenchProblem>> {
    const known = benches.get(cv.theme);
    if (known !== undefined) return succeed(known);
    const theme = await loadThemeOf(cv, studio);
    if (!theme.ok) return theme;
    const measurer = await openMeasurer(theme.value, studio.openBrowser);
    if (measurer === null) return fail({ name: "browser-not-found" });
    const bench = { theme: theme.value, measurer };
    benches.set(cv.theme, bench);
    return succeed(bench);
  }

  return {
    of: (cv) => inTurn(() => open(cv)),
    close: () =>
      inTurn(async () => {
        for (const { measurer } of benches.values()) await measurer.close();
      }),
  };
}
```

Create `src/core/jobs/dashboard/open-pages.ts`:

```ts
import type { Calls } from "../../cv/edit/page-server.ts";
import { oneAfterTheOther } from "../../in-turn.ts";
import { succeed, type Result } from "../../result.ts";

/** What a page is about. */
export interface PageOf {
  readonly kind: "application" | "cv";
  readonly name: string;
}

export interface OpenPage<P> {
  readonly calls: Calls;
  /** What could not be saved. */
  readonly unsaved: () => Promise<readonly P[]>;
}

export interface OpenPages<P> {
  /** Gives the key of a page, which is the only way to reach its calls. */
  readonly open: (of: PageOf) => Promise<Result<string, P>>;
  readonly callsOf: (key: string) => Calls | null;
  readonly unsaved: () => Promise<readonly P[]>;
}

/**
 * The pages that one program serves. Each one is opened on the files as they are now, and lives until
 * the end: another window may still show it.
 */
export function openPages<P>(
  make: (of: PageOf) => Promise<Result<OpenPage<P>, P>>,
): OpenPages<P> {
  const pages = new Map<string, OpenPage<P> & { readonly of: PageOf }>();
  const inTurn = oneAfterTheOther();

  async function open(of: PageOf): Promise<Result<string, P>> {
    for (const [key, page] of pages) {
      const isSame = page.of.kind === of.kind && page.of.name === of.name;
      if (isSame && (await page.unsaved()).length > 0) return succeed(key);
    }
    const made = await make(of);
    if (!made.ok) return made;
    const key = String(pages.size + 1);
    pages.set(key, { ...made.value, of });
    return succeed(key);
  }

  return {
    open: (of) => inTurn(() => open(of)),
    callsOf: (key) => pages.get(key)?.calls ?? null,
    unsaved: async () => {
      const all: P[] = [];
      for (const page of pages.values()) all.push(...(await page.unsaved()));
      return all;
    },
  };
}
```

In `src/core/cv/edit/page-server.ts`, replace:

```ts
  readonly calls: Calls;
  /** The file that the address opens, `index.html` without it. */
```

with:

```ts
  readonly calls: Calls;
  /** What may be asked by the page that has this key, or null. Such a page reaches no other call. */
  readonly callsOf?: (key: string) => Calls | null;
  /** The file that the address opens, `index.html` without it. */
```

In `src/adapters/page-server.ts`, replace:

```ts
export const servePage: ServePage = async ({ folder, calls, first = "" }) => {
```

with:

```ts
export const servePage: ServePage = async ({
  folder,
  calls,
  callsOf = () => null,
  first = "",
}) => {
```

In `src/adapters/page-server.ts`, replace:

```ts
    try {
      return await answerCall(request, calls);
```

with:

```ts
    const key = request.headers["x-page"];
    try {
      const own = key === undefined ? calls : callsOf(String(key));
      return await answerCall(request, own ?? {});
```

Write `src/cli/edit.ts` again:

```ts
import type { OpenBrowser } from "../core/browser.ts";
import type { DataPaths } from "../core/cv/data-paths.ts";
import { openBenches, type Benches } from "../core/cv/edit/benches.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import type { ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exportContent, type Exporter } from "../core/cv/export-cv.ts";
import type { OpenPage } from "../core/jobs/dashboard/open-pages.ts";
import { succeed, type Result } from "../core/result.ts";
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

/** What it takes to open the page of a CV or of an application. */
export interface EditorStudio extends Exporter {
  readonly benches: Benches;
}

/** Opens one file, or gives what prevents it. */
export type OpenEditor = (
  name: string,
  studio: EditorStudio,
) => Promise<Result<OpenPage<AnyProblem>, AnyProblem>>;

/** Shows a CV in the browser, and saves it there until the person stops the command. */
export async function runEdit(name: string, ports: Ports): Promise<Outcome> {
  return await serveEditor({ name, open: openCv }, ports);
}

export const openCv: OpenEditor = async (name, studio) => {
  const opened = await openSession(name, studio);
  if (!opened.ok) return opened;
  const session = opened.value;
  const bench = await studio.benches.of(session.state().cv);
  if (!bench.ok) return bench;
  const origin = { name, source: { cv: name }, files: [] };
  return succeed({
    calls: editorCalls({
      ...{ ...bench.value, session, words: editorWords },
      exportCv: (cv) => exportContent(cv, origin, studio),
      describe: editProblem,
      describePage: pageReport,
      describeExport: exportReport,
    }),
    unsaved: async () => {
      const finished = await session.finished();
      return finished.ok ? [] : [finished.problem];
    },
  });
};

/** Its browsers are closed by the command: Ctrl+C does not stop them. */
export function openStudio(paths: DataPaths, ports: Ports): EditorStudio {
  const exporter = { ...ports, paths, openBrowser: ports.editor.openBrowser };
  return { ...exporter, benches: openBenches(exporter) };
}

interface Served {
  readonly name: string;
  readonly open: OpenEditor;
  /** The file of the page that the address opens. */
  readonly first?: string;
}

/** Shows a page until the person stops the command, then says what could not be saved. */
export async function serveEditor(
  { name, open, ...page }: Served,
  ports: Ports,
): Promise<Outcome> {
  const { folder, servePage, openPage, untilStopped, say } = ports.editor;
  return await inDataFolder(ports, false, async (paths) => {
    const studio = openStudio(paths, ports);
    try {
      const opened = await open(name, studio);
      if (!opened.ok) return problemOutcome(opened.problem, false);
      const { calls, unsaved } = opened.value;
      const server = await servePage({ folder, calls, ...page });
      say(editing(name, server.address));
      openPage(server.address);
      await untilStopped();
      await server.close();
      return endOf(await unsaved());
    } finally {
      await studio.benches.close();
    }
  });
}

/** What a command says once its pages are closed. */
export function endOf(problems: readonly AnyProblem[]): Outcome {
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

Write `src/cli/edit-application.ts` again:

```ts
import { editorCalls } from "../core/cv/edit/calls.ts";
import { dayOf } from "../core/cv/history.ts";
import { applicationCalls } from "../core/jobs/edit/calls.ts";
import { openCvPage } from "../core/jobs/edit/cv-page.ts";
import { openLetter } from "../core/jobs/edit/letter.ts";
import { openApplication } from "../core/jobs/edit/session.ts";
import { exportApplication } from "../core/jobs/make-application.ts";
import { succeed } from "../core/result.ts";
import {
  applicationWords,
  editorWords,
  editProblem,
  exportReport,
  letterReport,
  pageReport,
} from "../messages/en.ts";
import { serveEditor, type OpenEditor } from "./edit.ts";
import type { Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Shows an application, its letter and its CV in the browser, until the person stops the command. */
export async function runEditApplication(
  name: string,
  ports: Ports,
): Promise<Outcome> {
  const first = "application.html";
  return await serveEditor({ name, open: openApplicationPage, first }, ports);
}

export const openApplicationPage: OpenEditor = async (name, studio) => {
  const opened = await openApplication(name, studio);
  if (!opened.ok) return opened;
  const application = opened.value;
  const bench = await studio.benches.of(application.cv());
  if (!bench.ok) return bench;
  const letter = await openLetter(name, studio);
  const { cv } = application.state().value;
  const cvPage = openCvPage(cv, studio, (session) =>
    editorCalls({
      ...{ ...bench.value, session, words: editorWords },
      ...{ describe: editProblem, describePage: pageReport },
      describeExport: exportReport,
    }),
  );
  return succeed({
    calls: applicationCalls({
      ...{ ...bench.value, application, letter, cvPage },
      words: applicationWords,
      readOffer: () => studio.disk.readText(studio.paths.offer(name)),
      exportAll: () => exportApplication({ name }, studio),
      today: () => dayOf(studio.now()),
      describe: {
        ...{ problem: editProblem, page: pageReport },
        ...{ export: exportReport, letter: letterReport },
      },
    }),
    unsaved: async () => {
      const problems = [
        await application.unsaved(),
        await letter.unsaved(),
        await cvPage.unsaved(),
      ];
      return problems.filter((it) => it !== null);
    },
  });
};
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/cv/edit/benches.test.ts src/core/jobs/dashboard/open-pages.test.ts src/adapters/page-server.test.ts
node --test src/cli/run.test.ts src/cli/main.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Open several applications in one program"
```
