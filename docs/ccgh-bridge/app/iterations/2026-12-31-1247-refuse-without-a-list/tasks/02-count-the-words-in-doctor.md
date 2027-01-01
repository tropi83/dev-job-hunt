---
title: Count the words in doctor
order: 2
issue: 70
github:
  state: closed
  pr: 72
  merged_at: 2027-01-01T11:06:22Z
  synced_at: 2027-01-01T11:09:39.357Z
---

# Count the words in doctor

The guard refuses a commit when `guard-words.txt` is missing from the data folder. `doctor` is where a person looks at this folder, so it now
says whether the list is there and how many words it holds. A list that is too short is then easy to notice. It never shows a word. A
missing list is not a problem for `doctor`: a person who only makes their CV has no use for it, so the exit code does not change.

**Files**

- Modify: `src/core/guard-words.ts`, `src/cli/run.ts`, `src/messages/en.ts`, `docs/CLI.md`
- Test: `src/cli/run.test.ts`

**Interfaces**

- Consumes, from `src/core/guard-words.ts`: `guardWordsFile`, `guardWordsPath(folder, platform): string`, and
  `readGuardWords(content: Uint8Array): string[] | null`. From the port `Disk`: `readBytes(path): Promise<Uint8Array | null>`.
- Produces: `checkGuardWords(path: string, disk: Disk): Promise<GuardWordsReport>`, where `GuardWordsReport` is
  `{ exists: boolean; count: number | null }`. The JSON of `doctor` has the field `guardWords`, which is this report, or `null` when the data
  folder has a problem.

- [ ] **Write the failing test**

In `src/cli/run.test.ts`, replace:

```ts
  const ports = machine("/data", ["/data"]);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nGoogle Chrome: 1\.2\.3\nEverything is ready\.\n$/,
  );
```

with:

```ts
  const disk = memoryDisk({ "/data/guard-words.txt": "zorglub\n" });
  const ports = machine("/data", ["/data"], disk);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nGoogle Chrome: 1\.2\.3\nWords that the guard refuses: 1\nEverything is ready\.\n$/,
  );
```

In `src/cli/run.test.ts`, replace:

```ts
      leftovers: [],
    },
  );
});
```

with:

```ts
      leftovers: [],
      guardWords: { exists: true, count: 1 },
    },
  );
});

const guardWordsScenarios: [
  string,
  string | Uint8Array | null,
  RegExp,
  object,
][] = [
  [
    "holds two words",
    "# Companies\nzorglub\nSociété Inventée\n",
    /refuses: 2\n/,
    { exists: true, count: 2 },
  ],
  [
    "holds no word",
    "# Companies\n",
    /refuses: none, guard-words\.txt holds no word\n/,
    { exists: true, count: 0 },
  ],
  [
    "is missing",
    null,
    /refuses: no guard-words\.txt\. You only need it to commit/,
    { exists: false, count: null },
  ],
  [
    "is in UTF-16",
    Buffer.from("zorglub\n", "utf16le"),
    /refuses: unknown, guard-words\.txt is not in UTF-8/,
    { exists: true, count: null },
  ],
];

for (const [state, list, line, guardWords] of guardWordsScenarios) {
  test(`doctor says that the list of the guard ${state}, never its words, and all is ready`, async () => {
    const disk = memoryDisk(
      list === null ? {} : { "/data/guard-words.txt": list },
    );
    const ports = machineWith({}, { disk });
    const text = await run(["doctor"], ports);
    assert.equal(text.exitCode, exitCodes.ok);
    assert.match(text.stdout, line);
    assert.match(text.stdout, /Everything is ready\.\n$/);

    const json = await run(["doctor", "--json"], ports);
    assert.equal(json.exitCode, exitCodes.ok);
    const report = JSON.parse(json.stdout) as Record<string, unknown>;
    assert.deepEqual(report["guardWords"], guardWords);
    assert.equal(report["ok"], true);
    assert.doesNotMatch(text.stdout + json.stdout, /zorglub|inventée/i);
  });
}
```

In `src/cli/run.test.ts`, replace:

```ts
  assert.doesNotMatch(text.stdout, /ready/);

  const json = await run(["doctor", "--json"], ports);
  const { errors, browser } = JSON.parse(json.stdout) as Record<
    string,
    unknown
  >;
  assert.deepEqual(errors, ["data-dir-relative", "browser-not-found"]);
  assert.equal(browser, null);
```

with:

```ts
  assert.doesNotMatch(text.stdout, /ready|guard/);

  const json = await run(["doctor", "--json"], ports);
  const { errors, browser, guardWords } = JSON.parse(json.stdout) as Record<
    string,
    unknown
  >;
  assert.deepEqual(errors, ["data-dir-relative", "browser-not-found"]);
  assert.equal(browser, null);
  assert.equal(guardWords, null);
```

