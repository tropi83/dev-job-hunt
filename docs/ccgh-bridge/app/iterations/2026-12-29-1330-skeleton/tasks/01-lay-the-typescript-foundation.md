---
title: Lay the TypeScript foundation
order: 1
issue: 2
github:
  state: closed
  pr: 8
  merged_at: 2026-12-29T18:30:02Z
  synced_at: 2026-12-29T20:39:58.261Z
---

# Lay the TypeScript foundation

A command that answers, and the tools that check its code. It only knows `--help` for now, but already settles what all the next
ones will respect: the layers, the exit codes, the JSON and the handling of errors. The guard and `doctor` rest on it, so it comes
first.

**Files**

- Create: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.node-version`, `.gitattributes`
- Create: `tsconfig.json`, `eslint.config.js`, `.prettierignore`, `.github/dependabot.yml`
- Create: `src/core/error-names.ts`, `src/messages/fr.ts`
- Create: `src/cli/outcome.ts`, `src/cli/unexpected.ts`, `src/cli/run.ts`, `src/cli/main.ts`
- Create: `docs/CLI.md`
- Modify: `.gitignore`
- Test: `src/cli/main.test.ts`, `src/cli/run.test.ts`

**Interfaces**

- Consumes: nothing.
- Produces: `errorNames` and `ErrorName`; `errorMessages`, `help` and `seeHelp`; `exitCodes`, `ExitCode`, `Outcome` and
  `toJson(errors, details?)`; `run(args)` and `asksForJson(args)`; the scripts `check:*`, which `pnpm run check` runs all.

**Criteria**

- [ ] `pnpm run check` returns 0, and 1 if a test is broken.
- [ ] A faulty file put in `.pnpm-store` is read neither by `tsc`, nor by ESLint, nor by Prettier.
- [ ] An import of `node:fs` in `src/core` is refused by ESLint.
- [ ] No exception in `pnpm-workspace.yaml`: neither `allowBuilds` nor `minimumReleaseAgeExclude`.
- [ ] No version of `pnpm-lock.yaml` is less than seven days old, indirect dependencies included.

## Install the tools

- [ ] **Write the configuration**

`package.json`:

```json
{
  "name": "dev-job-hunt",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.29.1",
  "engines": {
    "node": ">=26 <27"
  },
  "scripts": {
    "check": "pnpm run \"/^check:/\"",
    "check:format": "prettier --check .",
    "check:lint": "eslint . --max-warnings 0",
    "check:test": "node --test \"src/**/*.test.ts\"",
    "check:types": "tsc",
    "format": "prettier --write ."
  },
  "devDependencies": {
    "@types/node": "26.6.12",
    "eslint": "10.17.0",
    "prettier": "3.10.3",
    "typescript": "6.0.3",
    "typescript-eslint": "8.77.0"
  }
}
```

`check` runs in parallel all the scripts whose name starts with `check:`.

`pnpm-workspace.yaml`:

```yaml
# Refuse another version of Node, instead of warning: app/decisions/001.
engineStrict: true
# Seven days, in minutes, for every dependency, even indirect ones: app/decisions/002.
minimumReleaseAge: 10080
# One store per checkout, outside AppData, which some Windows applications see as a private copy.
storeDir: .pnpm-store
```

`.node-version`:

```
26
```

`.gitattributes`, because a hook with Windows line endings does not start on Linux:

```
* text=auto eol=lf
```

At the end of `.gitignore`:

```
# Dependencies, and the pnpm store of this checkout.
node_modules/
.pnpm-store/
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "esnext",
    "lib": ["esnext"],
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "noEmit": true
  },
  "include": ["**/*.ts"],
  "exclude": ["node_modules", ".pnpm-store"]
}
```

`.prettierignore`:

```
.pnpm-store/
pnpm-lock.yaml

# Written by ccgh, which has its own format.
.claude/
.github/workflows/ccgh-*.yml
docs/ccgh-bridge/
ccgh.json
CLAUDE.md
```

`eslint.config.js`:

```js
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const refuseImports = (group, message) => [
  "error",
  { patterns: [{ group, message }] },
];

