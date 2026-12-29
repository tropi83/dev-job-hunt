---
title: Trouver le dossier des données
order: 3
issue: 4
github:
  state: closed
  pr: 10
  merged_at: 2026-12-29T19:11:29Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Trouver le dossier des données

`doctor` dit où vivent les données de l'utilisateur, et si elles peuvent y vivre. C'est la première fonction qui traverse toutes
les couches : une logique sans I/O, des ports, leurs adaptateurs, et `main.ts` qui les branche.

**Files**

- Create: `src/core/data-dir/ports.ts`, `src/core/data-dir/locate.ts`, `src/core/data-dir/check.ts`
- Create: `src/adapters/environment.ts`, `src/adapters/file-system.ts`
- Modify: `src/core/error-names.ts`, `src/messages/fr.ts`, `src/cli/run.ts`, `src/cli/main.ts`, `docs/CLI.md`
- Test: `src/core/data-dir/locate.test.ts`, `src/core/data-dir/check.test.ts`, `src/adapters/file-system.test.ts`,
  `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `errorNames`, `errorMessages`, `exitCodes`, `toJson` et `Outcome` ; `run(args)`, qui devient
  `run(args, ports): Promise<Outcome>`.
- Produces: `Environment`, `FileSystem`, `locateDataDir(environment)`, `checkDataDir(location, platform, fileSystem)`,
  `readEnvironment()`, `fileSystem` et `doctorReport(report)`.

**Critères**

- [ ] Un dossier placé dans un dépôt git est refusé, même par un lien, et même s'il n'existe pas encore.
- [ ] `doctor` ne crée jamais le dossier, et ne laisse rien dans un dossier qui existe.
- [ ] Un dossier où l'écriture est interdite est vu sous Windows aussi, où les droits seuls ne le disent pas.
- [ ] Chaque nouveau nom d'erreur a sa phrase, son scénario et sa ligne dans `docs/CLI.md`.

## Le cœur

- [ ] **Écrire les tests qui échouent**

`src/core/data-dir/locate.test.ts` :

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDataDir } from "./locate.ts";
import type { Environment } from "./ports.ts";

const windows: Environment = {
  platform: "win32",
  homeDir: "C:\\Users\\exemple",
  variables: { APPDATA: "C:\\Users\\exemple\\AppData\\Roaming" },
};
const linux: Environment = {
  platform: "linux",
  homeDir: "/home/exemple",
  variables: {},
};
const macOs: Environment = {
  platform: "darwin",
  homeDir: "/Users/exemple",
  variables: {},
};

const systemDirs: [string, Environment, string][] = [
  ["Windows", windows, "C:\\Users\\exemple\\AppData\\Roaming\\dev-job-hunt"],
  [
    "Windows without APPDATA",
    { ...windows, variables: {} },
    "C:\\Users\\exemple\\AppData\\Roaming\\dev-job-hunt",
  ],
  ["Linux", linux, "/home/exemple/.local/share/dev-job-hunt"],
  [
    "Linux with XDG_DATA_HOME",
    { ...linux, variables: { XDG_DATA_HOME: "/donnees" } },
    "/donnees/dev-job-hunt",
  ],
  [
    "Linux with a relative XDG_DATA_HOME, which its specification says to ignore",
    { ...linux, variables: { XDG_DATA_HOME: "donnees" } },
    "/home/exemple/.local/share/dev-job-hunt",
  ],
  ["macOS", macOs, "/Users/exemple/Library/Application Support/dev-job-hunt"],
];

for (const [title, environment, path] of systemDirs) {
  test(`the folder of the system: ${title}`, () => {
    assert.deepEqual(locateDataDir(environment), { path, source: "system" });
  });
}

test("DEV_JOB_HUNT_DATA_DIR chooses another folder", () => {
  const variables = {
    ...windows.variables,
    DEV_JOB_HUNT_DATA_DIR: "D:\\donnees",
  };
  assert.deepEqual(locateDataDir({ ...windows, variables }), {
    path: "D:\\donnees",
    source: "variable",
  });
});

test("an empty DEV_JOB_HUNT_DATA_DIR is the same as none", () => {
  const variables = { DEV_JOB_HUNT_DATA_DIR: "" };
  assert.equal(locateDataDir({ ...linux, variables }).source, "system");
});
```

`src/core/data-dir/check.test.ts` :

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDataDir } from "./check.ts";
import type { FileSystem } from "./ports.ts";

