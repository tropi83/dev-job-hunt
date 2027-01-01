import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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
import { join, sep } from "node:path";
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

test("an unknown command is refused, with exit code 2", () => {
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

test("doctor refuses a real folder in a git repository, and does not create it", (t) => {
  const repository = mkdtempSync(join(tmpdir(), "doctor-"));
  t.after(() => {
    rmSync(repository, { recursive: true, force: true });
  });
  mkdirSync(join(repository, ".git"));
  const dataDir = join(repository, "data");
  const { status, stdout } = start(["doctor"], {
    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
  });
  assert.equal(status, 20);
  assert.match(stdout, /git repository/);
  assert.equal(existsSync(dataDir), false);
});

test("cv new writes a CV in a real folder, then a copy of it", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-new-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  assert.equal(start(["cv", "new", "web"], { env }).status, 0);
  const copy = start(["cv", "new", "copy", "--from", "web"], { env });
  assert.equal(copy.status, 0);
  assert.ok(copy.stdout.includes(join(dataDir, "cvs", "copy.json")));
  assert.deepEqual(readdirSync(join(dataDir, "cvs")).toSorted(), [
    "copy.json",
    "web.json",
  ]);
  assert.deepEqual(readdirSync(join(dataDir, "schemas")), ["cv-1.json"]);
});

test("cv preview makes a real PDF, and keeps it when the next one is refused", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-preview-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  const { status, stdout, stderr } = start(["cv", "preview", "web", "--json"], {
    env,
  });
  const path = join(dataDir, "previews", "web.pdf");
  assert.deepEqual([status, stderr], [0, ""]);
  assert.equal((JSON.parse(stdout) as { path: string }).path, path);
  const pdf = readFileSync(path);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

  const cv = join(dataDir, "cvs", "web.json");
  const content = readFileSync(cv, "utf8");
  writeFileSync(cv, content.replace('"Web developer"', '"\u4e16"'));
  assert.equal(start(["cv", "preview", "web"], { env }).status, 20);
  assert.deepEqual(readFileSync(path), pdf);
  assert.deepEqual(readdirSync(join(dataDir, "previews")), ["web.pdf"]);
});

test("cv export makes its own PDF, whatever the preview holds", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-export-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  mkdirSync(join(dataDir, "previews"));
  writeFileSync(join(dataDir, "previews", "web.pdf"), "falsified");
  const { status, stderr } = start(["cv", "export", "web"], { env });
  assert.deepEqual([status, stderr], [0, ""]);

  const [folder = "", ...others] = readdirSync(join(dataDir, "exports"));
  assert.match(folder, /^\d{4}-\d\d-\d\d_\d{6}_web_web-developer$/u);
  assert.deepEqual(others, []);
  const path = join(dataDir, "exports", folder);
  assert.deepEqual(readdirSync(path).toSorted(), [
    "CV_Camille_EXEMPLE_Web_developer.pdf",
    "cv-exemple-camille.json",
    "export.json",
  ]);
  const pdf = readFileSync(join(path, "CV_Camille_EXEMPLE_Web_developer.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});

// Opens no window on the screen, and takes a line of the standard input for Ctrl+C.
const withoutWindow =
  "data:text/javascript," +
  encodeURIComponent(
    'import child from "node:child_process"; import { syncBuiltinESMExports } from "node:module";' +
      "const { spawn } = child;" +
      "child.spawn = (command, args, options) => args.some((it) => it.includes('/#'))" +
      " ? spawn(process.execPath, ['-e', ''], options) : spawn(command, args, options);" +
      "syncBuiltinESMExports();" +
      "process.stdin.once('data', () => { process.stdin.destroy(); process.emit('SIGINT'); });" +
      "process.stdin.unref();",
  );

test("cv edit serves the real page until it is stopped", async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-edit-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { ...process.env, DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  const child = spawn(
    process.execPath,
    ["--import", withoutWindow, main, "cv", "edit", "web"],
    { env, stdio: "pipe" },
  );
  t.after(() => child.kill());
  let output = "";
  child.stderr.on("data", (part) => (output += String(part)));
  const address = await new Promise<string>((resolve, reject) => {
    child.stdout.on("data", (part) => {
      output += String(part);
      const [found] = /http:\S+/u.exec(output) ?? [];
      if (found !== undefined) resolve(found);
    });
    child.on("exit", () => {
      reject(new Error(output));
    });
  });
  const { origin, hash } = new URL(address);
  assert.match(await (await fetch(origin)).text(), /editor\.js/u);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  const answer = await fetch(`${origin}/change`, {
    method: "POST",
    headers: { "x-secret": hash.slice(1) },
    body: JSON.stringify({ change, revision: 0 }),
  });
  assert.equal(answer.status, 200);
  const cv = readFileSync(join(dataDir, "cvs", "web.json"), "utf8");
  assert.match(cv, /"label": "Tester"/u);

  const ended = new Promise((resolve) => child.on("exit", resolve));
  child.stdin.write("\n");
  assert.equal(await ended, 0, output);
  assert.match(output, /Everything is saved\.\n$/u);
});

test("doctor shows the version of the real Chrome", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "doctor-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const { status, stdout, stderr } = start(["doctor"], {
    env: { DEV_JOB_HUNT_DATA_DIR: dataDir },
  });
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /^Google Chrome: \d+\.[\d.]+$/m);
});

test("skills install writes a command that a shell runs from the folder of the data", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "skills-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { DEV_JOB_HUNT_DATA_DIR: dataDir };
  assert.equal(start(["skills", "install"], { env }).status, 0);
  const skills = join(dataDir, ".claude", "skills");
  assert.deepEqual(readdirSync(skills).toSorted(), [
    "find-offers",
    "prepare-application",
  ]);
  const text = readFileSync(
    join(skills, "prepare-application", "SKILL.md"),
    "utf8",
  );
  const [, command = ""] = /`([^`]+ doctor --json)`/.exec(text) ?? [];
  // A version manager may give another Node in this folder: the command names the right one.
  assert.ok(command.startsWith(`"${process.execPath.replaceAll(sep, "/")}" `));
  const { stdout } = spawnSync(command, {
    shell: true,
    cwd: dataDir,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  const { dataDir: found } = JSON.parse(stdout) as {
    dataDir: { path: string };
  };
  assert.equal(found.path, dataDir);
});
