---
title: Change one thing of an application
order: 2
issue: 143
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.002Z
---

# Change one thing of an application

The table will change a step, a date, a note, a company, a job or a link, while Claude or the editor may write the same file. This task
brings the function that does it: it reads the file again, changes one thing, checks the whole, and replaces the file in one step. What the
page wants to change goes with what it saw. When the file no longer says the same, nothing is written. No page calls it yet.

**Files**

- Create: `src/core/jobs/dashboard/change-one.ts`
- Modify: `src/core/jobs/application.ts`
- Test: `src/core/jobs/dashboard/change-one.test.ts`

**Interfaces**

- Consumes: `note` of `Application`, from the task before, and `ApplicationEditProblem`.
- Produces: `states`, `State` and `Step` in `application.ts`; `tableChange` (the format of what a page sends), `TableChange`, and
  `changeOne(name, change, { disk, paths, today })`, which gives what prevented the change, or null.

- [ ] **Write the failing test**

Create `src/core/jobs/dashboard/change-one.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import type { Application } from "../application.ts";
import { changeOne, tableChange, type TableChange } from "./change-one.ts";

const path = "/data/applications/workshop/application.json";
const paths = dataPaths("/data", "linux");
const { offer, steps } = exampleApplication;
const [prepared = assert.fail()] = steps;
const sent = { on: "2027-01-05", state: "sent" } as const;

function opened(changes: Partial<Application> = {}, locked: string[] = []) {
  const first = { ...exampleApplication, ...changes };
  const disk = memoryDisk({ [path]: JSON.stringify(first) }, { locked });
  return {
    ...{ disk, first },
    change: (asked: TableChange, name = "workshop") =>
      changeOne(name, asked, { disk, paths, today: "2027-01-08" }),
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
  };
}

const elsewhere = {
  ...{ name: "application-changed-elsewhere", file: "application.json" },
  refused: null,
};

test("another step goes at the end, with the date of the machine", async () => {
  const { change, saved, first } = opened({ note: "Call" });
  assert.equal(await change({ do: "addStep", state: "interview" }), null);
  const added = { on: "2027-01-08", state: "interview" };
  assert.deepEqual(saved(), { ...first, steps: [prepared, added] });
});

test("the step that an application has already is not written twice", async () => {
  const { change, disk } = opened();
  const before = disk.files.get(path);
  assert.equal(await change({ do: "addStep", state: "prepared" }), null);
  assert.equal(disk.files.get(path), before);
});

test("the date of a step is corrected, and a step is removed, but not the only one", async () => {
  const { change, saved, first } = opened({ steps: [prepared, sent] });
  const on = "2027-01-06";
  const late = { do: "dateStep", at: 1, step: sent, on } as const;
  assert.equal(await change(late), null);
  const moved = { ...sent, on };
  assert.deepEqual(saved(), { ...first, steps: [prepared, moved] });
  assert.equal(await change({ do: "removeStep", at: 0, step: prepared }), null);
  assert.deepEqual(saved().steps, [moved]);
  assert.deepEqual(await change({ do: "removeStep", at: 0, step: moved }), {
    ...{ name: "application-invalid", fields: ["steps"] },
  });
  assert.deepEqual(saved().steps, [moved]);
});

test("the company, the job, the link and the note are written, and nothing else", async () => {
  const { change, saved, first } = opened();
  const write = (field: "company" | "title" | "url", value: string) =>
    change({ do: "write", field, before: offer[field] ?? "", value });
  assert.equal(await write("company", "  Other Workshop "), null);
  assert.equal(await write("title", "Tester"), null);
  assert.equal(await write("url", "https://jobs.example.com/43"), null);
  const note = "Call on Monday\nat 10";
  const noted = { do: "write", field: "note", before: "", value: note };
  assert.equal(await change(tableChange.parse(noted)), null);
  const url = "https://jobs.example.com/43";
  const changed = { company: "Other Workshop", title: "Tester", url };
  assert.deepEqual(saved(), { ...first, offer: changed, note });
});

test("a link and a note that are emptied leave the file", async () => {
  const { change, saved } = opened({ note: "Call" });
  const empty = (field: "url" | "note", before = "") =>
    change({ do: "write", field, before, value: " " });
  assert.equal(await empty("url", offer.url), null);
  assert.equal(await empty("note", "Call"), null);
  const { company, title } = offer;
  assert.deepEqual(saved(), {
    ...exampleApplication,
    offer: { company, title },
  });
});

test("what the format refuses is not written", async () => {
  const { change, disk } = opened();
  const before = disk.files.get(path);
  const refused = async (field: "company" | "title" | "url", value: string) => {
    const asked = { do: "write", field, before: offer[field] ?? "", value };
    return await change(tableChange.parse(asked));
  };
  for (const [field, value] of [
    ["company", " "],
    ["title", ""],
    ["url", "javascript:alert(1)"],
  ] as const) {
    assert.deepEqual(await refused(field, value), {
      ...{ name: "application-invalid", fields: [`offer.${field}`] },
    });
  }
  assert.equal(disk.files.get(path), before);
});

test("what somebody else wrote since stays, and what the page did not see is not replaced", async () => {
  const { change, saved, disk, first } = opened();
  const other = { ...first, changes: { label: "Tester" }, note: "From Claude" };
  disk.files.set(path, JSON.stringify({ ...other, steps: [prepared, sent] }));
  assert.equal(await change({ do: "addStep", state: "interview" }), null);
  const added = { on: "2027-01-08", state: "interview" };
  const now = { ...other, steps: [prepared, sent, added] };
  assert.deepEqual(saved(), now);

  for (const asked of [
    { do: "write", field: "note", before: "", value: "Mine" },
    { do: "removeStep", at: 1, step: prepared },
    { do: "removeStep", at: 3, step: sent },
    { do: "dateStep", at: 2, step: sent, on: "2027-01-01" },
  ]) {
    assert.deepEqual(await change(tableChange.parse(asked)), elsewhere);
  }
  assert.deepEqual(saved(), now);
  const same = { do: "write", field: "note", before: "", value: other.note };
  assert.equal(await change(tableChange.parse(same)), null);
});

test("nothing is written in a file that is gone, that cannot be read, or that is held", async () => {
  const asked = { do: "addStep", state: "sent" } as const;
  const gone = opened();
  gone.disk.files.delete(path);
  assert.deepEqual(await gone.change(asked), { name: "application-not-found" });
  assert.equal(gone.disk.files.size, 0);

  const broken = opened();
  broken.disk.files.set(path, "{");
  assert.deepEqual(await broken.change(asked), {
    name: "application-unreadable",
  });
  assert.equal(broken.disk.files.get(path), "{");

  const held = opened({}, [path]);
  assert.deepEqual(await held.change(asked), { name: "output-locked" });
  assert.deepEqual(held.saved(), held.first);
  for (const name of ["../cvs/web", "", "My job", "con"]) {
    assert.deepEqual(await held.change(asked, name), {
      name: "application-name-invalid",
    });
  }
});

test("a page can only ask for these changes", () => {
  for (const wrong of [
    null,
    { do: "addStep", state: "won" },
    { do: "addStep", state: "sent", on: "2027-01-01" },
    { do: "dateStep", at: 0, step: prepared, on: "2027-02-30" },
    { do: "write", field: "cv", before: "web", value: "other" },
    { do: "write", field: "note", value: "Mine" },
  ]) {
    assert.equal(tableChange.safeParse(wrong).success, false);
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/dashboard/change-one.test.ts
```

