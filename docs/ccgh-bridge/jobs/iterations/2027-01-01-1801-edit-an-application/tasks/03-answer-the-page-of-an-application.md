---
title: Answer the page of an application
order: 3
issue: 108
github:
  state: closed
  pr: 115
  merged_at: 2027-01-01T20:33:29Z
  synced_at: 2027-01-01T21:23:57.485Z
---

# Answer the page of an application

The page shows what the program gives, and sends what the person asks. This task writes the program's side: the sheet of the application with
its skills, its letter, its offer, the editor of its CV in the same server, the export, and the step `sent`. The page chooses no file and no
name, and cannot mark as sent before an export. No browser is needed to prove it.

**Files**

- Create: `src/core/jobs/edit/view.ts`, `src/core/jobs/edit/cv-page.ts`, `src/core/jobs/edit/calls.ts`,
  `src/testing/application-editor.ts`
- Modify: `src/core/cv/edit/calls.ts`, `src/core/cv/edit/view.ts`, `src/core/cv/data-paths.ts`, `src/core/error-names.ts`,
  `src/messages/en.ts`, `docs/CLI.md`
- Test: `src/core/jobs/edit/calls.test.ts`, `src/cli/run.test.ts`

**Interfaces**

- Consumes, from `src/core/jobs/edit/`: `openApplication(name, store)`, `openLetter(name, store)`, `applicationChange`, `differences`,
  `writableFields`, `showSkills`, `ApplicationEditProblem`. From `src/core/jobs/adapt-cv.ts`: `adaptAnyway(cv, changes)`. From
  `src/core/cv/edit/measurer.ts`: `Measurer`, with `check(cv)` and `fit(cv)`.
- Produces, in `src/core/cv/edit/calls.ts`: `sessionCalls(session, format, view): Calls`, which gives `change`, `undo`, `redo`, `save`,
  `keep` and `take` for any file, and `showProblem(problem, describe): ShownProblem`. `exportCv` may be left out of `editorCalls`: there is
  then no call `export`, and `Opening.isOfApplication` is true.
- Produces, in `src/core/jobs/edit/cv-page.ts`: `openCvPage(name, store, callsOf): CvPage`, which is `{ calls, unsaved }`.
- Produces, in `src/core/jobs/edit/calls.ts`: `applicationCalls(editor): Calls`. The names are those of the CV, then `application/open`,
  `application/change`, `undo`, `redo`, `save`, `keep`, `take`, `measure`, `fit`, `export`, `send`, and `letter/open`, `letter/change`,
  `undo`, `redo`, `save`, `keep`, `take`.
- Produces, in `src/core/jobs/edit/view.ts`: `ApplicationView`, `ApplicationOpening`, `LetterView` and `ApplicationWords`.
- Produces, in `src/messages/en.ts`: `applicationWords` and `letterReport(count, most)`. `editProblem`, `pageReport` and `problemReport` also
  take the problems of an application.
- Produces: `paths.offer(name)`, and the error name `application-changed-elsewhere`.

- [ ] **Write the failing test**

Create `src/testing/application-editor.ts`:

```ts
import assert from "node:assert/strict";
import type { OpenBrowser } from "../core/browser.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer } from "../core/cv/edit/measurer.ts";
import type { Calls } from "../core/cv/edit/page-server.ts";
import type { Disk } from "../core/disk.ts";
import { applicationCalls } from "../core/jobs/edit/calls.ts";
import { openCvPage } from "../core/jobs/edit/cv-page.ts";
import { openLetter } from "../core/jobs/edit/letter.ts";
import { openApplication } from "../core/jobs/edit/session.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
import type { Result } from "../core/result.ts";
import type { Theme } from "../core/theme/theme.ts";
import {
  applicationWords,
  editorWords,
  editProblem,
  exportReport,
  letterReport,
  pageReport,
} from "../messages/en.ts";

/** What the page of an application may ask, for the one named "workshop" in "/data", on 5 January. */
export async function openWorkshop({
  disk,
  theme,
  openBrowser,
  exportAll,
}: {
  disk: Disk;
  theme: Theme;
  openBrowser: OpenBrowser;
  exportAll: () => Promise<Result<string, ApplyingProblem>>;
}): Promise<Calls> {
  const store = { disk, paths: dataPaths("/data", "linux") };
  const application = await openApplication("workshop", store);
  assert.ok(application.ok);
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  const cvPage = openCvPage("web", store, (session) =>
    editorCalls({
      ...{ session, theme, words: editorWords, measurer },
      ...{ describe: editProblem, describePage: pageReport },
      describeExport: exportReport,
    }),
  );
  return applicationCalls({
    ...{ application: application.value, cvPage, theme, measurer, exportAll },
    letter: await openLetter("workshop", store),
    words: applicationWords,
    readOffer: () => disk.readText(store.paths.offer("workshop")),
    today: () => "2027-01-05",
    describe: {
      ...{ problem: editProblem, page: pageReport },
      ...{ export: exportReport, letter: letterReport },
    },
  });
}
```

