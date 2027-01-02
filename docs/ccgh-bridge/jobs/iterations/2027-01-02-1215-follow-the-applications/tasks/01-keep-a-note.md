---
title: Keep a note
order: 1
issue: 142
github:
  state: null
  pr: 154
  merged_at: 2027-01-02T14:07:47Z
  synced_at: 2027-01-02T14:08:02.853Z
---

# Keep a note

An application may now hold a note: one free text, such as the day of an interview or the name of a recruiter. This task adds the field
`note` to `application.json`, gives it to `application list --json`, and tells the skill that it belongs to the person. Nothing writes it
yet. A file without a note stays right, and a note is never in what is sent.

**Files**

- Modify: `src/core/jobs/application.ts`, `src/core/jobs/list-applications.ts`, `skills/prepare-application/SKILL.md`, `docs/CLI.md`
- Test: `src/core/jobs/application.test.ts`, `src/core/jobs/list-applications.test.ts`, `src/core/jobs/make-application.test.ts`,
  `src/core/jobs/edit/session.test.ts`, `src/cli/skills.test.ts`

**Interfaces**

- Consumes: nothing of this iteration.
- Produces: `note?: string` in `Application`, with its line breaks, and in `ListedApplication`.

- [ ] **Write the failing test**

In `src/core/jobs/application.test.ts`, add at the end:

```ts
test("a note keeps its lines, and nothing that a screen does not show", () => {
  const noteOf = (note: unknown) => {
    const read = readApplication(
      JSON.stringify({ ...exampleApplication, note }),
    );
    return read.ok ? read.value.note : read.problem;
  };
  assert.equal(noteOf("Call on Monday\n\tat 10"), "Call on Monday\n\tat 10");
  assert.equal(noteOf("One\r\ntwo\rthree\u0007"), "One\ntwo\nthree");
  assert.equal(noteOf(""), "");
  assert.deepEqual(noteOf(1), {
    name: "application-invalid",
    fields: ["note"],
  });
});
```

In `src/core/jobs/list-applications.test.ts`, add at the end:

```ts
test("the note is listed with the applications that have one", async () => {
  const note = "Call on Monday\nat 10";
  const disk = memoryDisk({
    "/data/applications/first/application.json": write({ note }),
    "/data/applications/second/application.json": write(),
  });
  const { applications } = await listApplications({ disk, paths });
  assert.deepEqual(applications, [
    { name: "first", cv, offer, steps, note },
    { name: "second", cv, offer, steps },
  ]);
});
```

In `src/core/jobs/make-application.test.ts`, add at the end:

```ts
test("a note is in nothing that is made to be sent or looked at", async () => {
  const it = exporter({
    [`${source}/application.json`]: JSON.stringify({
      ...exampleApplication,
      note: "Ask for Dominique",
    }),
    [`${source}/letter.txt`]: "Hello,\n",
  });
  assert.ok((await exportApplication(order, it)).ok);
  assert.ok((await previewApplication(order, it)).ok);
  const made = [...it.disk.files].filter(([path]) =>
    /\/(?:exports|previews)\//u.test(path),
  );
  assert.equal(made.length, 5);
  for (const [path, content] of made) {
    const text =
      typeof content === "string" ? content : new TextDecoder().decode(content);
    assert.doesNotMatch(text, /Dominique/u, path);
  }
});
```

In `src/core/jobs/edit/session.test.ts`, add at the end:

```ts
test("the editor keeps the note that it does not show", async () => {
  const { disk, takeFile, write, saved } = await opened();
  const note = "Call on Monday\nat 10";
  disk.files.set(path, JSON.stringify({ ...saved(), note }));
  await takeFile();
  await write("basics.label", "Tester");
  assert.deepEqual([saved().note, saved().changes.label], [note, "Tester"]);
});
```

In `src/cli/skills.test.ts`, replace:

```ts
  assert.match(text, /Never write `added`/u);
```

with:

```ts
  assert.match(text, /Never write `added`/u);
  assert.match(text, /only write `note` when they ask/u);
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/application.test.ts src/core/jobs/list-applications.test.ts src/core/jobs/make-application.test.ts
node --test src/core/jobs/edit/session.test.ts src/cli/skills.test.ts
```

Expected: the five tests fail, because `note` is a field that the format refuses, and the skill does not speak of it.

- [ ] **Write the implementation**

In `src/core/jobs/application.ts`, replace:

```ts
const applicationFormat = z.strictObject({
```

with:

```ts
/** With its line breaks. An empty one is accepted: a person may have left it in the file. */
const note = z
  .string()
  .overwrite((text) =>
    text.replace(/\r\n?/gu, "\n").replace(/[^\P{Cc}\n\t]/gu, ""),
  );

const applicationFormat = z.strictObject({
```

In `src/core/jobs/application.ts`, replace:

```ts
    .min(1),
  changes,
});
```

with:

```ts
    .min(1),
  /** What the person wants to remember. It is never in what is sent. */
  note: note.optional(),
  changes,
});
```

In `src/core/jobs/list-applications.ts`, replace:

```ts
  "cv" | "offer" | "steps"
> {
```

with:

```ts
  "cv" | "offer" | "steps" | "note"
> {
```

In `src/core/jobs/list-applications.ts`, replace:

```ts
      const { cv, offer, steps } = loaded.value;
      applications.push({ name, cv, offer, steps });
```

with:

```ts
      const { cv, offer, steps, note } = loaded.value;
      const own = note === undefined ? {} : { note };
      applications.push({ name, cv, offer, steps, ...own });
```

In `skills/prepare-application/SKILL.md`, replace:

```md
change `firstName`, `lastName` nor `contacts`. Keep all of them when they are there.
```

with:

```md
change `firstName`, `lastName` nor `contacts`. Keep all of them when they are there.

`note`, beside `steps`, is what the person wants to remember, such as the day of an interview. Keep it, and only write `note` when they ask.
```

In `docs/CLI.md`, replace:

```md
`application list` adds `applications`, with the `name`, the `cv`, the `offer` and the `steps` of each one, and `problems`, with the name of
the `application`, its `error`, and its `fields` when there are some. The last step says where an application stands. Any problem gives the
code `20`, even the name of a folder that is not accepted. Do not publish this output: it says where you apply.
```

with:

```md
`application list` adds `applications`, with the `name`, the `cv`, the `offer` and the `steps` of each one, its `note` when it has one, and
`problems`, with the name of the `application`, its `error`, and its `fields` when there are some. The last step says where an application
stands. Any problem gives the code `20`, even the name of a folder that is not accepted. Do not publish this output: it says where you apply.
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/application.test.ts src/core/jobs/list-applications.test.ts src/core/jobs/make-application.test.ts
node --test src/core/jobs/edit/session.test.ts src/cli/skills.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src skills docs
git commit -m "Keep a note"
```