Expected: it fails, because `change-one.ts` does not exist.

- [ ] **Write the implementation**

In `src/core/jobs/application.ts`, replace:

```ts
/** With its line breaks. An empty one is accepted: a person may have left it in the file. */
```

with:

```ts
/** Where an application may stand, in the order of the ordinary ones. */
export const states = [
  "prepared",
  "sent",
  "interview",
  "accepted",
  "refused",
  "dropped",
] as const;

export type State = (typeof states)[number];

export const step = z.strictObject({
  on: z.iso.date(),
  state: z.enum(states),
});

export type Step = z.output<typeof step>;

/** With its line breaks. An empty one is accepted: a person may have left it in the file. */
```

In `src/core/jobs/application.ts`, replace:

```ts
  steps: z
    .array(
      z.strictObject({
        on: z.iso.date(),
        state: z.enum([
          "prepared",
          "sent",
          "interview",
          "accepted",
          "refused",
          "dropped",
        ]),
      }),
    )
    .min(1),
```

with:

```ts
  steps: z.array(step).min(1),
```

Create `src/core/jobs/dashboard/change-one.ts`:

```ts
import { z } from "zod";
import type { CvStore } from "../../cv/load-cv.ts";
import { isSame } from "../../json.ts";
import {
  lastStep,
  readApplication,
  states,
  step,
  writeApplication,
  type Application,
  type Step,
} from "../application.ts";
import type { ApplicationEditProblem } from "../edit/problems.ts";
import { loadApplication } from "../load-application.ts";

const at = z.int().min(0);

/** What the table may change. Each change says what the page saw: nothing else is ever replaced. */
export const tableChange = z.discriminatedUnion("do", [
  /** Today. */
  z.strictObject({ do: z.literal("addStep"), state: z.enum(states) }),
  z.strictObject({
    ...{ do: z.literal("dateStep"), at, step },
    on: z.iso.date(),
  }),
  z.strictObject({ do: z.literal("removeStep"), at, step }),
  z.strictObject({
    do: z.literal("write"),
    field: z.enum(["company", "title", "url", "note"]),
    /** Empty when there was none. */
    before: z.string(),
    value: z.string(),
  }),
]);

export type TableChange = z.output<typeof tableChange>;

/** Changes one thing in an application, as its file holds it now. Gives what prevented it, or null. */
export async function changeOne(
  name: string,
  change: TableChange,
  { today, ...store }: CvStore & { readonly today: string },
): Promise<ApplicationEditProblem | null> {
  const loaded = await loadApplication(name, store);
  if (!loaded.ok) return loaded.problem;
  const changed = changeIn(loaded.value, change, today);
  if (changed === null) {
    const file = "application.json";
    return { name: "application-changed-elsewhere", file, refused: null };
  }
  const checked = readApplication(writeApplication(changed));
  if (!checked.ok) return checked.problem;
  if (isSame(checked.value, loaded.value)) return null;
  const path = store.paths.application(name);
  const content = writeApplication(checked.value);
  const isWritten = await store.disk.replaceFile(path, content);
  return isWritten ? null : { name: "output-locked" };
}

/** Null when the application is no longer as the page saw it. */
function changeIn(
  application: Application,
  change: TableChange,
  today: string,
): Application | null {
  const { steps } = application;
  switch (change.do) {
    case "addStep": {
      const { state } = change;
      return lastStep(steps).state === state
        ? application
        : { ...application, steps: [...steps, { on: today, state }] };
    }
    case "dateStep":
      return changeStep(application, change, [
        { on: change.on, state: change.step.state },
      ]);
    case "removeStep":
      return changeStep(application, change, []);
    case "write":
      return write(application, change);
  }
}

function changeStep(
  application: Application,
  { at, step }: { readonly at: number; readonly step: Step },
  next: readonly Step[],
): Application | null {
  const steps = application.steps.toSpliced(at, 1, ...next);
  return isSame(application.steps[at], step) ? { ...application, steps } : null;
}

function write(
  application: Application,
  { field, before, value }: Extract<TableChange, { do: "write" }>,
): Application | null {
  const { offer, note: known = "", ...others } = application;
  const now = field === "note" ? known : (offer[field] ?? "");
  if (now === value) return application;
  if (now !== before) return null;
  // The spaces around a name are never meant. Those of a note may be.
  const text = value.trim();
  if (field === "note") {
    return { ...others, offer, ...(text === "" ? {} : { note: value }) };
  }
  if (field === "url" && text === "") {
    const { company, title } = offer;
    return { ...application, offer: { company, title } };
  }
  return { ...application, offer: { ...offer, [field]: text } };
}
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/dashboard/change-one.test.ts src/core/jobs/application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Change one thing of an application"
```