export default defineConfig(
  globalIgnores([".pnpm-store/"]),
  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // node:test runs its tests by itself: their promises are not forgotten ones.
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            {
              from: "package",
              package: "node:test",
              name: ["describe", "it", "test"],
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/core/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": refuseImports(
        [
          "node:*",
          "!node:path",
          "**/adapters/**",
          "**/cli/**",
          "**/messages/**",
        ],
        "The core does no I/O: declare a port, and let an adapter implement it.",
      ),
      "no-restricted-globals": ["error", "process", "console", "fetch"],
    },
  },
  {
    files: ["src/adapters/**/*.ts"],
    rules: {
      "no-restricted-imports": refuseImports(
        ["**/cli/**", "**/messages/**"],
        "An adapter only knows the ports of the core.",
      ),
    },
  },
  {
    files: ["src/cli/**/*.ts"],
    ignores: ["src/cli/main.ts"],
    rules: {
      "no-restricted-imports": refuseImports(
        ["**/adapters/**"],
        "Only src/cli/main.ts connects the core to the adapters.",
      ),
    },
  },
);
```

`.github/dependabot.yml`:

```yaml
version: 2
updates:
  - package-ecosystem: npm # also the name to give for pnpm
    directory: /
    schedule:
      interval: weekly
      day: monday
      time: "08:00"
      timezone: Europe/Paris
    cooldown:
      default-days: 7
    open-pull-requests-limit: 5
    groups:
      # one pull request a week; a major version keeps its own
      minor-and-patch:
        applies-to: version-updates
        patterns: ["*"]
        update-types: [minor, patch]
    ignore:
      # typescript-eslint needs TypeScript < 6.1 (app/decisions/002)
      - dependency-name: typescript
        versions: [">=6.1.0"]
      # @types/node follows the version of Node of the project
      - dependency-name: "@types/node"
        update-types: ["version-update:semver-major"]
```

- [ ] **Install**

```
pnpm install
```

pnpm then chooses, even for the indirect dependencies, versions at least seven days old, and refuses a direct version that is
younger. Do not add an exception to silence it: take an older version.

## A command that answers

- [ ] **Write the failing test**: `src/cli/main.test.ts` runs the real program

```ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("main.ts", import.meta.url));

// Makes the program fail the way nobody planned, with a path in the message.
const sabotage =
  "data:text/javascript," +
  encodeURIComponent(
    'import util from "node:util"; import { syncBuiltinESMExports } from "node:module";' +
      'util.parseArgs = () => { throw Object.assign(new Error("open /example/secret"), { code: "EIO" }); };' +
      "syncBuiltinESMExports();",
  );

function start(
  args: string[],
  options: { env?: NodeJS.ProcessEnv; broken?: boolean } = {},
) {
  const nodeArgs = options.broken === true ? ["--import", sabotage] : [];
  const child = spawnSync(process.execPath, [...nodeArgs, main, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      CI: undefined,
      DEV_JOB_HUNT_DEBUG: undefined,
      ...options.env,
    },
  });
  return { status: child.status, stdout: child.stdout, stderr: child.stderr };
}

test("an unknown command is refused in French, with exit code 2", () => {
  const { status, stdout, stderr } = start(["fly"]);
  assert.equal(status, 2);
  assert.equal(stdout, "");
  assert.match(stderr, /Unknown command/);
});

test("--help answers on the standard output", () => {
  const { status, stdout, stderr } = start(["--help"]);
  assert.equal(status, 0);
  assert.match(stdout, /Usage/);
  assert.equal(stderr, "");
});

test("an unexpected error keeps its message to itself", () => {
  const { status, stdout, stderr } = start(["--help"], { broken: true });
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "Unexpected error (Error, EIO).\n");
});

test("with --json, an unexpected error leaves only JSON on the standard output", () => {
  const { status, stdout, stderr } = start(["--json"], { broken: true });
  assert.equal(status, 1);
  assert.deepEqual(JSON.parse(stdout), {
    schema: 1,
    ok: false,
    errors: ["unexpected"],
  });
  assert.doesNotMatch(stderr, /example/);
});

test("DEV_JOB_HUNT_DEBUG=1 shows the whole error, but never in the JSON", () => {
  const env = { DEV_JOB_HUNT_DEBUG: "1" };
  const { stdout, stderr } = start(["--json"], { broken: true, env });
  assert.match(stderr, /open \/example\/secret\n\s+at /);
  assert.doesNotMatch(stdout, /example/);
});

