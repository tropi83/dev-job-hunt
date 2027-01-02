---
title: Put a shortcut on the desktop
order: 12
issue: 153
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.003Z
---

# Put a shortcut on the desktop

`shortcut install` puts `dev-job-hunt` on the desktop of Windows: a double-click then opens the dashboard, without a terminal to open first.
The shortcut is a plain file of Windows, written by its own PowerShell, so that nothing has to be signed nor installed. Its terminal is
reduced, closes with the command, and stays open when the command ends with a problem.

**No test, and nobody who tries this task, runs the real command on the desktop of somebody who did not ask for it.** The tests give another
folder.

**Files**

- Create: `src/adapters/shortcut.ts`, `src/cli/shortcut.ts`
- Modify: `src/core/error-names.ts`, `src/messages/en.ts`, `src/cli/run.ts`, `src/cli/main.ts`, `README.md`, `docs/CLI.md`
- Test: `src/adapters/shortcut.test.ts`, `src/cli/run.test.ts`

**Interfaces**

- Consumes: the command `dashboard`, and `problemOutcome(problem, json)`.
- Produces: the error `shortcut-not-possible`; `writeShortcut({ node, main, folder })`, which gives the path of the shortcut or null;
  `writeShortcut()` in `Ports`; `runShortcut(json, ports)`.

- [ ] **Write the failing test**

Create `src/adapters/shortcut.test.ts`:

```ts
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { writeShortcut } from "./shortcut.ts";

const isWindows = process.platform === "win32";

/** A desktop, and a tool whose path holds what a terminal reads in its own way. */
function machine(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "shortcut-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const desktop = join(root, "My desktop \u00e9");
  const tool = join(root, "a & b (1) ^ \u00e9");
  mkdirSync(desktop);
  mkdirSync(tool);
  const main = join(tool, "main.mjs");
  const ran = join(root, "ran.json");
  writeFileSync(
    main,
    `import { writeFileSync } from "node:fs";
    writeFileSync(${JSON.stringify(ran)}, JSON.stringify(process.argv.slice(1)));`,
  );
  return { desktop, main, ran };
}

/** What Windows reads in a shortcut. */
function readShortcut(path: string) {
  const script =
    "$link = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LINK);" +
    "[Console]::OutputEncoding = [Text.Encoding]::UTF8;" +
    "$link | Select-Object TargetPath, Arguments, WindowStyle | ConvertTo-Json";
  const options = ["-NoProfile", "-NonInteractive", "-Command", script];
  const output = execFileSync("powershell.exe", options, {
    ...{ env: { ...process.env, LINK: path }, encoding: "utf8" },
    windowsHide: true,
  });
  return JSON.parse(output) as {
    readonly TargetPath: string;
    readonly Arguments: string;
    readonly WindowStyle: number;
  };
}

test(
  "the shortcut starts the dashboard, whatever the paths hold",
  { skip: !isWindows },
  async (t) => {
    const { desktop, main, ran } = machine(t);
    const node = process.execPath;
    const path = await writeShortcut({ node, main, folder: desktop });
    assert.equal(path, join(desktop, "dev-job-hunt.lnk"));
    const link = readShortcut(path);
    assert.match(link.TargetPath, /\\cmd\.exe$/iu);
    assert.equal(link.WindowStyle, 7, "the terminal is reduced");
    // As a double-click does.
    const { status } = spawnSync(link.TargetPath, [link.Arguments], {
      ...{ windowsVerbatimArguments: true, windowsHide: true },
    });
    assert.equal(status, 0);
    const args = JSON.parse(readFileSync(ran, "utf8")) as unknown;
    assert.deepEqual(args, [main, "dashboard"]);
  },
);

test(
  "the terminal stays open when the command ends with a problem",
  { skip: !isWindows },
  async (t) => {
    const { desktop, main } = machine(t);
    writeFileSync(main, "process.exitCode = 20;");
    const node = process.execPath;
    const path = await writeShortcut({ node, main, folder: desktop });
    const { TargetPath, Arguments } = readShortcut(path ?? "");
    const { stdout } = spawnSync(TargetPath, [Arguments], {
      ...{ windowsVerbatimArguments: true, windowsHide: true },
      // The key that the terminal waits for.
      ...{ input: "\r\n", encoding: "utf8" },
    });
    assert.notEqual(stdout.trim(), "", "the terminal asks for a key");
  },
);

test(
  "the shortcut of before is replaced, and nothing else is written",
  { skip: !isWindows },
  async (t) => {
    const { desktop, main } = machine(t);
    const node = process.execPath;
    await writeShortcut({ node, main: "C:\\old\\main.ts", folder: desktop });
    const path = await writeShortcut({ node, main, folder: desktop });
    assert.ok(readShortcut(path ?? "").Arguments.includes(main));
    assert.deepEqual(readdirSync(desktop), ["dev-job-hunt.lnk"]);
  },
);

test("without a folder to write in, or without Windows, there is no shortcut", async (t) => {
  const { desktop, main } = machine(t);
  const absent = join(desktop, "absent");
  const tool = { node: process.execPath, main };
  assert.equal(await writeShortcut({ ...tool, folder: absent }), null);
  assert.equal(existsSync(absent), false);
  const elsewhere = { ...tool, folder: desktop, platform: "linux" } as const;
  assert.equal(await writeShortcut(elsewhere), null);
  assert.deepEqual(readdirSync(desktop), []);
});
```