Create `src/core/jobs/edit/calls.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applicationWords,
  editProblem,
  exportReport,
  letterReport,
} from "../../../messages/en.ts";
import { exampleApplication } from "../../../testing/application.ts";
import { openWorkshop } from "../../../testing/application-editor.ts";
import { inventedBrowser } from "../../../testing/browser.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
import type { Opening, Report, View } from "../../cv/edit/view.ts";
import { exampleCv } from "../../cv/example.ts";
import { fail, succeed } from "../../result.ts";
import { readTheme } from "../../theme/theme.ts";
import type { Application } from "../application.ts";
import type { ApplyingProblem } from "../make-application.ts";
import type {
  ApplicationOpening,
  ApplicationView,
  LetterView,
} from "./view.ts";

const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
assert.ok(loaded.ok);
const theme = loaded.value;

const folder = "/data/applications/workshop";
const path = `${folder}/application.json`;
const cvPath = "/data/cvs/web.json";

async function opened({
  changes = {},
  files = {},
  height = 500,
}: {
  changes?: Application["changes"];
  files?: Record<string, string>;
  height?: number;
} = {}) {
  const disk = memoryDisk({
    [path]: JSON.stringify({ ...exampleApplication, changes }),
    [cvPath]: JSON.stringify(exampleCv),
    ...files,
  });
  let refusal: ApplyingProblem | null = null;
  let exports = 0;
  const calls = await openWorkshop({
    ...{ disk, theme, openBrowser: inventedBrowser({ height }) },
    exportAll: () => {
      exports++;
      const path = "/data/exports/CV.pdf";
      return Promise.resolve(refusal === null ? succeed(path) : fail(refusal));
    },
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) ?? null;
  const view = async (name: string, body?: unknown) =>
    (await ask(`application/${name}`, body)) as ApplicationView;
  const change = async (asked: object) => {
    const { revision } = await view("save");
    return await view("change", { change: asked, revision });
  };
  const write = (field: string, value: string) =>
    change({ do: "write", field, value });
  const letter = async (name: string, body?: unknown) =>
    (await ask(`letter/${name}`, body)) as LetterView;
  const report = async (name: string) =>
    ((await ask(`application/${name}`)) as { report: Report | null }).report;
  return {
    ...{ disk, calls, ask, view, change, write, letter, report },
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
    refuse: (problem: ApplyingProblem) => (refusal = problem),
    exportCount: () => exports,
  };
}

test("the page receives the sheet of the application, its offer and its texts", async () => {
  const offer = "# The offer\n\n<b>Full stack</b>";
  const { view } = await opened({
    changes: { label: "Full stack developer", scale: 0.9 },
    files: { [`${folder}/offer.md`]: offer },
  });
  const opening = (await view("open")) as ApplicationOpening;
  assert.ok(opening.html.includes(opening.sheet));
  assert.match(opening.sheet, />Full stack developer</u);
  assert.match(opening.sheet, /--cv-scale:0\.9/u);
  assert.deepEqual(opening.words, applicationWords);
  assert.deepEqual(opening.offer, {
    ...{ company: "Fictional Workshop", title: "Full stack developer" },
    ...{ url: "https://jobs.example.com/42", text: offer },
  });
  assert.deepEqual(opening.differs, ["label", "scale"]);
  assert.equal(opening.cv.basics.label, "Full stack developer");
  assert.deepEqual(
    [opening.canSend, opening.sentOn, opening.cvProblem],
    [false, null, null],
  );
});

test("the calls of a page cannot name a file, and change nothing else", async () => {
  const { ask, saved, disk } = await opened();
  const before = [...disk.files];
  const revision = 0;
  for (const change of [
    { do: "set", field: "sections[1].title", value: "x" },
    { do: "write", field: "sections[1].title", value: "x" },
    { do: "send", on: "2027-01-05" },
    { do: "tick", skill: "git", group: "Invented" },
  ]) {
    assert.equal(await ask("application/change", { change, revision }), null);
  }
  for (const body of [null, { change: "x" }, { change: "x", path: "/etc" }]) {
    assert.equal(await ask("letter/change", body), null);
  }
  assert.deepEqual([...disk.files], before);
  assert.deepEqual(saved().changes, {});
});

test("a change gives the new sheet, and a late one is refused", async () => {
  const { write, view, saved } = await opened();
  const { accepted, sheet, differs } = await write("basics.label", "Tester");
  assert.ok(accepted);
  assert.match(sheet, />Tester</u);
  assert.deepEqual(differs, ["label"]);
  assert.equal(saved().changes.label, "Tester");
  const change = { do: "resize", scale: 0.9 };
  const late = await view("change", { change, revision: 0 });
  assert.deepEqual([late.accepted, late.cv.scale], [false, 1]);
});

test("an emptied text is named as the sheet names it", async () => {
  const { write, saved } = await opened();
  const { problem } = await write("basics.summary.text", "");
  assert.deepEqual(problem?.fields, ["basics.summary.text"]);
  assert.equal(saved().changes.summary, undefined);
});

test("a correction of the CV is on the sheet, and a broken CV leaves the last one", async () => {
  const { disk, view } = await opened();
  const basics = { ...exampleCv.basics, firstName: "Dominique" };
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, basics }));
  assert.match((await view("save")).sheet, />Dominique</u);
  disk.files.set(cvPath, "{");
  const { sheet, cvProblem } = await view("save");
  assert.match(sheet, />Dominique</u);
  assert.equal(cvProblem, editProblem({ name: "cv-unreadable" }));
});

test("a file changed elsewhere is named, and its version can be taken", async () => {
  const { disk, view, letter } = await opened();
  const other = { ...exampleApplication, changes: { scale: 0.8 } };
  disk.files.set(path, JSON.stringify(other));
  disk.files.set(`${folder}/letter.txt`, "From Claude");
  const { problem } = await view("save");
  assert.match(problem?.message ?? "", /application\.json/u);
  assert.equal(problem?.canTake, true);
  assert.equal((await view("take")).cv.scale, 0.8);
  const { problem: ofLetter } = await letter("save");
  assert.match(ofLetter?.message ?? "", /letter\.txt/u);
  assert.equal((await letter("take")).text, "From Claude");
});

test("the letter is saved by itself, with its length", async () => {
  const { disk, letter, write } = await opened();
  const { text, revision, length } = await letter("open");
  assert.deepEqual([text, length.isRight], ["", true]);
  const long = "word ".repeat(301);
  const after = await letter("change", { change: long, revision });
  assert.deepEqual([after.text, after.problem], [long, null]);
  assert.deepEqual(after.length, {
    isRight: false,
    message: letterReport(301, 300),
  });
  assert.equal(disk.files.get(`${folder}/letter.txt`), long);
  await write("basics.label", "");
  assert.equal((await letter("undo")).text, "");
});

test("the length is the one of the adapted CV, and one call makes it fit", async () => {
  const { report, view, saved } = await opened({ height: 900 });
  assert.equal((await report("measure"))?.isRight, false);
  const { accepted, cv } = await view("fit");
  assert.ok(accepted);
  assert.ok(cv.scale < 1);
  assert.equal(saved().changes.scale, cv.scale);
  assert.equal((await report("measure"))?.isRight, true);
});

test("an export waits for what is not saved, in the application, the letter and the CV", async () => {
  const it = await opened();
  const isRefused = async () => {
    assert.equal((await it.report("export"))?.isRight, false);
    assert.equal(it.exportCount(), 0);
  };
  await it.write("basics.label", "");
  await isRefused();
  await it.write("basics.label", "Tester");

  it.disk.files.set(`${folder}/letter.txt`, "From Claude");
  await isRefused();
  await it.letter("take");

  const { revision } = (await it.ask("open")) as View;
  const change = { do: "set", field: "basics.firstName", value: "" };
  await it.ask("change", { change, revision });
  await isRefused();
  await it.ask("undo");
  assert.deepEqual(await it.report("export"), {
    ...{ isRight: true, fields: [] },
    message: exportReport("/data/exports/CV.pdf"),
  });
});

test("a refused export says why, and does not let the application be sent", async () => {
  const { report, refuse, view } = await opened();
  refuse({ name: "cv-skill-unknown", fields: ["changes.skills[0].name"] });
  const refused = await report("export");
  assert.deepEqual([refused?.isRight, refused?.fields], [false, []]);
  assert.equal((await view("save")).canSend, false);
});

test("an application is marked as sent after an export, once, and Undo takes it back", async () => {
  const { report, view, saved } = await opened();
  assert.equal((await view("send")).accepted, false);
  await report("export");
  assert.equal((await view("save")).canSend, true);
  const sent = await view("send");
  assert.deepEqual(
    [sent.accepted, sent.canSend, sent.sentOn],
    [true, false, "2027-01-05"],
  );
  assert.deepEqual(saved().steps.at(-1), { on: "2027-01-05", state: "sent" });
  assert.equal((await view("send")).accepted, false);
  const { canSend, sentOn } = await view("undo");
  assert.deepEqual([canSend, sentOn], [true, null]);
});

test("the CV is edited from its application, without an export of its own", async () => {
  const { ask, calls, view } = await opened();
  assert.equal(calls.export, undefined);
  assert.equal(await ask("undo"), null);
  const { revision, isOfApplication } = (await ask("open")) as Opening;
  assert.equal(isOfApplication, true);
  const change = { do: "set", field: "basics.firstName", value: "Dominique" };
  await ask("change", { change, revision });
  assert.match((await view("open")).sheet, />Dominique</u);
});

test("a CV that only changed elsewhere is opened again, and one that is being changed is not", async () => {
  const { disk, ask } = await opened();
  const other = (scale: number) => {
    disk.files.set(cvPath, JSON.stringify({ ...exampleCv, scale }));
  };
  await ask("open");
  other(0.9);
  const again = (await ask("open")) as View;
  assert.deepEqual([again.cv.scale, again.problem], [0.9, null]);
  other(0.8);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  await ask("change", { change, revision: again.revision });
  const { cv, problem } = (await ask("open")) as View;
  assert.equal(cv.basics.label, "Tester");
  assert.equal(problem?.name, "cv-changed-elsewhere");
});
```

