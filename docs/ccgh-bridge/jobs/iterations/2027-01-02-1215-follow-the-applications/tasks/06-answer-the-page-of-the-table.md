---
title: Answer the page of the table
order: 6
issue: 147
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.002Z
---

# Answer the page of the table

The page of the table will ask the program for the applications, and for each action. This task brings these calls, without any page: they
can be tested alone. Each answer holds the whole table, read again from the disk, with the sentence of what went wrong. The actions are done
one after the other: two quick ones on the same application never lose each other.

**Files**

- Create: `src/core/jobs/dashboard/view.ts`, `src/core/jobs/dashboard/calls.ts`
- Modify: `src/core/cv/data-paths.ts`, `src/messages/en.ts`
- Test: `src/core/jobs/dashboard/calls.test.ts`

**Interfaces**

- Consumes: `changeOne`, `addOne`, `moveToTrash`, `putBack`, `listTrash`, `openPages` and `oneAfterTheOther`, from the tasks before.
- Produces: `cvs` in `DataPaths`; `TableView`, `TableOpening`, `Row` and `TableWords`; `tableCalls(table)`, with the calls `table/open`,
  `table/read`, `table/change` (`{ name, change }`), `table/add` (the form, gives `name`), `table/trash` (`{ name }`, gives `folder`),
  `table/putBack` (`{ folder }`, gives `name`) and `table/page` (`{ kind, name }`, gives `key`); `tableWords` and `tableTexts` in
  `src/messages/en.ts`.

- [ ] **Write the failing test**