type Entry = "dir" | "read-only dir" | "file" | { readonly linkTo: string };

/** A file system in memory: only the entries given exist, with the root. */
function memory(
  entries: Record<string, Entry>,
): FileSystem & { readonly tried: string[] } {
  const all: Record<string, Entry> = { "/": "dir", ...entries };
  const tried: string[] = [];
  return {
    tried,
    exists: (path) => Promise.resolve(path in all),
    realPath: (path) => {
      const entry = all[path];
      if (entry === undefined) return Promise.resolve(null);
      if (typeof entry === "string") return Promise.resolve(path);
      return Promise.resolve(entry.linkTo in all ? entry.linkTo : null);
    },
    isDirectory: (path) =>
      Promise.resolve(all[path] === "dir" || all[path] === "read-only dir"),
    canCreateFileIn: (path) => {
      tried.push(path);
      return Promise.resolve(all[path] === "dir");
    },
  };
}

const check = (path: string, fileSystem: FileSystem) =>
  checkDataDir({ path, source: "variable" }, "linux", fileSystem);

test("a folder that exists and can be written is ready", async () => {
  const report = await check("/donnees", memory({ "/donnees": "dir" }));
  assert.deepEqual(report, {
    path: "/donnees",
    source: "variable",
    exists: true,
    problem: null,
  });
});

test("a folder that does not exist yet is no problem, and nothing is written", async () => {
  const fileSystem = memory({});
  const report = await check("/donnees/moi", fileSystem);
  assert.equal(report.exists, false);
  assert.equal(report.problem, null);
  assert.deepEqual(fileSystem.tried, []);
});

test("a relative path is refused", async () => {
  assert.equal(
    (await check("donnees", memory({}))).problem,
    "data-dir-relative",
  );
});