In `src/cli/run.test.ts`, replace:

```ts
// scenario of "unexpected", which only main.ts can meet. "cv-changed-elsewhere" has its own below:
// only `cv edit` gives it, and it has no JSON.
const scenarios: Record<
  Exclude<ErrorName, "unexpected" | "cv-changed-elsewhere">,
  Scenario
> = {
```

with:

```ts
// scenario of "unexpected", which only main.ts can meet. Those of a file that changed elsewhere have
// their own below: only the editor gives them, and it has no JSON.
const scenarios: Record<
  Exclude<
    ErrorName,
    "unexpected" | "cv-changed-elsewhere" | "application-changed-elsewhere"
  >,
  Scenario
> = {
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/edit/calls.test.ts
```

Expected: the file fails, because its modules do not exist.

- [ ] **Write the implementation**

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly letter: (name: string) => string;
```

with:

```ts
  readonly letter: (name: string) => string;
  /** What the site said of the job, as Claude copied it. */
  readonly offer: (name: string) => string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    letter: (name) => join(folder, "applications", name, "letter.txt"),
```

with:

```ts
    letter: (name) => join(folder, "applications", name, "letter.txt"),
    offer: (name) => join(folder, "applications", name, "offer.md"),
```

In `src/core/cv/edit/view.ts`, replace:

```ts
  readonly words: EditorWords;
}