Create `src/core/jobs/dashboard/calls.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { tableTexts, tableWords } from "../../../messages/en.ts";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import { fail, succeed } from "../../result.ts";
import type { Application } from "../application.ts";
import { tableCalls } from "./calls.ts";
import type { PageOf } from "./open-pages.ts";
import type { TableOpening, TableView } from "./view.ts";

const paths = dataPaths("/data", "linux");
const path = "/data/applications/workshop/application.json";
const content = JSON.stringify(exampleApplication);
const example = {
  "/data/cvs/web.json": JSON.stringify(exampleCv),
  [path]: content,
};

type Answer = TableView & Partial<Record<"name" | "folder" | "key", unknown>>;

function opened(
  files: Record<string, string> = example,
  { locked = [] }: { locked?: string[] } = {},
) {
  const disk = memoryDisk(files, { locked });
  let now = new Date(2027, 0, 8, 23, 58);
  const asked: PageOf[] = [];
  const calls = tableCalls({
    ...{ disk, paths, words: tableWords, texts: tableTexts },
    now: () => now,
    openPage: (of) => {
      asked.push(of);
      const problem = { name: "cv-invalid", fields: ["basics.label"] } as const;
      const isBroken = of.name === "broken";
      return Promise.resolve(isBroken ? fail(problem) : succeed("7"));
    },
  });
  const ask = async (name: string, body: unknown = {}) =>
    ((await calls[`table/${name}`]?.(body)) ?? null) as Answer | null;
  return {
    ...{ disk, calls, ask, asked },
    view: async (name: string, body?: unknown) =>
      (await ask(name, body)) ?? assert.fail(name),
    change: async (change: object, name = "workshop") =>
      (await ask("change", { name, change })) ?? assert.fail(name),
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
    setTime: (date: Date) => (now = date),
  };
}

test("the page receives the applications, the CVs, its texts and today", async () => {
  const late = {
    ...{ ...exampleApplication, note: "Call\nat 10" },
    steps: [{ on: "2027-01-13", state: "interview" }],
    offer: { company: "Other Workshop", title: "Tester" },
  };
  const { view } = opened({
    ...example,
    "/data/applications/other/application.json": JSON.stringify(late),
    "/data/cvs/second.json": "{",
    "/data/cvs/notes.txt": "",
    "/data/cvs/My CV.json": "{}",
  });
  const { words, states, ...table } = (await view("open")) as TableOpening;
  const { offer, steps } = exampleApplication;
  const cv = "web";
  assert.deepEqual(table, {
    rows: [
      {
        ...{ name: "other", cv, company: "Other Workshop", title: "Tester" },
        ...{ url: "", note: "Call\nat 10", since: "in 5 days" },
        steps: late.steps,
      },
      {
        ...{ name: "workshop", cv, ...offer, note: "", since: "4 days" },
        steps,
      },
    ],
    ...{ broken: [], trash: [], cvs: ["second", "web"], today: "2027-01-08" },
    problem: null,
  });
  assert.equal(words.title, "Applications");
  assert.deepEqual(states.slice(0, 2), ["prepared", "sent"]);
});

test("without anything, the table is empty", async () => {
  const { view, disk } = opened({});
  const { rows, broken, trash, cvs } = await view("open");
  assert.deepEqual([rows, broken, trash, cvs], [[], [], [], []]);
  assert.equal(disk.files.size, 0);
});

test("how long ago is said in days of the machine", async () => {
  const { view, setTime } = opened();
  const since = async (...date: [number, number, number, number, number]) => {
    setTime(new Date(...date));
    return (await view("read")).rows[0]?.since;
  };
  assert.equal(await since(2027, 0, 4, 0, 2), "today");
  assert.equal(await since(2027, 0, 5, 0, 2), "1 day");
  assert.equal(await since(2027, 0, 3, 23, 58), "in 1 day");
  // The clocks change in between.
  assert.equal(await since(2027, 3, 4, 0, 2), "90 days");
});

test("an application that cannot be read is shown with its problem, and hides no other", async () => {
  const wrong = JSON.stringify({ ...exampleApplication, steps: [] });
  const { view } = opened({
    ...example,
    "/data/applications/wrong/application.json": wrong,
  });
  const { rows, broken } = await view("read");
  assert.equal(rows.length, 1);
  assert.deepEqual(broken, [
    {
      name: "wrong",
      message:
        "Some fields of the application are missing, empty or wrong: steps",
    },
  ]);
});

test("a step has the date of the machine, just before midnight and just after", async () => {
  const { change, saved, setTime } = opened();
  const { rows, problem } = await change({ do: "addStep", state: "sent" });
  assert.equal(problem, null);
  assert.deepEqual(rows[0]?.steps.at(-1), { on: "2027-01-08", state: "sent" });
  setTime(new Date(2027, 0, 9, 0, 2));
  await change({ do: "addStep", state: "interview" });
  assert.deepEqual(saved().steps.at(-1), {
    ...{ on: "2027-01-09", state: "interview" },
  });
});

test("changes that are asked together are all kept", async () => {
  const { change, saved } = opened();
  const write = (field: string, before: string, value: string) =>
    change({ do: "write", field, before, value });
  await Promise.all([
    change({ do: "addStep", state: "sent" }),
    write("note", "", "Call"),
    write("title", exampleApplication.offer.title, "Tester"),
  ]);
  const { steps, note, offer } = saved();
  assert.deepEqual([steps.length, note, offer.title], [2, "Call", "Tester"]);
});

test("what was not written is said, with what the file holds now", async () => {
  const { change, disk } = opened();
  const write = (value: string) =>
    change({ do: "write", field: "company", before: "Other", value });
  const other = await write("Mine");
  assert.match(other.problem?.message ?? "", /^Another program changed/u);
  assert.equal(other.rows[0]?.company, "Fictional Workshop");
  const { company: before } = exampleApplication.offer;
  const empty = { do: "write", field: "company", before, value: "" };
  assert.deepEqual((await change(empty)).problem, {
    message: "Nothing was saved. This is missing or wrong: the company.",
    fields: ["company"],
  });
  assert.equal(disk.files.get(path), content);
  const gone = await change({ do: "addStep", state: "sent" }, "absent");
  assert.match(gone.problem?.message ?? "", /no longer there/u);
});

test("an application is added, and the table shows it", async () => {
  const { view } = opened();
  const form = {
    ...{ cv: "web", company: "Other Workshop", title: "Tester" },
    ...{ url: "", on: "2027-01-07" },
  };
  const added = await view("add", { ...form, state: "sent" });
  assert.equal(added.name, "other-workshop-tester");
  assert.deepEqual(
    added.rows.map(({ name }) => name),
    ["other-workshop-tester", "workshop"],
  );
  const wrong = { ...form, state: "sent", title: " ", on: "" };
  const { name, problem, rows } = await view("add", wrong);
  assert.deepEqual([name, rows.length], [null, 2]);
  assert.deepEqual(problem, {
    message: "Nothing was saved. This is missing or wrong: the job, the date.",
    fields: ["title", "on"],
  });
});

test("an application goes to the trash, and comes back", async () => {
  const { view, disk } = opened();
  const before = new Map(disk.files);
  const moved = await view("trash", { name: "workshop" });
  const folder = "2027-01-08_235800_workshop";
  assert.deepEqual(
    [moved.folder, moved.rows, moved.problem],
    [folder, [], null],
  );
  const label = "Full stack developer, Fictional Workshop";
  assert.deepEqual(moved.trash, [{ folder, label, on: "2027-01-08" }]);
  const back = await view("putBack", { folder });
  assert.deepEqual([back.name, back.trash], ["workshop", []]);
  assert.deepEqual(disk.files, before);
  const again = await view("putBack", { folder });
  assert.equal(again.name, null);
  assert.match(again.problem?.message ?? "", /no longer there/u);
});

test("what is held does not move, and the page says it", async () => {
  const { view } = opened(example, { locked: [path] });
  const { folder, problem, rows } = await view("trash", { name: "workshop" });
  assert.deepEqual([folder, rows.length], [null, 1]);
  assert.match(problem?.message ?? "", /^Another program holds/u);
});

test("a page is opened for an application or a CV, or says why it cannot be", async () => {
  const { view, asked } = opened();
  const workshop = { kind: "application", name: "workshop" };
  assert.equal((await view("page", workshop)).key, "7");
  assert.equal((await view("page", { kind: "cv", name: "web" })).key, "7");
  const broken = await view("page", { kind: "application", name: "broken" });
  assert.deepEqual(
    [broken.key, broken.problem],
    [
      null,
      {
        message:
          "Some fields of the CV are missing, empty or wrong: basics.label",
        fields: [],
      },
    ],
  );
  assert.equal(asked.length, 3);
});

test("a call that is not written as the page does is refused, and touches nothing", async () => {
  const { ask, disk, asked } = opened();
  const step = { do: "addStep", state: "sent" };
  const wrong: [string, unknown][] = [
    ["change", null],
    ["change", { name: "workshop" }],
    ["change", { change: step }],
    ["change", { name: "workshop", change: { ...step, on: "2027-01-01" } }],
    ["change", { name: "workshop", change: step, path: "/data" }],
    ["add", { company: "Mine" }],
    ["trash", { name: ["workshop"] }],
    ["putBack", {}],
    ["page", { kind: "theme", name: "default" }],
    ["page", "workshop"],
  ];
  for (const [name, body] of wrong) assert.equal(await ask(name, body), null);
  const first = [...disk.files].map(([it]) => it);
  for (const name of ["../cvs", "..", "/data/cvs/web.json"]) {
    for (const [call, body] of [
      ["change", { name, change: step }],
      ["trash", { name }],
      ["putBack", { folder: name }],
    ] as const) {
      const answer = await ask(call, body);
      assert.notEqual(answer?.problem ?? null, null, `${call} ${name}`);
    }
  }
  assert.deepEqual([...disk.files.keys()], first);
  assert.deepEqual(asked, []);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/dashboard/calls.test.ts
```