test("DEV_JOB_HUNT_DEBUG=1 is ignored in CI, where logs are public", () => {
  const env = { DEV_JOB_HUNT_DEBUG: "1", CI: "true" };
  const { stderr } = start(["--help"], { broken: true, env });
  assert.equal(stderr, "Unexpected error (Error, EIO).\n");
});
```

Then `src/cli/run.test.ts`, which goes through the functions:

```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run } from "./run.ts";

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios = {
  "command-unknown": { args: ["fly"], exitCode: exitCodes.usage },
  "arguments-invalid": { args: ["--color"], exitCode: exitCodes.usage },
} satisfies Record<Exclude<ErrorName, "unexpected">, Scenario>;

for (const [name, { args, exitCode }] of Object.entries(scenarios)) {
  test(`${name}: exit code ${String(exitCode)}, in text and in JSON`, () => {
    const text = run(args);
    assert.equal(text.exitCode, exitCode);
    assert.equal(text.stdout, "");
    assert.notEqual(text.stderr, "");

    const json = run([...args, "--json"]);
    assert.equal(json.exitCode, exitCode);
    assert.deepEqual(JSON.parse(json.stdout), {
      schema: 1,
      ok: false,
      errors: [name],
    });
    assert.equal(json.stderr, "");
  });
}

test("a missing command is refused like an unknown one", () => {
  assert.equal(run([]).exitCode, exitCodes.usage);
});

test("--help --json holds the help in the JSON", () => {
  const { exitCode, stdout } = run(["--help", "--json"]);
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Usage/);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
  const page = readFileSync(
    new URL("../../docs/CLI.md", import.meta.url),
    "utf8",
  );
  const firstCells = [...page.matchAll(/^\| `([^`]+)`/gm)].map(
    ([, cell]) => cell,
  );
  const expected = [...Object.values(exitCodes).map(String), ...errorNames];
  assert.deepEqual(firstCells.toSorted(), expected.toSorted());
});
```

- [ ] **See it fail**: `pnpm run check:test`. All the tests fail, because `main.ts` and `run.ts` do not exist.

- [ ] **Write the code**

`src/core/error-names.ts`:

```ts
/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
] as const;

export type ErrorName = (typeof errorNames)[number];
```

`src/messages/fr.ts`:

```ts
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Unexpected error",
  "command-unknown": "Unknown command.",
  "arguments-invalid": "Unknown option or argument.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Options:
  --json    writes the result as JSON
  --help    shows this help`;
```

`src/cli/outcome.ts`:

```ts
import type { ErrorName } from "../core/error-names.ts";

/** The exit codes, one for each family. docs/CLI.md documents them all. */
export const exitCodes = {
  ok: 0,
  unexpected: 1,
  usage: 2,
  problemFound: 20,
} as const;

export type ExitCode = (typeof exitCodes)[keyof typeof exitCodes];

/** What a command leaves behind: main.ts is the only one to write it. */
export interface Outcome {
  readonly exitCode: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

export function toJson(
  errors: readonly ErrorName[],
  details: object = {},
): string {
  return `${JSON.stringify({ schema: 1, ok: errors.length === 0, errors, ...details })}\n`;
}
```

`src/cli/unexpected.ts`:

```ts
import { errorMessages } from "../messages/fr.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

/** Logs are public in CI: the whole error is only shown on somebody's own machine. */
export function showsWholeErrors(env: NodeJS.ProcessEnv): boolean {
  return env["DEV_JOB_HUNT_DEBUG"] === "1" && (env["CI"] ?? "") === "";
}

/** The message of the error stays out of it: it often holds a path, so a name. */
export function describeUnexpected(
  error: unknown,
  options: { json: boolean; wholeError: boolean },
): Outcome {
  return {
    exitCode: exitCodes.unexpected,
    stdout: options.json ? toJson(["unexpected"]) : "",
    stderr: `${options.wholeError ? wholeText(error) : shortText(error)}\n`,
  };
}

function wholeText(error: unknown): string {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}

function shortText(error: unknown): string {
  if (!(error instanceof Error)) return `${errorMessages.unexpected}.`;
  const code =
    "code" in error && typeof error.code === "string" ? `, ${error.code}` : "";
  return `${errorMessages.unexpected} (${error.name}${code}).`;
}
```

`src/cli/run.ts`:

```ts
import { parseArgs } from "node:util";
import type { ErrorName } from "../core/error-names.ts";
import { errorMessages, help, seeHelp } from "../messages/fr.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

export function run(args: readonly string[]): Outcome {
  const json = asksForJson(args);
  const parsed = parse(args);
  if (parsed === null) return usageError("arguments-invalid", json);
  if (parsed.values.help === true) {
    return {
      exitCode: exitCodes.ok,
      stdout: json ? toJson([], { help }) : `${help}\n`,
      stderr: "",
    };
  }
  return usageError("command-unknown", json);
}

/** Read apart from the other arguments: a wrong option must not turn the JSON off. */
export function asksForJson(args: readonly string[]): boolean {
  return args.includes("--json");
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      options: { json: { type: "boolean" }, help: { type: "boolean" } },
    });
  } catch (error) {
    if (isParseArgsError(error)) return null;
    throw error;
  }
}

