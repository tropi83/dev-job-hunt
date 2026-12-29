---
title: Poser le socle TypeScript
order: 1
issue: 2
github:
  state: closed
  pr: 8
  merged_at: 2026-12-29T18:30:02Z
  synced_at: 2026-12-29T20:39:58.261Z
---

# Poser le socle TypeScript

Une commande qui répond, et les outils qui contrôlent son code. Elle ne connaît encore que `--help`, mais fixe déjà ce que
toutes les suivantes respecteront : les couches, les codes de sortie, le JSON et le traitement des erreurs. La garde et `doctor`
s'appuient dessus, donc elle passe en premier.

**Files**

- Create: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.node-version`, `.gitattributes`
- Create: `tsconfig.json`, `eslint.config.js`, `.prettierignore`, `.github/dependabot.yml`
- Create: `src/core/error-names.ts`, `src/messages/fr.ts`
- Create: `src/cli/outcome.ts`, `src/cli/unexpected.ts`, `src/cli/run.ts`, `src/cli/main.ts`
- Create: `docs/CLI.md`
- Modify: `.gitignore`
- Test: `src/cli/main.test.ts`, `src/cli/run.test.ts`

**Interfaces**

- Consumes: rien.
- Produces: `errorNames` et `ErrorName` ; `errorMessages`, `help` et `seeHelp` ; `exitCodes`, `ExitCode`, `Outcome` et
  `toJson(errors, details?)` ; `run(args)` et `asksForJson(args)` ; les scripts `check:*`, que `pnpm run check` lance tous.

**Critères**

- [ ] `pnpm run check` rend 0, et 1 si l'on casse un test.
- [ ] Un fichier fautif posé dans `.pnpm-store` n'est lu ni par `tsc`, ni par ESLint, ni par Prettier.
- [ ] Un import de `node:fs` dans `src/core` est refusé par ESLint.
- [ ] Aucune exception dans `pnpm-workspace.yaml` : ni `allowBuilds`, ni `minimumReleaseAgeExclude`.
- [ ] Aucune version de `pnpm-lock.yaml` n'a moins de sept jours, dépendances indirectes comprises.

## Installer les outils

- [ ] **Écrire la configuration**

`package.json` :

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

`check` lance en parallèle tous les scripts dont le nom commence par `check:`.

`pnpm-workspace.yaml` :

```yaml
# Refuse another version of Node, instead of warning: app/decisions/001.
engineStrict: true
# Seven days, in minutes, for every dependency, even indirect ones: app/decisions/002.
minimumReleaseAge: 10080
# One store per checkout, outside AppData, which some Windows applications see as a private copy.
storeDir: .pnpm-store
```

`.node-version` :

```
26
```

`.gitattributes`, car un hook aux fins de ligne Windows ne démarre pas sous Linux :

```
* text=auto eol=lf
```

À la fin de `.gitignore` :

```
# Dependencies, and the pnpm store of this checkout.
node_modules/
.pnpm-store/
```

`tsconfig.json` :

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

`.prettierignore` :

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

`eslint.config.js` :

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

`.github/dependabot.yml` :

```yaml
version: 2
updates:
  - package-ecosystem: npm # aussi le nom à donner pour pnpm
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
      # une seule PR par semaine ; une majeure garde sa propre PR
      minor-and-patch:
        applies-to: version-updates
        patterns: ["*"]
        update-types: [minor, patch]
    ignore:
      # typescript-eslint demande TypeScript < 6.1 (app/decisions/002)
      - dependency-name: typescript
        versions: [">=6.1.0"]
      # @types/node suit la version de Node du projet
      - dependency-name: "@types/node"
        update-types: ["version-update:semver-major"]
```

- [ ] **Installer**

```
pnpm install
```

pnpm choisit alors, même pour les dépendances indirectes, des versions d'au moins sept jours, et refuse une version directe plus
jeune. Ne pas ajouter d'exception pour le faire taire : prendre une version plus ancienne.

## Une commande qui répond

- [ ] **Écrire le test qui échoue** : `src/cli/main.test.ts` lance le vrai programme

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
      'util.parseArgs = () => { throw Object.assign(new Error("open /exemple/secret"), { code: "EIO" }); };' +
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
  const { status, stdout, stderr } = start(["voler"]);
  assert.equal(status, 2);
  assert.equal(stdout, "");
  assert.match(stderr, /Commande inconnue/);
});

test("--help answers on the standard output", () => {
  const { status, stdout, stderr } = start(["--help"]);
  assert.equal(status, 0);
  assert.match(stdout, /Utilisation/);
  assert.equal(stderr, "");
});

test("an unexpected error keeps its message to itself", () => {
  const { status, stdout, stderr } = start(["--help"], { broken: true });
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "Erreur inattendue (Error, EIO).\n");
});

test("with --json, an unexpected error leaves only JSON on the standard output", () => {
  const { status, stdout, stderr } = start(["--json"], { broken: true });
  assert.equal(status, 1);
  assert.deepEqual(JSON.parse(stdout), {
    schema: 1,
    ok: false,
    errors: ["unexpected"],
  });
  assert.doesNotMatch(stderr, /exemple/);
});

test("DEV_JOB_HUNT_DEBUG=1 shows the whole error, but never in the JSON", () => {
  const env = { DEV_JOB_HUNT_DEBUG: "1" };
  const { stdout, stderr } = start(["--json"], { broken: true, env });
  assert.match(stderr, /open \/exemple\/secret\n\s+at /);
  assert.doesNotMatch(stdout, /exemple/);
});

test("DEV_JOB_HUNT_DEBUG=1 is ignored in CI, where logs are public", () => {
  const env = { DEV_JOB_HUNT_DEBUG: "1", CI: "true" };
  const { stderr } = start(["--help"], { broken: true, env });
  assert.equal(stderr, "Erreur inattendue (Error, EIO).\n");
});
```