Expected: it fails, because `calls.ts` and the texts of the table do not exist.

- [ ] **Write the implementation**

In `src/core/cv/data-paths.ts`, replace:

```ts
export interface DataPaths {
```

with:

```ts
export interface DataPaths {
  readonly cvs: string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    cv: (name) => join(folder, "cvs", `${name}.json`),
```

with:

```ts
    cvs: join(folder, "cvs"),
    cv: (name) => join(folder, "cvs", `${name}.json`),
```

Create `src/core/jobs/dashboard/view.ts`:

```ts
import type { State, Step } from "../application.ts";

/** An application, as the table shows it. Its texts come from anybody: they are only ever text. */
export interface Row {
  /** The name of its folder. */
  readonly name: string;
  readonly cv: string;
  readonly company: string;
  readonly title: string;
  /** Empty when there is none, as the note. */
  readonly url: string;
  readonly note: string;
  /** The last one says where it stands. */
  readonly steps: readonly Step[];
  /** How long ago this last step was. */
  readonly since: string;
}

/** What the page shows after each call. */
export interface TableView {
  /** The latest first. */
  readonly rows: readonly Row[];
  /** The applications that cannot be read, with the reason. */
  readonly broken: readonly {
    readonly name: string;
    readonly message: string;
  }[];
  readonly trash: readonly {
    readonly folder: string;
    readonly label: string;
    /** When it left the table. */
    readonly on: string;
  }[];
  /** The names of the CVs. */
  readonly cvs: readonly string[];
  /** The date of the machine, such as 2027-01-08. */
  readonly today: string;
  /** Why the last call changed nothing, or null. */
  readonly problem: {
    readonly message: string;
    /** What has to be written again: `company`, `title`, `url` or `on`. */
    readonly fields: readonly string[];
  } | null;
}

/** What the page receives once, when it opens. */
export interface TableOpening extends TableView {
  /** In the order of the menus. */
  readonly states: readonly State[];
  readonly words: TableWords;
}

export interface TableWords {
  readonly title: string;
  readonly search: string;
  /** Said in the box of the search while it is empty. */
  readonly searchHint: string;
  readonly columns: Readonly<
    Record<"company" | "title" | "state" | "on", string>
  >;
  readonly states: Readonly<Record<State, string>>;
  readonly all: string;
  /** Said when there is no application at all. */
  readonly none: string;
  /** Said when the search and the steps leave nothing. */
  readonly noMatch: string;
  readonly failed: string;
  readonly stopped: string;
}
```