In `src/cli/run.test.ts`, replace:

```ts
    toolCommand: "the tool",
```

with:

```ts
    toolCommand: "the tool",
    writeShortcut: () => Promise.resolve("/desktop/dev-job-hunt.lnk"),
```

In `src/cli/run.test.ts`, replace:

```ts
  "cv-name-invalid": {
    args: ["cv", "new", "My CV"],
```

with:

```ts
  "shortcut-not-possible": {
    args: ["shortcut", "install"],
    exitCode: exitCodes.problemFound,
    ports: { ...machineWith({}), writeShortcut: () => Promise.resolve(null) },
  },
  "cv-name-invalid": {
    args: ["cv", "new", "My CV"],
```

In `src/cli/run.test.ts`, replace:

```ts
    [["dashboard"], "arguments-invalid"],
```

with:

```ts
    [["shortcut"], "command-unknown"],
    [["shortcut", "remove"], "command-unknown"],
    [["shortcut", "install", "web"], "arguments-invalid"],
    [["shortcut", "install", "--from", "web"], "arguments-invalid"],
    [["dashboard"], "arguments-invalid"],
```

In `src/cli/run.test.ts`, replace:

```ts
test("dashboard opens the table in its window, and the application that is chosen", async () => {
```

with:

```ts
test("shortcut install shows where the shortcut is", async () => {
  const path = "/desktop/dev-job-hunt.lnk";
  const text = await run(["shortcut", "install"], machineWith({}));
  assert.deepEqual([text.exitCode, text.stderr], [exitCodes.ok, ""]);
  assert.ok(text.stdout.startsWith(`Shortcut made: ${path}\n`));
  const json = await run(["shortcut", "install", "--json"], machineWith({}));
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: true, errors: [], path },
  });
});

test("dashboard opens the table in its window, and the application that is chosen", async () => {
```

- [ ] **Run it to verify it fails**

```
node --test src/adapters/shortcut.test.ts src/cli/run.test.ts
```

Expected: `src/adapters/shortcut.ts` does not exist, and the command `shortcut` is unknown.

- [ ] **Write the implementation**

Create `src/adapters/shortcut.ts`:

```ts
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

// The values come by the environment: nothing in a path can be read as a command. What Windows could
// not keep, such as a letter that its old functions do not know, is found by reading it again.
const script = `
$ErrorActionPreference = 'Stop'
$folder = $env:SHORTCUT_FOLDER
if (-not $folder) { $folder = [Environment]::GetFolderPath('Desktop') }
if (-not (Test-Path -LiteralPath $folder -PathType Container)) { exit 1 }
$path = [IO.Path]::Combine($folder, 'dev-job-hunt.lnk')
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($path)
$link.TargetPath = $env:ComSpec
$link.Arguments = $env:SHORTCUT_ARGUMENTS
$link.WindowStyle = 7
$link.Save()
if ($shell.CreateShortcut($path).Arguments -cne $env:SHORTCUT_ARGUMENTS) {
  Remove-Item -LiteralPath $path
  exit 1
}
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
[Console]::Out.Write($path)
`;

/**
 * Puts on the desktop of Windows a shortcut that starts the dashboard in a reduced terminal, and gives
 * its path. Gives null when the system is not Windows, or refuses.
 */
export async function writeShortcut({
  node,
  main,
  folder = "",
  platform = process.platform,
}: {
  readonly node: string;
  readonly main: string;
  /** Another folder than the desktop. */
  readonly folder?: string;
  readonly platform?: NodeJS.Platform;
}): Promise<string | null> {
  if (platform !== "win32") return null;
  const env = {
    ...process.env,
    SHORTCUT_FOLDER: folder,
    // With /s, cmd removes the first and the last quotes, and reads the others as they are. The
    // terminal waits for a key when the command ends with a problem.
    SHORTCUT_ARGUMENTS: `/d /s /c ""${node}" "${main}" dashboard || pause"`,
  };
  // The one of Windows: another program could have this name in the folder where the command runs.
  const powerShell = join(
    process.env["SystemRoot"] ?? "C:\\Windows",
    ...["System32", "WindowsPowerShell", "v1.0", "powershell.exe"],
  );
  const args = ["-NoProfile", "-NonInteractive", "-Command", script];
  try {
    const options = { env, windowsHide: true };
    const { stdout } = await promisify(execFile)(powerShell, args, options);
    return stdout === "" ? null : stdout;
  } catch {
    return null;
  }
}
```

Create `src/cli/shortcut.ts`:

```ts
import { shortcutMade } from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Puts the dashboard on the desktop of the person. */
export async function runShortcut(
  json: boolean,
  { writeShortcut }: Ports,
): Promise<Outcome> {
  const path = await writeShortcut();
  if (path === null) {
    return problemOutcome({ name: "shortcut-not-possible" }, json);
  }
  return {
    exitCode: exitCodes.ok,
    stdout: json ? toJson([], { path }) : `${shortcutMade(path)}\n`,
    stderr: "",
  };
}
```

In `src/core/error-names.ts`, replace:

```ts
  "application-changed-elsewhere",
```

with:

```ts
  "application-changed-elsewhere",
  "shortcut-not-possible",
```

In `src/messages/en.ts`, replace:

```ts
    "Another program changed this file of the application. Nothing was replaced:",
} satisfies Record<ErrorName, string>;
```

with:

```ts
    "Another program changed this file of the application. Nothing was replaced:",
  "shortcut-not-possible":
    "The shortcut was not made: it needs Windows, and a desktop where it can be written. The command dashboard works without it.",
} satisfies Record<ErrorName, string>;
```

In `src/messages/en.ts`, replace:

```ts
  skills install     gives Claude Code its skills, in the folder of your data
```

with:

```ts
  skills install     gives Claude Code its skills, in the folder of your data
  shortcut install   puts the dashboard on the desktop, on Windows
```

In `src/messages/en.ts`, replace:

```ts
export type AnyProblem = ApplyingProblem | EditProblem | ApplicationEditProblem;
```

with:

```ts
export type AnyProblem =
  | ApplyingProblem
  | EditProblem
  | ApplicationEditProblem
  | { readonly name: "shortcut-not-possible" };
```

In `src/messages/en.ts`, replace:

```ts
/** One line for each application that could be read. */
```

with:

```ts
export function shortcutMade(path: string): string {
  return `Shortcut made: ${path}\nDouble-click on it to open your applications. Run this command again if Node or the tool moves.`;
}

/** One line for each application that could be read. */
```

