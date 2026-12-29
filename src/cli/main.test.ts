import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("doctor refuses a real folder in a git repository, and does not create it", (t) => {
  const repository = mkdtempSync(join(tmpdir(), "doctor-"));
  t.after(() => {
    rmSync(repository, { recursive: true, force: true });
  });
  mkdirSync(join(repository, ".git"));
  const dataDir = join(repository, "donnees");
  const { status, stdout } = start(["doctor"], {
    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
  });
  assert.equal(status, 20);
  assert.match(stdout, /dépôt git/);
  assert.equal(existsSync(dataDir), false);
});