Create `src/core/jobs/dashboard/calls.ts`:

```ts
import { z } from "zod";
import { dayOf } from "../../cv/history.ts";
import type { Calls } from "../../cv/edit/page-server.ts";
import type { CvStore } from "../../cv/load-cv.ts";
import { isName } from "../../cv/name.ts";
import { oneAfterTheOther } from "../../in-turn.ts";
import type { Result } from "../../result.ts";
import { lastStep, states } from "../application.ts";
import type { ApplicationEditProblem } from "../edit/problems.ts";
import {
  listApplications,
  type BrokenApplication,
  type ListedApplication,
} from "../list-applications.ts";
import { addOne, newApplication, type AddingProblem } from "./add-one.ts";
import { changeOne, tableChange } from "./change-one.ts";
import type { PageOf } from "./open-pages.ts";
import { listTrash, moveToTrash, putBack } from "./trash.ts";
import type { Row, TableOpening, TableView, TableWords } from "./view.ts";

export type TableProblem = ApplicationEditProblem | AddingProblem;

/** `P` is what can prevent the opening of a page. */
export interface Table<P> extends CvStore {
  readonly now: () => Date;
  readonly words: TableWords;
  /** The sentences of the page. */
  readonly texts: {
    readonly problem: (problem: TableProblem) => string;
    readonly opening: (problem: P) => string;
    readonly broken: (broken: BrokenApplication) => string;
    /** How long ago a step was. A date to come has a negative number of days. */
    readonly since: (days: number) => string;
  };
  /** Opens the page of an application or of a CV, and gives its key. */
  readonly openPage: (of: PageOf) => Promise<Result<string, P>>;
}

const asked = {
  change: z.strictObject({ name: z.string(), change: tableChange }),
  add: newApplication,
  trash: z.strictObject({ name: z.string() }),
  putBack: z.strictObject({ folder: z.string() }),
  page: z.strictObject({
    kind: z.enum(["application", "cv"]),
    name: z.string(),
  }),
};

/** What the page of the table may ask. Each answer holds the whole table, as the files are now. */
export function tableCalls<P>(table: Table<P>): Calls {
  const { disk, paths, now, words, texts, openPage } = table;
  const today = () => dayOf(now());
  const inTurn = oneAfterTheOther();

  async function view(problem: TableView["problem"] = null) {
    const { applications, problems } = await listApplications(table);
    const names = await disk.readNames(paths.cvs);
    const trash = await listTrash(table);
    const view: TableView = {
      rows: applications.map((it) => rowOf(it, today(), texts.since)),
      broken: problems.map((it) => ({
        ...{ name: it.application, message: texts.broken(it) },
      })),
      trash: trash.map(({ folder, name, on, offer }) => {
        const label =
          offer === null ? name : `${offer.title}, ${offer.company}`;
        return { folder, label, on };
      }),
      cvs: names
        .filter((it) => it.endsWith(".json"))
        .map((it) => it.slice(0, -".json".length))
        .filter(isName),
      ...{ today: today(), problem },
    };
    return view;
  }

  const sayNo = (problem: TableProblem) => ({
    message: texts.problem(problem),
    fields: fieldsOf(problem),
  });

  /** The table, with what an action gives under this name, or null and the reason. */
  async function after<V>(key: string, result: Result<V, TableProblem>) {
    return result.ok
      ? { ...(await view()), [key]: result.value }
      : { ...(await view(sayNo(result.problem))), [key]: null };
  }

  /** A call that only accepts this format. They are done one after the other. */
  const call =
    <T>(format: z.ZodType<T>, act: (body: T) => Promise<object>) =>
    async (body: unknown) => {
      const { success, data } = format.safeParse(body);
      return success ? await inTurn(() => act(data)) : null;
    };

  return {
    "table/open": async () => {
      const opening: TableOpening = { ...(await view()), states, words };
      return opening;
    },
    "table/read": () => view(),
    "table/change": call(asked.change, async ({ name, change }) => {
      const store = { disk, paths, today: today() };
      const problem = await changeOne(name, change, store);
      return await view(problem && sayNo(problem));
    }),
    "table/add": call(asked.add, async (form) =>
      after("name", await addOne(form, table)),
    ),
    "table/trash": call(asked.trash, async ({ name }) =>
      after("folder", await moveToTrash(name, table)),
    ),
    "table/putBack": call(asked.putBack, async ({ folder }) =>
      after("name", await putBack(folder, table)),
    ),
    "table/page": call(asked.page, async (of) => {
      const page = await openPage(of);
      if (page.ok) return { ...(await view()), key: page.value };
      const message = texts.opening(page.problem);
      return { ...(await view({ message, fields: [] })), key: null };
    }),
  };
}

function rowOf(
  { name, cv, offer, steps, note = "" }: ListedApplication,
  today: string,
  since: (days: number) => string,
): Row {
  const { company, title, url = "" } = offer;
  // Both are read as if they were in the same place, where each day has 24 hours.
  const time = Date.parse(today) - Date.parse(lastStep(steps).on);
  const days = Math.round(time / 86_400_000);
  return { name, cv, company, title, url, note, steps, since: since(days) };
}

/** The name of each field on the page: the end of the one in the file. */
function fieldsOf(problem: TableProblem): readonly string[] {
  return problem.name === "application-invalid"
    ? problem.fields.map((field) => field.replace(/^.*\./u, ""))
    : [];
}
```