/** The texts of the page. */
export interface EditorWords {
  readonly title: string;
```

with:

```ts
  readonly words: EditorWords;
  /** Whether it was opened from an application, to which it goes back. */
  readonly isOfApplication: boolean;
}

/** The texts of the page. */
export interface EditorWords {
  readonly title: string;
  /** What the page of a CV says when it was opened from an application. */
  readonly shared: string;
  readonly back: string;
```

Write `src/core/cv/edit/calls.ts` again:

```ts
import { z } from "zod";
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import {
  contactTypes,
  largestScale,
  smallestScale,
  type Cv,
} from "../format.ts";
import { writeEditedPage } from "../page.ts";
import type { MakingProblem } from "../problems.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat, finishCv } from "./change-cv.ts";
import type { Changing } from "./file-session.ts";
import { itemFields, panelFields } from "./item-fields.ts";
import type { Measurer } from "./measurer.ts";
import type { Calls } from "./page-server.ts";
import type { EditProblem, Session } from "./session.ts";
import {
  plainKeys,
  type EditorWords,
  type Opening,
  type Report,
  type ShownProblem,
  type View,
} from "./view.ts";

export const scales = { smallest: smallestScale, largest: largestScale };

export interface Editor {
  readonly session: Session;
  readonly theme: Theme;
  readonly words: EditorWords;
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
  readonly measurer: Measurer;
  /** Gives the path of the PDF. Without it, the page belongs to an application, which has its own. */
  readonly exportCv?: (cv: Cv) => Promise<Result<string, MakingProblem>>;
  /** What the page says of what would refuse the export, or of nothing. */
  readonly describePage: (problem: MakingProblem | null) => string;
  readonly describeExport: (path: string) => string;
}

/** What the page of the editor may ask. */
export function editorCalls({
  session,
  theme,
  words,
  describe,
  measurer,
  exportCv,
  describePage,
  describeExport,
}: Editor): Calls {
  function view(accepted = true): View {
    const { problem, ...state } = session.state();
    const { sheet } = writeEditedPage(state.cv, theme);
    const shown = problem && showProblem(problem, describe);
    return { ...state, accepted, sheet, problem: shown };
  }

  const reportOf = (problem: MakingProblem | null): Report => ({
    isRight: problem === null,
    message: describePage(problem),
    fields: fieldsOf(problem),
  });

  /** What an export would do with the draft. */
  async function measure(): Promise<Report | null> {
    const cv = finishCv(session.state().cv);
    return cv.ok ? reportOf(await measurer.check(cv.value)) : null;
  }

  async function exportFile(
    make: NonNullable<Editor["exportCv"]>,
  ): Promise<Report> {
    const cv = await session.finished();
    if (!cv.ok) return refusalOf(cv.problem, describe);
    const exported = await make(cv.value);
    return exported.ok
      ? { ...reportOf(null), message: describeExport(exported.value) }
      : reportOf(exported.problem);
  }

  return {
    open: () => {
      const { html } = writeEditedPage(session.state().cv, theme);
      const opening: Opening = {
        ...{ ...view(), html, words, plainKeys, itemFields, panelFields },
        ...{ contactTypes, sectionTypes, scales },
        isOfApplication: exportCv === undefined,
      };
      return Promise.resolve(opening);
    },
    ...sessionCalls(session, changeFormat, view),
    measure: async () => ({ report: await measure() }),
    fit: async () => {
      const { cv: draft, revision } = session.state();
      const cv = finishCv(draft);
      const fit = cv.ok ? await measurer.fit(cv.value) : null;
      // The page already says what has to be done first.
      if (fit === null) return view();
      const change = { do: "set", field: "scale", value: fit.scale } as const;
      return view(await session.change(change, revision));
    },
    ...(exportCv === undefined
      ? {}
      : { export: async () => ({ report: await exportFile(exportCv) }) }),
  };
}

/** What a page may ask of any file that is open. `view` is what it receives each time. */
export function sessionCalls<C>(
  session: Changing<C>,
  format: z.ZodType<C>,
  view: (accepted?: boolean) => object,
): Calls {
  const asked = z.strictObject({ revision: z.int(), change: z.unknown() });
  const after = (act: () => Promise<void>) => async () => {
    await act();
    return view();
  };
  return {
    change: async (body) => {
      const { success, data } = asked.safeParse(body);
      const change = format.safeParse(data?.change);
      if (!success || !change.success) return null;
      return view(await session.change(change.data, data.revision));
    },
    undo: after(session.undo),
    redo: after(session.redo),
    save: after(session.save),
    keep: after(session.keepMine),
    take: after(session.takeFile),
  };
}

/** What every problem may say. */
interface AnyProblem {
  readonly name: string;
  readonly fields?: readonly string[];
  /** Only for a file that changed elsewhere: what forbids to take its version, or null. */
  readonly refused?: object | string | null;
}

export function showProblem<P extends AnyProblem>(
  problem: P,
  describe: (problem: P) => string,
): ShownProblem {
  return {
    name: problem.name,
    message: describe(problem),
    fields: fieldsOf(problem),
    canTake: problem.refused === null,
  };
}

/** What an export says when something is not saved. */
export function refusalOf<P extends AnyProblem>(
  problem: P,
  describe: (problem: P) => string,
): Report {
  const { message, fields } = showProblem(problem, describe);
  return { isRight: false, message, fields };
}

export function fieldsOf(problem: AnyProblem | null): readonly string[] {
  return problem?.fields ?? [];
}
```

Create `src/core/jobs/edit/view.ts`:

```ts
import type {
  EditorWords,
  Opening,
  ShownProblem,
  View,
} from "../../cv/edit/view.ts";
import type { Changing } from "./change-application.ts";
import type { ShownSkills } from "./skills.ts";

/** What the page of an application shows after each call. `cv` is the one that the sheet shows. */
export interface ApplicationView extends View {
  readonly skills: ShownSkills;
  /** What is not the same in the CV. */
  readonly differs: readonly Changing[];
  /** What is wrong with the file of the CV, whose last right version is shown. */
  readonly cvProblem: string | null;
  /** Whether it was exported, and not sent yet. */
  readonly canSend: boolean;
  /** The date when it was sent, if it is its last step. */
  readonly sentOn: string | null;
}

/** What the page receives once, when it opens. */
export interface ApplicationOpening
  extends ApplicationView, Pick<Opening, "html" | "plainKeys" | "scales"> {
  /** The fields of the sheet that can be written. */
  readonly writable: readonly string[];
  readonly offer: {
    readonly company: string;
    readonly title: string;
    readonly url: string | null;
    /** Null without the file of the offer. It comes from a site: it is only ever shown as text. */
    readonly text: string | null;
  };
  readonly words: ApplicationWords;
}

export interface LetterView extends Pick<
  View,
  "accepted" | "revision" | "canUndo" | "canRedo"
> {
  readonly text: string;
  /** Null when all is in the file. */
  readonly problem: ShownProblem | null;
  readonly length: { readonly isRight: boolean; readonly message: string };
}

/** The texts of the page of an application, with those that it shares with the one of a CV. */
export interface ApplicationWords extends EditorWords {
  /** The tabs. */
  readonly cvTab: string;
  readonly letterTab: string;
  readonly offerTab: string;
  readonly yourCv: string;
  readonly openCv: string;
  /** Said of a text that the application cannot change. */
  readonly ofCv: string;
  readonly differs: string;
  readonly restore: string;
  readonly changing: Readonly<Record<Changing, string>>;
  readonly skills: string;
  readonly unknownSkills: string;
  readonly leftSkills: string;
  readonly leaveGroup: string;
  readonly send: string;
  readonly sendNote: string;
  readonly sentOn: string;
  readonly copy: string;
  readonly copied: string;
  readonly notCopied: string;
  readonly openOffer: string;
  readonly noOffer: string;
}
```

Create `src/core/jobs/edit/cv-page.ts`:

```ts
import type { Calls } from "../../cv/edit/page-server.ts";
import {
  openSession,
  type EditProblem,
  type Session,
} from "../../cv/edit/session.ts";
import type { CvStore } from "../../cv/load-cv.ts";

/** The editor of the CV of an application. */
export interface CvPage {
  readonly calls: Calls;
  /** What would lose something that was changed in the CV, or null. */
  readonly unsaved: () => Promise<EditProblem | null>;
}

const names = [
  ...["open", "change", "undo", "redo", "save", "keep", "take"],
  ...["measure", "fit"],
];

/** Opens the CV once its page is asked for: until then, it is only read. */
export function openCvPage(
  name: string,
  store: CvStore,
  callsOf: (session: Session) => Calls,
): CvPage {
  let opened: { readonly session: Session; readonly calls: Calls } | null =
    null;

  /** Whether the file changed elsewhere, when nothing that was written here would be lost. */
  async function isOld(session: Session) {
    const unsaved = await session.unsaved();
    return unsaved === null && session.state().problem !== null;
  }

  async function open() {
    if (opened !== null && !(await isOld(opened.session))) return;
    const session = await openSession(name, store);
    if (!session.ok) return;
    opened = { session: session.value, calls: callsOf(session.value) };
  }

  const answer = (call: string) => async (body: unknown) => {
    if (call === "open") await open();
    return (await opened?.calls[call]?.(body)) ?? null;
  };
  return {
    calls: Object.fromEntries(names.map((it) => [it, answer(it)])),
    unsaved: async () => (await opened?.session.unsaved()) ?? null,
  };
}
```

Create `src/core/jobs/edit/calls.ts`:

```ts
import { z } from "zod";
import {
  fieldsOf,
  refusalOf,
  scales,
  sessionCalls,
  showProblem,
} from "../../cv/edit/calls.ts";
import type { Measurer } from "../../cv/edit/measurer.ts";
import type { Calls } from "../../cv/edit/page-server.ts";
import type { EditProblem } from "../../cv/edit/session.ts";
import {
  plainKeys,
  type Report,
  type ShownProblem,
} from "../../cv/edit/view.ts";
import { writeEditedPage } from "../../cv/page.ts";
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import { adaptAnyway } from "../adapt-cv.ts";
import { lastStep } from "../application.ts";
import type { ApplyingProblem } from "../make-application.ts";
import {
  applicationChange,
  differences,
  writableFields,
} from "./change-application.ts";
import type { CvPage } from "./cv-page.ts";
import type { LetterSession } from "./letter.ts";
import type { ApplicationEditProblem } from "./problems.ts";
import type { ApplicationSession } from "./session.ts";
import { showSkills } from "./skills.ts";
import type {
  ApplicationOpening,
  ApplicationView,
  ApplicationWords,
  LetterView,
} from "./view.ts";

/** A letter that is longer is seldom read to its end. */
const mostWords = 300;

export interface ApplicationEditor {
  readonly application: ApplicationSession;
  readonly letter: LetterSession;
  readonly cvPage: CvPage;
  readonly theme: Theme;
  readonly measurer: Measurer;
  readonly words: ApplicationWords;
  /** The text of the offer, or null when there is none. */
  readonly readOffer: () => Promise<string | null>;
  /** The same as the command: it reads the files. Gives the path of the PDF. */
  readonly exportAll: () => Promise<Result<string, ApplyingProblem>>;
  /** The date of the machine, such as 2027-01-04. */
  readonly today: () => string;
  /** The sentences of the page. */
  readonly describe: {
    readonly problem: (problem: EditProblem | ApplicationEditProblem) => string;
    /** What would refuse the export, or nothing. */
    readonly page: (problem: ApplyingProblem | null) => string;
    readonly export: (path: string) => string;
    readonly letter: (count: number, most: number) => string;
  };
}

/** What the page of an application may ask, and the one of its CV. */
export function applicationCalls({
  application,
  letter,
  cvPage,
  theme,
  measurer,
  words,
  readOffer,
  exportAll,
  today,
  describe,
}: ApplicationEditor): Calls {
  /** Since the editor was opened. */
  let isExported = false;

  const adapted = () =>
    adaptAnyway(application.cv(), application.state().value.changes);

  function view(accepted = true): ApplicationView {
    const { value, problem, ...state } = application.state();
    const { changes, steps } = value;
    const own = application.cv();
    const cvProblem = application.cvProblem();
    const { on, state: step } = lastStep(steps);
    return {
      ...{ ...state, accepted, cv: adapted() },
      sheet: writeEditedPage(adapted(), theme).sheet,
      problem: problem && onSheet(showProblem(problem, describe.problem)),
      skills: showSkills(own, changes.skills),
      differs: differences(changes, own),
      cvProblem: cvProblem && describe.problem(cvProblem),
      canSend: isExported && step === "prepared",
      sentOn: step === "sent" ? on : null,
    };
  }

  function letterView(accepted = true): LetterView {
    const { value: text, problem, ...state } = letter.state();
    const count = text.split(/\s+/u).filter(Boolean).length;
    return {
      ...{ ...state, accepted, text },
      problem: problem && showProblem(problem, describe.problem),
      length: {
        isRight: count <= mostWords,
        message: describe.letter(count, mostWords),
      },
    };
  }

  async function open(): Promise<ApplicationOpening> {
    await application.readCv();
    const { company, title, url = null } = application.state().value.offer;
    return {
      ...{ ...view(), plainKeys, scales, words, writable: writableFields },
      html: writeEditedPage(adapted(), theme).html,
      offer: { company, title, url, text: await readOffer() },
    };
  }

  const reportOf = (problem: ApplyingProblem | null): Report => ({
    isRight: problem === null,
    message: describe.page(problem),
    // The panel already shows the skills to remove.
    fields: problem?.name === "cv-skill-unknown" ? [] : fieldsOf(problem),
  });

  async function exportFile(): Promise<Report> {
    for (const { finished } of [application, letter]) {
      const all = await finished();
      if (!all.ok) return onSheet(refusalOf(all.problem, describe.problem));
    }
    const ofCv = await cvPage.unsaved();
    if (ofCv !== null) {
      // Its fields are those of another sheet.
      return { ...refusalOf(ofCv, describe.problem), fields: [] };
    }
    const exported = await exportAll();
    if (!exported.ok) return reportOf(exported.problem);
    isExported = true;
    return { ...reportOf(null), message: describe.export(exported.value) };
  }

  /** Whether the title and the profile can be drawn: an empty one has no size. */
  const isReady = () =>
    application.state().problem?.name !== "application-invalid";

  return {
    ...cvPage.calls,
    ...under("application", {
      ...sessionCalls(application, applicationChange, view),
      open,
      save: async () => {
        await application.readCv();
        await application.save();
        return view();
      },
      measure: async () => ({
        report: isReady() ? reportOf(await measurer.check(adapted())) : null,
      }),
      fit: async () => {
        const { revision } = application.state();
        const fit = isReady() ? await measurer.fit(adapted()) : null;
        if (fit === null) return view();
        const change = { do: "resize", scale: fit.scale } as const;
        return view(await application.change(change, revision));
      },
      export: async () => ({ report: await exportFile() }),
      send: async () => {
        if (!isExported) return view(false);
        const { revision } = application.state();
        const change = { do: "send", on: today() } as const;
        return view(await application.change(change, revision));
      },
    }),
    ...under("letter", {
      ...sessionCalls(letter, z.string(), letterView),
      open: () => Promise.resolve(letterView()),
    }),
  };
}

/** The same calls, in a folder of their own. */
function under(folder: string, calls: Calls): Calls {
  return Object.fromEntries(
    Object.entries(calls).map(([name, call]) => [`${folder}/${name}`, call]),
  );
}

/** With the fields of the file as the sheet names them, which has no others. */
function onSheet<T extends Pick<ShownProblem, "fields">>(shown: T): T {
  const fields = shown.fields.map((it) => it.replace(/^changes\./u, "basics."));
  const isOnSheet = (field: string) =>
    writableFields.some((it) => it === field);
  return { ...shown, fields: fields.filter(isOnSheet) };
}
```

In `src/core/error-names.ts`, replace:

```ts
  "cv-changed-elsewhere",
```

with:

```ts
  "cv-changed-elsewhere",
  "application-changed-elsewhere",
```

In `docs/CLI.md`, replace:

```md
| `cv-changed-elsewhere`     | `20` | `cv edit` stops, and another program had changed the file      |
```

with:

```md
| `cv-changed-elsewhere`     | `20` | `cv edit` stops, and another program had changed the file      |
| `application-changed-elsewhere` | `20` | `application edit` stops with a change to a file that another program wrote |
```

`pnpm run format` then makes the columns of the table as wide as this name.

In `src/messages/en.ts`, replace:

```ts
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
```

with:

```ts
import type { ApplicationEditProblem } from "../core/jobs/edit/problems.ts";
import type { ApplicationWords } from "../core/jobs/edit/view.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
```

In `src/messages/en.ts`, replace:

```ts
    "Another program changed the file of the CV. Nothing was replaced.",
} satisfies Record<ErrorName, string>;
```

with:

```ts
    "Another program changed the file of the CV. Nothing was replaced.",
  "application-changed-elsewhere":
    "Another program changed this file of the application. Nothing was replaced:",
} satisfies Record<ErrorName, string>;
```

In `src/messages/en.ts`, replace:

```ts
export function editProblem(problem: EditProblem): string {
  const sentence = errorMessages[problem.name];
```

with:

```ts
export function editProblem(
  problem: EditProblem | ApplicationEditProblem,
): string {
  const sentence =
    problem.name === "application-changed-elsewhere"
      ? `Another program changed ${problem.file}. Nothing was replaced.`
      : errorMessages[problem.name];
```

In `src/messages/en.ts`, replace:

```ts
export function pageReport(problem: MakingProblem | null): string {
```

with:

```ts
export function pageReport(
  problem: MakingProblem | ApplyingProblem | null,
): string {
```

In `src/messages/en.ts`, replace:

```ts
    case "cv-character-unsupported":
      return errorMessages[problem.name];
    default:
```

with:

```ts
    case "cv-character-unsupported":
      return errorMessages[problem.name];
    case "cv-skill-unknown":
      return "Your CV does not hold some of these skills. Remove them in the panel.";
    default:
```

In `src/messages/en.ts`, replace:

```ts
export const editorWords: EditorWords = {
  title: "CV editor",
```

with:

```ts
export const editorWords: EditorWords = {
  title: "CV editor",
  shared: "What you change here changes all your applications.",
  back: "Back to the application",
```

In `src/messages/en.ts`, replace:

```ts
const checkMessages = {
```

with:

```ts
/** What the page of an application shows. */
export const applicationWords: ApplicationWords = {
  ...editorWords,
  title: "Application editor",
  cvTab: "CV",
  letterTab: "Letter",
  offerTab: "Offer",
  yourCv: "Your CV",
  openCv: "Open your CV",
  ofCv: "This text belongs to your CV. Change it there, for all your applications.",
  differs: "Not the same as in your CV",
  restore: "Use the one of the CV",
  changing: {
    label: "Job title",
    summary: "Profile",
    skills: "Skills",
    scale: "Size",
  },
  skills: "Skills",
  unknownSkills: "Your CV does not hold these. Remove them to export:",
  leftSkills: "Left out",
  leaveGroup: "Leave out",
  send: "Mark as sent",
  sendNote: "It only writes the date: you answer the offer yourself.",
  sentOn: "Marked as sent on",
  copy: "Copy",
  copied: "Copied.",
  notCopied: "Your browser refused. The letter is selected: press Ctrl+C.",
  openOffer: "Open the page of the offer",
  noOffer: "This application has no file offer.md.",
};

export function letterReport(count: number, most: number): string {
  const words = `${String(count)} ${count === 1 ? "word" : "words"}`;
  return count > most ? `${words}, more than ${String(most)}.` : `${words}.`;
}

const checkMessages = {
```

In `src/messages/en.ts`, replace:

```ts
export function problemReport(problem: ApplyingProblem | EditProblem): string {
```

with:

```ts
type AnyProblem = ApplyingProblem | EditProblem | ApplicationEditProblem;

export function problemReport(problem: AnyProblem): string {
```

In `src/messages/en.ts`, replace:

```ts
function detailsOf(problem: ApplyingProblem | EditProblem): readonly string[] {
```

with:

```ts
function detailsOf(problem: AnyProblem): readonly string[] {
```

In `src/messages/en.ts`, replace:

```ts
    case "pdf-check-failed":
      return [checkMessages[problem.check]];
```

with:

```ts
    case "pdf-check-failed":
      return [checkMessages[problem.check]];
    case "application-changed-elsewhere":
      return [problem.file];
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/**/*.test.ts" src/cli/run.test.ts
pnpm run format
git add src docs
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Answer the page of an application"
```
