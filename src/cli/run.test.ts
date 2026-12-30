import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { exampleCv } from "../core/cv/example.ts";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run, type Ports } from "./run.ts";

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(
  dataDir: string,
  existing: readonly string[] = [],
  disk = memoryDisk(),
): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    disk,
    environment: {
      platform: "linux",
      homeDir: "/home/example",
      variables: { DEV_JOB_HUNT_DATA_DIR: dataDir },
    },
    fileSystem: {
      exists: (path) => Promise.resolve(exists(path)),
      realPath: (path) => Promise.resolve(exists(path) ? path : null),
      isDirectory: (path) => Promise.resolve(!path.endsWith("file")),
      canCreateFileIn: (path) => Promise.resolve(!path.endsWith("read-only")),
    },
  };
}

/** A machine whose data folder is ready, with these CVs in it. */
function machineWith(cvs: Readonly<Record<string, string>>): Ports {
  const files = Object.entries(cvs).map(([name, content]) => [
    `/data/cvs/${name}.json`,
    content,
  ]);
  return machine(
    "/data",
    ["/data"],
    memoryDisk(Object.fromEntries(files) as Record<string, string>),
  );
}

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
  readonly ports?: Ports;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios: Record<Exclude<ErrorName, "unexpected">, Scenario> = {
  "command-unknown": { args: ["fly"], exitCode: exitCodes.usage },
  "arguments-invalid": {
    args: ["doctor", "--color"],
    exitCode: exitCodes.usage,
  },
  "data-dir-relative": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("data"),
  },
  "data-dir-in-git-repo": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/repository/data", ["/repository", "/repository/.git"]),
  },
  "data-dir-not-a-folder": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/file", ["/file"]),
  },
  "data-dir-not-writable": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/read-only", ["/read-only"]),
  },
  "cv-name-invalid": {
    args: ["cv", "new", "My CV"],
    exitCode: exitCodes.usage,
    ports: machineWith({}),
  },
  "cv-not-found": {
    args: ["cv", "new", "web", "--from", "absent"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({}),
  },
  "cv-already-exists": {
    args: ["cv", "new", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ web: "{}" }),
  },
  "cv-unreadable": {
    args: ["cv", "new", "web", "--from", "broken"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ broken: "{" }),
  },
  "cv-invalid": {
    args: ["cv", "new", "web", "--from", "wrong"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ wrong: JSON.stringify({ ...exampleCv, scale: 9 }) }),
  },
  "cv-version-newer": {
    args: ["cv", "new", "web", "--from", "newer"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({ newer: '{ "version": 99 }' }),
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
  assert.equal((await run(["fly"], machine(""))).stdout, "");
});

test("a missing command is refused, and so is an argument too many", async () => {
  assert.equal((await run([], machine(""))).exitCode, exitCodes.usage);
  assert.equal(
    (await run(["doctor", "again"], machine(""))).exitCode,
    exitCodes.usage,
  );
});

test("--help --json holds the help in the JSON", async () => {
  const { exitCode, stdout } = await run(["--help", "--json"], machine(""));
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Usage/);
});

test("doctor shows the folder, where it comes from, and that all is ready", async () => {
  const ports = machine("/data", ["/data"]);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nEverything is ready\.\n$/,
  );

  assert.deepEqual(
    JSON.parse((await run(["doctor", "--json"], ports)).stdout),
    {
      schema: 1,
      ok: true,
      errors: [],
      dataDir: { path: "/data", source: "variable", exists: true },
    },
  );
});

test("cv new shows the path of the new CV", async () => {
  const text = await run(["cv", "new", "web"], machineWith({}));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(text.stdout, /\/data\/cvs\/web\.json\n$/);

  const json = await run(["cv", "new", "web", "--json"], machineWith({}));
  assert.deepEqual(JSON.parse(json.stdout), {
    schema: 1,
    ok: true,
    errors: [],
    path: "/data/cvs/web.json",
  });
});

test("a wrong field is shown by its path, in text and in JSON", async () => {
  const { args, ports } = scenarios["cv-invalid"];
  assert.ok(ports);
  assert.match((await run(args, ports)).stderr, /^ {2}scale$/m);
  const json = await run([...args, "--json"], ports);
  assert.deepEqual((JSON.parse(json.stdout) as { fields: string[] }).fields, [
    "scale",
  ]);
});

test("the data folder is checked before a CV is written", async () => {
  const disk = memoryDisk();
  const repository = ["/repository", "/repository/.git"];
  const ports = machine("/repository/data", repository, disk);
  const { exitCode, stderr } = await run(["cv", "new", "web"], ports);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /git repository/);
  assert.equal(disk.files.size, 0);
});

test("a cv command that is incomplete, or given too much, is a usage error", async () => {
  const wrong: [string[], ErrorName][] = [
    [["cv"], "command-unknown"],
    [["cv", "fly", "web"], "command-unknown"],
    [["cv", "new"], "arguments-invalid"],
    [["cv", "new", "web", "again"], "arguments-invalid"],
    [["doctor", "--from", "web"], "arguments-invalid"],
  ];
  for (const [args, error] of wrong) {
    const json = await run([...args, "--json"], machineWith({}));
    assert.equal(json.exitCode, exitCodes.usage, args.join(" "));
    assert.deepEqual((JSON.parse(json.stdout) as { errors: unknown }).errors, [
      error,
    ]);
  }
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