In `src/cli/run.ts`, replace:

```ts
  readonly editor: EditorPorts;
}
```

with:

```ts
  readonly editor: EditorPorts;
  /** Puts the dashboard on the desktop, and gives the path of the shortcut, or null when it cannot. */
  readonly writeShortcut: () => Promise<string | null>;
}
```

In `src/cli/run.ts`, replace:

```ts
import { runInstall } from "./skills.ts";
```

with:

```ts
import { runShortcut } from "./shortcut.ts";
import { runInstall } from "./skills.ts";
```

In `src/cli/run.ts`, replace:

```ts
    return await runInstall(json, ports);
  }
```

with:

```ts
    return await runInstall(json, ports);
  }
  if (command === "shortcut" && actionName === "install") {
    if (name !== undefined || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await runShortcut(json, ports);
  }
```

In `src/cli/main.ts`, replace:

```ts
import { describeTool } from "../adapters/tool.ts";
```

with:

```ts
import { writeShortcut } from "../adapters/shortcut.ts";
import { describeTool } from "../adapters/tool.ts";
```

In `src/cli/main.ts`, replace:

```ts
const toolFolder = fileURLToPath(new URL("../..", import.meta.url));
```

with:

```ts
const toolFolder = fileURLToPath(new URL("../..", import.meta.url));
/** The whole path of Node, because a version manager may give another one in another folder. */
const program = {
  ...{ node: process.execPath, main: fileURLToPath(import.meta.url) },
};
```

In `src/cli/main.ts`, replace:

```ts
      // The whole path of Node, because a version manager may give another one in the data folder. On
      // Windows too, each shell that Claude Code may use reads a path with these bars.
      toolCommand: [process.execPath, fileURLToPath(import.meta.url)]
```

with:

```ts
      // On Windows too, each shell that Claude Code may use reads a path with these bars.
      toolCommand: [program.node, program.main]
```

In `src/cli/main.ts`, replace:

```ts
      now: () => new Date(),
```

with:

```ts
      writeShortcut: () => writeShortcut(program),
      now: () => new Date(),
```

In `README.md`, replace:

```md
It opens a window with every application: where each one stands, since when, and your note. Sort them, search a word, or show one step only.
```

with:

```md
On Windows, `node src/cli/main.ts shortcut install` puts it on your desktop: a double-click then does the same.

It opens a window with every application: where each one stands, since when, and your note. Sort them, search a word, or show one step only.
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts skills install [--json]
```

with:

```md
node src/cli/main.ts skills install [--json]
node src/cli/main.ts shortcut install [--json]
```

In `docs/CLI.md`, replace:

```md
The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
```

with:

```md
`shortcut install` puts `dev-job-hunt` on the desktop of Windows, and replaces the one that it wrote before. A double-click starts
`dashboard` in a terminal that is reduced in the taskbar. It closes with the command, and stays open when there is a problem to read. Run it
again after an update of Node, or if you move the tool: the shortcut holds the paths of both. When `DEV_JOB_HUNT_DATA_DIR` chooses the folder
of your data, set it for your whole Windows session: the shortcut does not see what you set in a terminal.

The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
```

In `docs/CLI.md`, replace:

```md
The `cv` commands, `application preview`, `application export` and `skills install` add `path`, the one of what they wrote: do not publish
it either.
```

with:

```md
The `cv` commands, `application preview`, `application export`, `skills install` and `shortcut install` add `path`, the one of what they
wrote: do not publish it either.
```

In `docs/CLI.md`, replace:

```md
| `application-changed-elsewhere` | `20` | `application edit` stops with a change to a file that another program wrote |
```

with:

```md
| `application-changed-elsewhere` | `20` | `application edit` stops with a change to a file that another program wrote |
| `shortcut-not-possible`         | `20` | the system is not Windows, or Windows refused to write the shortcut         |
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/adapters/shortcut.test.ts src/cli/run.test.ts src/cli/main.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src README.md docs/CLI.md
git commit -m "Put a shortcut on the desktop"
```
