---
title: Translate the delivered documents
order: 4
issue: 23
github:
  state: closed
  pr: 28
  merged_at: 2026-12-29T22:34:18Z
  synced_at: 2026-12-29T23:02:58.802Z
---

# Translate the delivered documents

The decisions, the fix record, the page of the `app` domain and the eight documents of the delivered skeleton are in French. This task
translates them, without changing what ccgh and its robot wrote in them. It is a task of its own because it touches no code, and
because these documents are records: the translation says what they said, no more.

**Files**

- Modify: `docs/ccgh-bridge/app/iterations/2026-12-29-1330-skeleton/`: `brainstorm.md`, `spec.md` and the six files of `tasks/`
- Modify: `docs/ccgh-bridge/app/decisions/001-pnpm-11-until-its-support-ends.md` and `002-the-tools-that-check-the-code.md`
- Modify: `docs/ccgh-bridge/app/fixes/2026-12-29-2049-choose-the-mit-license.md`
- Modify: `docs/ccgh-bridge/app/index.md`

**Interfaces**

- Consumes: the English sentences of tasks 1 to 3. A code block that quotes a French sentence takes the English one.
- Produces: documents without accents, which task 5 needs to turn its check on.

**Criteria**

- [ ] In the front matter, only `title` and `summary` have changed.
- [ ] The comparison below finds no difference, or each difference is explained in the pull request.
- [ ] `ccgh validate` returns 0.
- [ ] The commit of the skeleton holds nothing else than the skeleton.
- [ ] The only accents left are those of the invented company, in the tests that tasks 2 and 4 of the skeleton quote.

**How to translate**

- With `Edit`, never `Write` nor a shell command: ccgh checks what the two tools write, and refuses the rest.
- A passage never holds a line that starts with `status:`, `issue:`, `state:`, `pr:` or another field of the robot, even in a code
  block: ccgh refuses it. The edit stops above that line and starts again below it.
- The dates, versions, numbers, links, file names and checkboxes stay as they are. So does a fact that is no longer true, such as the
  name `src/messages/fr.ts`: these documents are dated.
- In a code block, only the French is translated: sentences, invented names, pages. The code itself does not change.
- The heading of the criteria becomes `**Criteria**`. The bridge then ends the section above it there, so the body of the issue gets
  shorter: it held the whole task by accident.

- [ ] **Write the comparison** in a temporary folder, outside the repository, as `compare.mjs`. It compares each document with the one
  of `origin/main`:

```js
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const all = (text, pattern) =>
  [...text.matchAll(pattern)].map(([whole, group]) => group ?? whole);

/** What a translation must keep, as a list of short facts. */
function facts(text) {
  const front = text.split(/^---$/m)[1].split("\n");
  return [
    ...front.filter((line) => !/^(title|summary):/.test(line)),
    ...all(text, /\]\(([^)]+)\)/g).map((it) => `link ${it}`),
    ...all(text, /https?:\/\/[^\s)>"'`]+/g),
    ...all(text, /\d+(?:[.:-]\d+)*/g).map((it) => `number ${it}`),
    ...all(text, /`([!-_a-~]+)`/g).map((it) => `code ${it}`),
    ...all(text, /^ *(?:`{3,4}\w*|- \[[ x]\]|#+(?= )|\|(?=.*\|$))/gm).map(
      (it) => `shape ${it.trim()}`,
    ),
  ];
}

let differences = 0;
for (const file of process.argv.slice(2)) {
  const before = facts(
    execFileSync("git", ["show", `origin/main:${file}`], { encoding: "utf8" }),
  );
  const after = facts(readFileSync(file, "utf8"));
  for (const fact of new Set([...before, ...after])) {
    const count = (list) => list.filter((it) => it === fact).length;
    if (count(before) === count(after)) continue;
    differences += 1;
    console.log(`${file}: ${fact}: ${count(before)} before, ${count(after)} after`);
  }
}
console.log(`${differences} differences`);
```

- [ ] **Translate the skeleton**, then compare it:

```
node <temporary folder>/compare.mjs $(git ls-files docs/ccgh-bridge/app/iterations/2026-12-29-1330-skeleton)
```

- [ ] **Read it again**, page by page, next to the French: `git diff --word-diff origin/main -- <file>`.

- [ ] **Commit the skeleton, alone**

```
git add docs/ccgh-bridge/app/iterations/2026-12-29-1330-skeleton
```

```
git commit -m "Translate the delivered skeleton"
```

- [ ] **Translate the decisions, the fix record and the page of the domain**, compare them and read them again the same way.

- [ ] **Run everything**: `ccgh validate` and `pnpm run check` return 0.

- [ ] **Commit the rest**

```
git add docs/ccgh-bridge/app/decisions docs/ccgh-bridge/app/fixes docs/ccgh-bridge/app/index.md
```

```
git commit -m "Translate the decisions, the fix record and the page of the domain"
```

Once pushed, the bridge writes the English body of issues 2 to 7. Their titles, and the whole of issue 18, stay as they are.