In `src/messages/en.ts`, replace:

```ts
import type { ApplicationList } from "../core/jobs/list-applications.ts";
```

with:

```ts
import type { Table } from "../core/jobs/dashboard/calls.ts";
import type { TableWords } from "../core/jobs/dashboard/view.ts";
import type { ApplicationList } from "../core/jobs/list-applications.ts";
```

In `src/messages/en.ts`, replace:

```ts
export function letterReport(count: number, most: number): string {
```

with:

```ts
/** What the page of the table shows. */
export const tableWords: TableWords = {
  title: "Applications",
  search: "Search",
  searchHint: "A company, a job or a note",
  columns: { company: "Company", title: "Job", state: "Step", on: "Since" },
  states: {
    ...{ prepared: "Prepared", sent: "Sent", interview: "Interview" },
    ...{ accepted: "Accepted", refused: "Refused", dropped: "Dropped" },
  },
  all: "All",
  none: "No application yet. Ask Claude to prepare one, or add one that you sent yourself.",
  noMatch: "No application matches.",
  ...{ failed: editorWords.failed, stopped: editorWords.stopped },
};

const fieldNames: Readonly<Record<string, string>> = {
  ...{ company: "the company", title: "the job", on: "the date" },
  url: "the link, which starts with https:// or http://",
  steps: "the last step, which cannot be removed",
};

/** The sentences of the page of the table. */
export const tableTexts: Table<AnyProblem>["texts"] = {
  problem: (problem) => {
    switch (problem.name) {
      case "application-invalid": {
        const fields = problem.fields.map((it) => it.replace(/^.*\./u, ""));
        const names = fields.map((it) => fieldNames[it] ?? it);
        return `Nothing was saved. This is missing or wrong: ${names.join(", ")}.`;
      }
      case "application-changed-elsewhere":
        return "Another program changed this application meanwhile. Nothing was replaced: look at it, then do it again.";
      case "application-not-found":
      case "application-name-invalid":
        return "This application is no longer there.";
      default:
        return errorMessages[problem.name];
    }
  },
  opening: (problem) =>
    [errorMessages[problem.name], detailsOf(problem).join(", ")]
      .filter(Boolean)
      .join(" "),
  broken: ({ error, fields = [] }) =>
    [errorMessages[error], fields.join(", ")].filter(Boolean).join(" "),
  since: (days) => {
    if (days === 0) return "today";
    const count = Math.abs(days);
    const text = `${String(count)} ${count === 1 ? "day" : "days"}`;
    return days > 0 ? text : `in ${text}`;
  },
};

export function letterReport(count: number, most: number): string {
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/dashboard/calls.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Answer the page of the table"
```