Puis `src/cli/run.test.ts`, qui passe par les fonctions :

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
  "command-unknown": { args: ["voler"], exitCode: exitCodes.usage },
  "arguments-invalid": { args: ["--couleur"], exitCode: exitCodes.usage },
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
  assert.match((JSON.parse(stdout) as { help: string }).help, /Utilisation/);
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

- [ ] **Le voir échouer** : `pnpm run check:test`. Tous les tests échouent, car `main.ts` et `run.ts` n'existent pas.

- [ ] **Écrire le code**

`src/core/error-names.ts` :

```ts
/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
] as const;

export type ErrorName = (typeof errorNames)[number];
```

`src/messages/fr.ts` :

```ts
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Erreur inattendue",
  "command-unknown": "Commande inconnue.",
  "arguments-invalid": "Option ou argument non reconnu.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "Pour voir l'aide : node src/cli/main.ts --help";

export const help = `Utilisation : node src/cli/main.ts <commande> [options]

Options :
  --json    écrit le résultat en JSON
  --help    affiche cette aide`;
```

`src/cli/outcome.ts` :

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

`src/cli/unexpected.ts` :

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

`src/cli/run.ts` :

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

`src/cli/main.ts` :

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

`docs/CLI.md` :

````md
# La ligne de commande

```
node src/cli/main.ts <commande> [--json]
node src/cli/main.ts --help
```

Cette page est le seul endroit qui décrit les codes de sortie et les noms d'erreur. Un test la compare au code.

## Codes de sortie

Un code par famille. La cause exacte est dans le JSON.

| Code | Sens                             |
| ---- | -------------------------------- |
| `0`  | tout va bien                     |
| `1`  | erreur inattendue                |
| `2`  | commande ou option mal écrite    |
| `20` | la commande a trouvé un problème |

Node se réserve 1 et la plupart des codes de 3 à 14 : ceux du projet commencent à 20.

## Le JSON

Avec `--json`, la sortie standard ne contient que du JSON, sur une ligne :

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` change quand un champ disparaît ou change de sens. Un champ ajouté ne le change pas.
- `errors` contient des noms de la liste ci-dessous. Elle est vide quand `ok` vaut `true`.

## Noms d'erreur

| Nom                 | Code | Quand                                       |
| ------------------- | ---- | ------------------------------------------- |
| `unexpected`        | `1`  | une erreur que le programme n'a pas prévue  |
| `command-unknown`   | `2`  | la commande n'existe pas, ou elle manque    |
| `arguments-invalid` | `2`  | une option ou un argument n'est pas reconnu |

## Voir une erreur inattendue en entier

Le programme n'affiche que le type et le code système d'une erreur inattendue : son message contient souvent un
chemin, donc un nom. Avec la variable `DEV_JOB_HUNT_DEBUG=1`, il affiche aussi le message et la pile, sur la sortie
d'erreur. Le JSON ne les contient jamais, et la variable est ignorée en CI, où les journaux sont publics.
````

- [ ] **Voir les tests passer** : `pnpm run check`. Les 11 tests passent, et les autres contrôles sont propres.

- [ ] **Prouver les exclusions** : poser `const x:any   = 1` dans `.pnpm-store/faute.ts`, relancer `pnpm run check`, qui rend
  encore 0, puis retirer le fichier.

- [ ] **Prouver la règle des couches** : ajouter `import "node:fs";` en tête de `src/core/error-names.ts`, voir
  `pnpm run check:lint` refuser, puis retirer la ligne.

- [ ] **Commit**

```
git add package.json pnpm-lock.yaml pnpm-workspace.yaml .node-version .gitattributes .gitignore tsconfig.json eslint.config.js .prettierignore .github/dependabot.yml docs/CLI.md src
```

```
git commit -m "Answer from the command line, with the tools that check the code"
```