- [ ] **Run it to verify it fails**

```
node --test src/cli/run.test.ts
```

Expected: six tests fail, the four new ones and the two that changed. `doctor` has neither the line nor the field yet.

- [ ] **Write the implementation**

In `src/core/guard-words.ts`, replace:

```ts
import { posix, win32 } from "node:path";
```

with:

```ts
import { posix, win32 } from "node:path";
import type { Disk } from "./disk.ts";
```

In `src/core/guard-words.ts`, replace:

```ts
function decode(content: Uint8Array): string | null {
```

with:

```ts
export interface GuardWordsReport {
  readonly exists: boolean;
  /** How many words are read, or null when none can be. */
  readonly count: number | null;
}

/** What may be said of the list. The words themselves never leave this function. */
export async function checkGuardWords(
  path: string,
  disk: Disk,
): Promise<GuardWordsReport> {
  const content = await disk.readBytes(path);
  if (content === null) return { exists: false, count: null };
  return { exists: true, count: readGuardWords(content)?.length ?? null };
}

function decode(content: Uint8Array): string | null {
```

In `src/cli/run.ts`, replace:

```ts
import type { ErrorName } from "../core/error-names.ts";
```

with:

```ts
import type { ErrorName } from "../core/error-names.ts";
import { checkGuardWords, guardWordsPath } from "../core/guard-words.ts";
```

In `src/cli/run.ts`, replace:

```ts
    problem === null ? await findLeftovers({ disk, paths }) : [];
```

with:

```ts
    problem === null ? await findLeftovers({ disk, paths }) : [];
  const guardWords =
    problem === null
      ? await checkGuardWords(guardWordsPath(location.path, platform), disk)
      : null;
```

In `src/cli/run.ts`, replace:

```ts
      ? toJson(errors, { dataDir, browser, leftovers })
      : `${doctorReport({ dataDir: report, browserVersion, leftovers })}\n`,
```

with:

```ts
      ? toJson(errors, { dataDir, browser, leftovers, guardWords })
      : `${doctorReport({ dataDir: report, browserVersion, leftovers, guardWords })}\n`,
```

In `src/messages/en.ts`, replace:

```ts
import type { ErrorName } from "../core/error-names.ts";
```

with:

```ts
import type { ErrorName } from "../core/error-names.ts";
import { guardWordsFile, type GuardWordsReport } from "../core/guard-words.ts";
```

In `src/messages/en.ts`, replace:

```ts
  readonly leftovers: readonly string[];
}
```

with:

```ts
  readonly leftovers: readonly string[];
  /** Null when the data folder has a problem: nothing is looked for in it. */
  readonly guardWords: GuardWordsReport | null;
}
```

In `src/messages/en.ts`, replace:

```ts
  leftovers,
}: DoctorReport): string {
```

with:

```ts
  leftovers,
  guardWords,
}: DoctorReport): string {
```

In `src/messages/en.ts`, replace:

```ts
      : `Google Chrome: ${browserVersion}`,
```

with:

```ts
      : `Google Chrome: ${browserVersion}`,
    ...(guardWords === null
      ? []
      : [`Words that the guard refuses: ${guardWordsState(guardWords)}`]),
```

In `src/messages/en.ts`, add at the end:

```ts
function guardWordsState({ exists, count }: GuardWordsReport): string {
  if (!exists) {
    return `no ${guardWordsFile}. You only need it to commit to the repository of this tool.`;
  }
  if (count === null) {
    return `unknown, ${guardWordsFile} is not in UTF-8. Save it again in UTF-8.`;
  }
  return count === 0 ? `none, ${guardWordsFile} holds no word` : String(count);
}
```

In `docs/CLI.md`, replace:

```md
`.prepared-`: it is yours to delete, once no other export is running.
```

with:

```md
`.prepared-`: it is yours to delete, once no other export is running. It says how many words `guard-words.txt` holds, never which
ones. You only need this list to commit to the repository of this tool: without it, `doctor` still says that all is ready.
```

In `docs/CLI.md`, replace:

```md
do not publish this output.
```

with:

```md
do not publish this output. It also adds `guardWords`, with `exists` and `count`, the number of words of the list, or `null` when the
list is missing or is not in UTF-8. The whole of `guardWords` is `null` when the data folder has a problem.
```

In `docs/CLI.md`, replace:

```md
| exports/          | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
```

with:

```md
| exports/          | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
| guard-words.txt   | the words that the guard of the repository refuses, one on each line. You write it yourself   |
```

- [ ] **Run the tests to verify they pass**

```
node --test src/cli/run.test.ts src/core/guard-words.test.ts
pnpm run format
git add docs/CLI.md src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Count the words in doctor"
```