test("a folder in a git repository is refused, and nothing is written there", async () => {
  const fileSystem = memory({
    "/depot": "dir",
    "/depot/.git": "dir",
    "/depot/donnees": "dir",
  });
  assert.equal(
    (await check("/depot/donnees", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.deepEqual(fileSystem.tried, []);
});

test("a folder that does not exist yet is refused in a git repository", async () => {
  // In a worktree, .git is a file.
  const fileSystem = memory({ "/depot": "dir", "/depot/.git": "file" });
  assert.equal(
    (await check("/depot/a/b", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a link into a git repository is refused", async () => {
  const fileSystem = memory({
    "/depot": "dir",
    "/depot/.git": "dir",
    "/lien": { linkTo: "/depot" },
  });
  assert.equal(
    (await check("/lien", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.equal(
    (await check("/lien/donnees", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a file, or a link that leads nowhere, is not a folder", async () => {
  const fileSystem = memory({
    "/fichier": "file",
    "/lien": { linkTo: "/absent" },
  });
  for (const path of [
    "/fichier",
    "/fichier/donnees",
    "/lien",
    "/lien/donnees",
  ]) {
    assert.equal(
      (await check(path, fileSystem)).problem,
      "data-dir-not-a-folder",
      path,
    );
  }
});

test("a folder that cannot be written is refused", async () => {
  const report = await check(
    "/donnees",
    memory({ "/donnees": "read-only dir" }),
  );
  assert.equal(report.exists, true);
  assert.equal(report.problem, "data-dir-not-writable");
});
```

- [ ] **Les voir échouer** : `node --test "src/core/**/*.test.ts"`. Les deux fichiers échouent, car leurs modules n'existent pas.

- [ ] **Écrire le code**

`src/core/error-names.ts` devient :

```ts
/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
  "data-dir-relative",
  "data-dir-in-git-repo",
  "data-dir-not-a-folder",
  "data-dir-not-writable",
] as const;

export type ErrorName = (typeof errorNames)[number];
```

`src/core/data-dir/ports.ts` :

```ts
/** What the program knows of the machine it runs on. */
export interface Environment {
  readonly platform: NodeJS.Platform;
  readonly homeDir: string;
  readonly variables: Readonly<Record<string, string | undefined>>;
}

/** What the core asks of the disk. */
export interface FileSystem {
  /** Whether something bears this name, even a link that leads nowhere. */
  readonly exists: (path: string) => Promise<boolean>;
  /** The path with its links resolved, or null when it leads nowhere. */
  readonly realPath: (path: string) => Promise<string | null>;
  readonly isDirectory: (path: string) => Promise<boolean>;
  /** Tries for real, and leaves nothing behind: permissions alone do not tell on Windows. */
  readonly canCreateFileIn: (path: string) => Promise<boolean>;
}
```

`src/core/data-dir/locate.ts` :

```ts
import { posix, win32 } from "node:path";
import type { Environment } from "./ports.ts";

const folderName = "dev-job-hunt";

export interface DataDirLocation {
  readonly path: string;
  readonly source: "variable" | "system";
}

/** Where the user's data lives. Nothing is read nor created here. */
export function locateDataDir(environment: Environment): DataDirLocation {
  const chosen = environment.variables["DEV_JOB_HUNT_DATA_DIR"] ?? "";
  if (chosen !== "") return { path: chosen, source: "variable" };
  return { path: systemDataDir(environment), source: "system" };
}

function systemDataDir({ platform, homeDir, variables }: Environment): string {
  if (platform === "win32") {
    const roaming =
      variables["APPDATA"] ?? win32.join(homeDir, "AppData", "Roaming");
    return win32.join(roaming, folderName);
  }
  if (platform === "darwin") {
    return posix.join(homeDir, "Library", "Application Support", folderName);
  }
  // The XDG specification says to ignore a relative path.
  const xdg = variables["XDG_DATA_HOME"] ?? "";
  const share = posix.isAbsolute(xdg)
    ? xdg
    : posix.join(homeDir, ".local", "share");
  return posix.join(share, folderName);
}
```

`src/core/data-dir/check.ts` :

```ts
import { posix, win32 } from "node:path";
import type { ErrorName } from "../error-names.ts";
import type { DataDirLocation } from "./locate.ts";
import type { FileSystem } from "./ports.ts";

export interface DataDirReport extends DataDirLocation {
  readonly exists: boolean;
  readonly problem: Extract<ErrorName, `data-dir-${string}`> | null;
}

/** Says whether the user's data can live there. Never creates the folder. */
export async function checkDataDir(
  location: DataDirLocation,
  platform: NodeJS.Platform,
  fileSystem: FileSystem,
): Promise<DataDirReport> {
  const { isAbsolute, dirname, join } = platform === "win32" ? win32 : posix;
  const report = (
    exists: boolean,
    problem: DataDirReport["problem"],
  ): DataDirReport => ({
    ...location,
    exists,
    problem,
  });
  if (!isAbsolute(location.path)) return report(false, "data-dir-relative");

  const exists = await fileSystem.exists(location.path);
  // A folder that is not there yet will be created in its closest parent that is.
  let closest = location.path;
  while (!(await fileSystem.exists(closest)) && dirname(closest) !== closest) {
    closest = dirname(closest);
  }
  const real = await fileSystem.realPath(closest);
  if (real === null || !(await fileSystem.isDirectory(real))) {
    return report(exists, "data-dir-not-a-folder");
  }
  if (await isInGitRepository(real))
    return report(exists, "data-dir-in-git-repo");
  if (exists && !(await fileSystem.canCreateFileIn(real))) {
    return report(exists, "data-dir-not-writable");
  }
  return report(exists, null);

  async function isInGitRepository(path: string): Promise<boolean> {
    if (await fileSystem.exists(join(path, ".git"))) return true;
    const parent = dirname(path);
    return parent !== path && (await isInGitRepository(parent));
  }
}
```

- [ ] **Voir passer ces tests** : `node --test "src/core/**/*.test.ts"`, 16 tests. `tsc` réclame encore les phrases des nouveaux noms : elles
  arrivent plus bas.

## Les adaptateurs

- [ ] **Écrire le test qui échoue** : `src/adapters/file-system.test.ts`, sur de vrais dossiers temporaires

```ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileSystem } from "./file-system.ts";

function folder(t: TestContext): string {
  const path = realpathSync.native(mkdtempSync(join(tmpdir(), "file-system-")));
  t.after(() => {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
  });
  return path;
}

/** Nobody may write in the folder any more. It can still be removed at the end of the test. */
function forbidWriting(path: string): void {
  if (process.platform === "win32") {
    const everyone = "*S-1-1-0"; // Its name changes with the language of Windows.
    execFileSync("icacls", [path, "/deny", `${everyone}:(WD)`]);
  } else {
    chmodSync(path, 0o500);
  }
}

test("a file is created then removed: the folder is left as it was", async (t) => {
  const path = folder(t);
  assert.equal(await fileSystem.canCreateFileIn(path), true);
  assert.deepEqual(readdirSync(path), []);
});

test("a folder where writing is forbidden is seen", async (t) => {
  const path = folder(t);
  forbidWriting(path);
  assert.equal(await fileSystem.canCreateFileIn(path), false);
});

test("a link is resolved, and one that leads nowhere exists without a real path", async (t) => {
  const path = folder(t);
  const target = join(path, "cible");
  const link = join(path, "lien");
  mkdirSync(target);
  symlinkSync(target, link, "junction"); // Windows asks no privilege for a junction.
  assert.equal(await fileSystem.realPath(link), target);
  rmSync(target, { recursive: true });
  assert.equal(await fileSystem.realPath(link), null);
  assert.equal(await fileSystem.exists(link), true);
});

test("files, folders and what is missing are told apart", async (t) => {
  const path = folder(t);
  const file = join(path, "fichier");
  writeFileSync(file, "");
  assert.equal(await fileSystem.isDirectory(path), true);
  assert.equal(await fileSystem.isDirectory(file), false);
  assert.equal(await fileSystem.exists(join(path, "absent")), false);
  assert.equal(await fileSystem.realPath(join(path, "absent")), null);
  assert.equal(await fileSystem.exists(join(file, "dessous")), false);
});
```

- [ ] **Le voir échouer** : `node --test "src/adapters/*.test.ts"`.

- [ ] **Écrire le code**

`src/adapters/environment.ts` :

```ts
import { homedir } from "node:os";
import type { Environment } from "../core/data-dir/ports.ts";

export function readEnvironment(): Environment {
  return {
    platform: process.platform,
    homeDir: homedir(),
    variables: process.env,
  };
}
```

`src/adapters/file-system.ts` :

```ts
import { randomUUID } from "node:crypto";
import { lstat, open, realpath, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FileSystem } from "../core/data-dir/ports.ts";

export const fileSystem: FileSystem = {
  exists: (path) =>
    orElse(
      ["ENOENT", "ENOTDIR"],
      lstat(path).then(() => true),
      false,
    ),
  realPath: (path) => orElse(["ENOENT", "ENOTDIR"], realpath(path), null),
  isDirectory: async (path) => (await stat(path)).isDirectory(),
  canCreateFileIn: (path) =>
    orElse(["EACCES", "EPERM", "EROFS"], createThenRemove(path), false),
};

async function createThenRemove(folder: string): Promise<true> {
  const path = join(folder, `.dev-job-hunt-${randomUUID()}.tmp`);
  const file = await open(path, "wx"); // Never opens a file that is already there.
  try {
    await file.close();
  } finally {
    await rm(path, { force: true });
  }
  return true;
}

/** The fallback for the system errors expected here. Any other one is unexpected. */
async function orElse<T, F>(
  codes: string[],
  result: Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await result;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      codes.includes(String(error.code))
    ) {
      return fallback;
    }
    throw error;
  }
}
```

- [ ] **Voir passer ces tests** : `node --test "src/adapters/*.test.ts"`, 4 tests.

## La commande `doctor`

- [ ] **Écrire les tests qui échouent**

`src/cli/run.test.ts` devient :

```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run, type Ports } from "./run.ts";

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(dataDir: string, existing: readonly string[] = []): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    environment: {
      platform: "linux",
      homeDir: "/home/exemple",
      variables: { DEV_JOB_HUNT_DATA_DIR: dataDir },
    },
    fileSystem: {
      exists: (path) => Promise.resolve(exists(path)),
      realPath: (path) => Promise.resolve(exists(path) ? path : null),
      isDirectory: (path) => Promise.resolve(!path.endsWith("fichier")),
      canCreateFileIn: (path) =>
        Promise.resolve(!path.endsWith("lecture-seule")),
    },
  };
}

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
  readonly ports?: Ports;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios: Record<Exclude<ErrorName, "unexpected">, Scenario> = {
  "command-unknown": { args: ["voler"], exitCode: exitCodes.usage },
  "arguments-invalid": {
    args: ["doctor", "--couleur"],
    exitCode: exitCodes.usage,
  },
  "data-dir-relative": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("donnees"),
  },
  "data-dir-in-git-repo": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/depot/donnees", ["/depot", "/depot/.git"]),
  },
  "data-dir-not-a-folder": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/fichier", ["/fichier"]),
  },
  "data-dir-not-writable": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/lecture-seule", ["/lecture-seule"]),
  },
};

for (const [name, { args, exitCode, ports = machine("") }] of Object.entries(
  scenarios,
)) {
  test(`${name}: exit code ${String(exitCode)}, in text and in JSON`, async () => {
    const text = await run(args, ports);
    assert.equal(text.exitCode, exitCode);
    assert.notEqual(text.stdout + text.stderr, "");

    const json = await run([...args, "--json"], ports);
    assert.equal(json.exitCode, exitCode);
    const { schema, ok, errors } = JSON.parse(json.stdout) as Record<
      string,
      unknown
    >;
    assert.deepEqual(
      { schema, ok, errors },
      { schema: 1, ok: false, errors: [name] },
    );
    assert.equal(json.stderr, "");
  });
}

test("a usage error leaves the standard output empty", async () => {
  assert.equal((await run(["voler"], machine(""))).stdout, "");
});

test("a missing command is refused, and so is an argument too many", async () => {
  assert.equal((await run([], machine(""))).exitCode, exitCodes.usage);
  assert.equal(
    (await run(["doctor", "encore"], machine(""))).exitCode,
    exitCodes.usage,
  );
});

test("--help --json holds the help in the JSON", async () => {
  const { exitCode, stdout } = await run(["--help", "--json"], machine(""));
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Utilisation/);
});