function isParseArgsError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("ERR_PARSE_ARGS_")
  );
}

function usageError(name: ErrorName, json: boolean): Outcome {
  return {
    exitCode: exitCodes.usage,
    stdout: json ? toJson([name]) : "",
    stderr: json ? "" : `${errorMessages[name]}\n${seeHelp}\n`,
  };
}
```

`src/cli/main.ts`:

```ts
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);

function outcomeOf(): Outcome {
  try {
    return run(args);
  } catch (error) {
    return describeUnexpected(error, {
      json: asksForJson(args),
      wholeError: showsWholeErrors(process.env),
    });
  }
}

const outcome = outcomeOf();
process.stdout.write(outcome.stdout);
process.stderr.write(outcome.stderr);
// Not process.exit(), which can cut the output short.
process.exitCode = outcome.exitCode;
```

`docs/CLI.md`:

````md
# The command line

```
node src/cli/main.ts <command> [--json]
node src/cli/main.ts --help
```

This page is the only place that describes the exit codes and the names of errors. A test compares it with the code.

## Exit codes

One code for each family. The exact cause is in the JSON.

| Code | Meaning                              |
| ---- | ------------------------------------ |
| `0`  | all is well                          |
| `1`  | unexpected error                     |
| `2`  | a command or an option written wrong |
| `20` | the command found a problem          |

Node keeps 1 and most codes from 3 to 14 for itself: those of the project start at 20.

## The JSON

With `--json`, the standard output only holds JSON, on one line:

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` changes when a field disappears or changes its meaning. A field that is added does not change it.
- `errors` holds names of the list below. It is empty when `ok` is `true`.

## Names of errors

| Name                | Code | When                                         |
| ------------------- | ---- | -------------------------------------------- |
| `unexpected`        | `1`  | an error that the program did not expect     |
| `command-unknown`   | `2`  | the command does not exist, or it is missing |
| `arguments-invalid` | `2`  | an option or an argument is not recognized   |

## Seeing the whole of an unexpected error

The program only shows the type and the system code of an unexpected error: its message often holds a path, so a name. With the
variable `DEV_JOB_HUNT_DEBUG=1`, it also shows the message and the stack, on the error output. The JSON never holds them, and the
variable is ignored in CI, where the logs are public.
````

- [ ] **See the tests pass**: `pnpm run check`. The 11 tests pass, and the other checks are clean.

- [ ] **Prove the exclusions**: put `const x:any   = 1` in `.pnpm-store/faute.ts`, run `pnpm run check` again, which still returns
  0, then remove the file.

- [ ] **Prove the rule of the layers**: add `import "node:fs";` at the top of `src/core/error-names.ts`, see
  `pnpm run check:lint` refuse, then remove the line.

- [ ] **Commit**

```
git add package.json pnpm-lock.yaml pnpm-workspace.yaml .node-version .gitattributes .gitignore tsconfig.json eslint.config.js .prettierignore .github/dependabot.yml docs/CLI.md src
```

```
git commit -m "Answer from the command line, with the tools that check the code"
```