test("doctor shows the folder, where it comes from, and that all is ready", async () => {
  const ports = machine("/donnees", ["/donnees"]);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/donnees\n.*DEV_JOB_HUNT_DATA_DIR\n.*existe\nTout est prêt\.\n$/,
  );

  assert.deepEqual(
    JSON.parse((await run(["doctor", "--json"], ports)).stdout),
    {
      schema: 1,
      ok: true,
      errors: [],
      dataDir: { path: "/donnees", source: "variable", exists: true },
    },
  );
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

`src/cli/main.test.ts` gagne trois imports et un test :

```diff
--- a/src/cli/main.test.ts
+++ b/src/cli/main.test.ts
@@ -1,5 +1,8 @@
 import assert from "node:assert/strict";
 import { spawnSync } from "node:child_process";
+import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
+import { tmpdir } from "node:os";
+import { join } from "node:path";
 import { test } from "node:test";
 import { fileURLToPath } from "node:url";
 
@@ -75,3 +78,18 @@
   const { stderr } = start(["--help"], { broken: true, env });
   assert.equal(stderr, "Erreur inattendue (Error, EIO).\n");
 });
+
+test("doctor refuses a real folder in a git repository, and does not create it", (t) => {
+  const repository = mkdtempSync(join(tmpdir(), "doctor-"));
+  t.after(() => {
+    rmSync(repository, { recursive: true, force: true });
+  });
+  mkdirSync(join(repository, ".git"));
+  const dataDir = join(repository, "donnees");
+  const { status, stdout } = start(["doctor"], {
+    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
+  });
+  assert.equal(status, 20);
+  assert.match(stdout, /dépôt git/);
+  assert.equal(existsSync(dataDir), false);
+});
```

- [ ] **Les voir échouer** : `node --test "src/cli/*.test.ts"`. `doctor` est encore une commande inconnue, et `docs/CLI.md` ne connaît pas
  les nouveaux noms.

- [ ] **Écrire le code**

`src/messages/fr.ts` devient :

```ts
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Erreur inattendue",
  "command-unknown": "Commande inconnue.",
  "arguments-invalid": "Option ou argument non reconnu.",
  "data-dir-relative": "Le chemin du dossier de données doit être absolu.",
  "data-dir-in-git-repo":
    "Le dossier de données est dans un dépôt git, une fois ses liens résolus : il pourrait être publié.",
  "data-dir-not-a-folder":
    "Le dossier de données est un fichier, ou un lien qui ne mène nulle part.",
  "data-dir-not-writable": "Le dossier de données refuse l'écriture.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "Pour voir l'aide : node src/cli/main.ts --help";

export const help = `Utilisation : node src/cli/main.ts <commande> [options]

Commandes :
  doctor    dit si l'outil est prêt, et où vivent vos données

Options :
  --json    écrit le résultat en JSON
  --help    affiche cette aide`;

export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
  const origin =
    source === "variable"
      ? "variable DEV_JOB_HUNT_DATA_DIR"
      : "dossier du système";
  const state = exists ? "existe" : "sera créé à la première écriture";
  return [
    `Dossier de données : ${path}`,
    `Origine : ${origin}`,
    ...(problem === null
      ? [`État : ${state}`, "Tout est prêt."]
      : [`Problème : ${errorMessages[problem]}`]),
  ].join("\n");
}
```

`src/cli/run.ts` devient :

```ts
import { parseArgs } from "node:util";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { ErrorName } from "../core/error-names.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/fr.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

/** What the commands need of the outside world. main.ts gives the real one, a test an invented one. */
export interface Ports {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
}

export async function run(
  args: readonly string[],
  ports: Ports,
): Promise<Outcome> {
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
  const [command, ...rest] = parsed.positionals;
  if (command !== "doctor") return usageError("command-unknown", json);
  if (rest.length > 0) return usageError("arguments-invalid", json);
  return await doctor(json, ports);
}

async function doctor(
  json: boolean,
  { environment, fileSystem }: Ports,
): Promise<Outcome> {
  const location = locateDataDir(environment);
  const report = await checkDataDir(location, environment.platform, fileSystem);
  const { problem, ...dataDir } = report;
  return {
    exitCode: problem === null ? exitCodes.ok : exitCodes.problemFound,
    stdout: json
      ? toJson(problem === null ? [] : [problem], { dataDir })
      : `${doctorReport(report)}\n`,
    stderr: "",
  };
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

`src/cli/main.ts` devient :

```ts
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);

async function outcomeOf(): Promise<Outcome> {
  try {
    return await run(args, { environment: readEnvironment(), fileSystem });
  } catch (error) {
    return describeUnexpected(error, {
      json: asksForJson(args),
      wholeError: showsWholeErrors(process.env),
    });
  }
}

const outcome = await outcomeOf();
process.stdout.write(outcome.stdout);
process.stderr.write(outcome.stderr);
// Not process.exit(), which can cut the output short.
process.exitCode = outcome.exitCode;
```

`docs/CLI.md` devient :

````md
# La ligne de commande

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

`doctor` dit si l'outil est prêt. Il affiche le dossier de vos données et d'où il vient, sans jamais le créer.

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

`doctor` ajoute `dataDir`, avec `path` (le dossier), `source` (`variable` ou `system`) et `exists`. Le chemin contient
souvent votre nom : ne publiez pas cette sortie.

## Noms d'erreur

| Nom                     | Code | Quand                                                        |
| ----------------------- | ---- | ------------------------------------------------------------ |
| `unexpected`            | `1`  | une erreur que le programme n'a pas prévue                   |
| `command-unknown`       | `2`  | la commande n'existe pas, ou elle manque                     |
| `arguments-invalid`     | `2`  | une option ou un argument n'est pas reconnu                  |
| `data-dir-relative`     | `20` | le chemin du dossier de données n'est pas absolu             |
| `data-dir-in-git-repo`  | `20` | le dossier est dans un dépôt git, une fois ses liens résolus |
| `data-dir-not-a-folder` | `20` | ce chemin est un fichier, ou un lien qui ne mène nulle part  |
| `data-dir-not-writable` | `20` | le dossier existe, mais on ne peut pas y écrire              |

## Le dossier de données

| Système | Dossier                                                            |
| ------- | ------------------------------------------------------------------ |
| Windows | `%APPDATA%\dev-job-hunt`                                           |
| Linux   | `$XDG_DATA_HOME/dev-job-hunt`, sinon `~/.local/share/dev-job-hunt` |
| macOS   | `~/Library/Application Support/dev-job-hunt`                       |

La variable `DEV_JOB_HUNT_DATA_DIR` en choisit un autre, par un chemin absolu. Vide, elle ne compte pas.

Sous Windows, un programme lancé depuis certaines applications voit une copie privée de `%APPDATA%`. Si vos données
semblent absentes, comparez ce qu'affiche `doctor` dans un terminal, et choisissez un dossier avec la variable.

## Voir une erreur inattendue en entier

Le programme n'affiche que le type et le code système d'une erreur inattendue : son message contient souvent un
chemin, donc un nom. Avec la variable `DEV_JOB_HUNT_DEBUG=1`, il affiche aussi le message et la pile, sur la sortie
d'erreur. Le JSON ne les contient jamais, et la variable est ignorée en CI, où les journaux sont publics.
````

- [ ] **Voir les tests passer** : `pnpm run check`. Les 66 tests passent, dont 38 dans `src`, et les autres contrôles sont propres.

- [ ] **Commit**

```
git add src docs/CLI.md
```

```
git commit -m "Say where the user's data lives, and whether it can"
```
