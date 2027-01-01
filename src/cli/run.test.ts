import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { exampleCv } from "../core/cv/example.ts";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exampleApplication } from "../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
import { themeIn } from "../testing/theme.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run, type Ports } from "./run.ts";

/** An editor without a browser: `use` does what the person would, then it is stopped. */
function editorWith(
  use: (
    ask: (name: string, body: unknown) => Promise<unknown>,
  ) => unknown = () => undefined,
  said: string[] = [],
): Ports["editor"] {
  return {
    folder: "/tool/page",
    openBrowser: inventedBrowser(),
    servePage: async ({ folder, calls, first = "" }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body) => calls[name]?.(body) ?? assert.fail());
      return {
        address: `http://127.0.0.1:1/${first}#secret`,
        close: () => {
          said.push("closed");
          return Promise.resolve();
        },
      };
    },
    openPage: (address) => {
      said.push(`opened ${address}`);
    },
    untilStopped: () => Promise.resolve(),
    say: (text) => {
      said.push(text);
    },
  };
}

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(
  dataDir: string,
  existing: readonly string[] = [],
  disk = memoryDisk(),
): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    disk,
    defaultTheme: "/tool/theme",
    skills: "/tool/skills",
    toolCommand: "the tool",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    now: () => new Date(2026, 11, 30, 14, 32, 7),
    describeTool: () =>
      Promise.resolve({
        version: "1.0.0",
        commit: null,
        hasUncommittedChanges: null,
      }),
    editor: editorWith(),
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
function machineWith(
  cvs: Readonly<Record<string, string>>,
  changes: Partial<Ports> = {},
  locked: readonly string[] = [],
): Ports {
  const files: Record<string, string | Uint8Array> = themeIn("/tool/theme");
  for (const [name, content] of Object.entries(cvs)) {
    files[`/data/cvs/${name}.json`] = content;
  }
  const disk = memoryDisk(files, { locked });
  return { ...machine("/data", ["/data"], disk), ...changes };
}

/** The example, changed, under the name "web". */
const web = (changes: object = {}) => ({
  web: JSON.stringify({ ...exampleCv, ...changes }),
});

/** A machine that holds the example, and an application to it named "workshop". */
function machineWithApplication(content: string): Ports {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    "/data/cvs/web.json": web().web,
    "/data/applications/workshop/application.json": content,
  });
  return machineWith({}, { disk });
}

const application = (changes: object = {}) =>
  JSON.stringify({ ...exampleApplication, ...changes });

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
  readonly ports?: Ports;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet. Those of a file that changed elsewhere have
// their own below: only the editor gives them, and it has no JSON.
const scenarios: Record<
  Exclude<
    ErrorName,
    "unexpected" | "cv-changed-elsewhere" | "application-changed-elsewhere"
  >,
  Scenario
> = {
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
  "cv-character-unsupported": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(
      web({ basics: { ...exampleCv.basics, label: "\u0416" } }),
    ),
  },
  "cv-too-long": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), {
      openBrowser: inventedBrowser({ height: 900 }),
    }),
  },
  "cv-text-too-small": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), { openBrowser: inventedBrowser({ size: 7 }) }),
  },
  "theme-not-found": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web({ theme: "absent" })),
  },
  "theme-invalid": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: {
      ...machineWith({}),
      disk: memoryDisk({
        "/data/cvs/web.json": web().web,
        ...themeIn("/tool/theme", { "style.css": '@import "other.css";' }),
      }),
    },
  },
  "browser-not-found": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), { openBrowser: () => Promise.resolve(null) }),
  },
  "pdf-check-failed": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), {
      readPdf: async (bytes) => ({
        ...(await readInventedPdf(bytes)),
        text: "changed",
      }),
    }),
  },
  "output-locked": {
    args: ["cv", "preview", "web"],
    exitCode: exitCodes.problemFound,
    ports: machineWith(web(), {}, ["/data/previews/web.pdf"]),
  },
  "application-name-invalid": {
    args: ["application", "preview", "My application"],
    exitCode: exitCodes.usage,
    ports: machineWith({}),
  },
  "application-not-found": {
    args: ["application", "preview", "absent"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({}),
  },
  "application-unreadable": {
    args: ["application", "preview", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication("{"),
  },
  "application-invalid": {
    args: ["application", "preview", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication(application({ steps: [] })),
  },
  "cv-skill-unknown": {
    args: ["application", "export", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication(
      application({ changes: { skills: [{ name: "Invented Skill" }] } }),
    ),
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
  const disk = memoryDisk({ "/data/guard-words.txt": "zorglub\n" });
  const ports = machine("/data", ["/data"], disk);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nGoogle Chrome: 1\.2\.3\nWords that the guard refuses: 1\nEverything is ready\.\n$/,
  );

  assert.deepEqual(
    JSON.parse((await run(["doctor", "--json"], ports)).stdout),
    {
      schema: 1,
      ok: true,
      errors: [],
      dataDir: { path: "/data", source: "variable", exists: true },
      browser: { name: "chrome", version: "1.2.3" },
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

test("doctor closes the browser it opened", async () => {
  const log: string[] = [];
  const openBrowser = inventedBrowser({ log });
  await run(["doctor"], machineWith({}, { openBrowser }));
  assert.deepEqual(log, ["close"]);
});

test("doctor shows every problem, and not only the first one", async () => {
  const openBrowser = () => Promise.resolve(null);
  const ports = { ...machine("data"), openBrowser };
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.problemFound);
  assert.match(text.stdout, /must be absolute/);
  assert.match(text.stdout, /Google Chrome is not installed/);
  assert.doesNotMatch(text.stdout, /ready|guard/);

  const json = await run(["doctor", "--json"], ports);
  const { errors, browser, guardWords } = JSON.parse(json.stdout) as Record<
    string,
    unknown
  >;
  assert.deepEqual(errors, ["data-dir-relative", "browser-not-found"]);
  assert.equal(browser, null);
  assert.equal(guardWords, null);
});

test("doctor shows what an export that was cut has left, and leaves it there", async () => {
  const path = "/data/exports/.prepared-1";
  const disk = memoryDisk({ [`${path}/a.pdf`]: "" });
  const ports = machineWith({}, { disk });
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.ok(text.stdout.includes(`  ${path}\n`));
  const json = await run(["doctor", "--json"], ports);
  assert.deepEqual(
    (JSON.parse(json.stdout) as { leftovers: unknown }).leftovers,
    [path],
  );
  assert.ok(disk.files.has(`${path}/a.pdf`));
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

test("cv preview shows the path of the PDF", async () => {
  const text = await run(["cv", "preview", "web"], machineWith(web()));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(text.stdout, /\/data\/previews\/web\.pdf\n$/);
});

test("cv export shows the path of the PDF, in its own folder", async () => {
  const { exitCode, stdout } = await run(
    ["cv", "export", "web", "--json"],
    machineWith(web()),
  );
  assert.equal(exitCode, exitCodes.ok);
  assert.equal(
    (JSON.parse(stdout) as { path: string }).path,
    "/data/exports/2026-12-30_143207_web_web-developer/CV_Camille_EXEMPLE_Web_developer.pdf",
  );
});

test("application preview and export show the path of the PDF", async () => {
  const ports = machineWithApplication(application());
  const preview = await run(["application", "preview", "workshop"], ports);
  assert.equal(preview.exitCode, exitCodes.ok);
  assert.match(preview.stdout, /previews\/application_workshop\.pdf\n$/);

  const args = ["application", "export", "workshop", "--json"];
  const { path } = JSON.parse((await run(args, ports)).stdout) as {
    path: string;
  };
  assert.equal(
    path,
    "/data/exports/2026-12-30_143207_workshop_full-stack-developer/CV_Camille_EXEMPLE_Full_stack_developer.pdf",
  );
});

test("application list shows where each application stands", async () => {
  const ports = machineWithApplication(application());
  const text = await run(["application", "list"], ports);
  assert.deepEqual(text, {
    exitCode: exitCodes.ok,
    stdout:
      "2027-01-04  prepared   workshop: Full stack developer, Fictional Workshop\n",
    stderr: "",
  });

  const { cv, offer, steps } = exampleApplication;
  const json = await run(["application", "list", "--json"], ports);
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: true, errors: [] },
    applications: [{ name: "workshop", cv, offer, steps }],
    problems: [],
  });
});

test("application list says that there is none yet", async () => {
  const text = await run(["application", "list"], machineWith({}));
  assert.equal(text.exitCode, exitCodes.ok);
  assert.equal(text.stdout, "No application yet.\n");
});

test("application list shows what it cannot read, and ends with the code of a problem", async () => {
  const ports = machineWithApplication(application({ steps: [] }));
  const text = await run(["application", "list"], ports);
  assert.equal(text.exitCode, exitCodes.problemFound);
  assert.equal(text.stdout, "");
  assert.match(text.stderr, /^workshop: Some fields.*\n {2}steps\n$/);

  const json = await run(["application", "list", "--json"], ports);
  assert.equal(json.exitCode, exitCodes.problemFound);
  assert.equal(json.stderr, "");
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: false, errors: ["application-invalid"] },
    applications: [],
    problems: [
      {
        application: "workshop",
        error: "application-invalid",
        fields: ["steps"],
      },
    ],
  });
});

test("application list looks for nothing in a folder that must not be used", async () => {
  const { exitCode, stderr } = await run(
    ["application", "list"],
    machine("data"),
  );
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /must be absolute/);
});

test("skills install shows where the skills are, and where to open Claude Code", async () => {
  const disk = memoryDisk({ "/tool/skills/apply/SKILL.md": "{{tool}}" });
  const ports = machineWith({}, { disk });
  const text = await run(["skills", "install"], ports);
  assert.deepEqual(text, {
    exitCode: exitCodes.ok,
    stdout:
      "Skills installed: /data/.claude/skills\nOpen Claude Code in the data folder to use them.\n",
    stderr: "",
  });
  const path = "/data/.claude/skills";
  assert.equal(disk.files.get(`${path}/apply/SKILL.md`), "the tool");

  const json = await run(["skills", "install", "--json"], ports);
  assert.deepEqual(JSON.parse(json.stdout), {
    ...{ schema: 1, ok: true, errors: [] },
    path,
  });
});

test("skills install says when another program holds a skill", async () => {
  const disk = memoryDisk(
    { "/tool/skills/apply/SKILL.md": "new" },
    { locked: ["/data/.claude/skills/apply/SKILL.md"] },
  );
  const ports = machineWith({}, { disk });
  const text = await run(["skills", "install"], ports);
  assert.equal(text.exitCode, exitCodes.problemFound);
  assert.match(text.stderr, /Another program/);
  const json = await run(["skills", "install", "--json"], ports);
  assert.deepEqual((JSON.parse(json.stdout) as { errors: unknown }).errors, [
    "output-locked",
  ]);
});

test("a skill that is refused is shown by its path, and never by its name", async () => {
  const { args, ports } = scenarios["cv-skill-unknown"];
  assert.ok(ports);
  const text = await run(args, ports);
  assert.match(text.stderr, /^ {2}changes\.skills\[0\]\.name$/m);
  const json = await run([...args, "--json"], ports);
  assert.doesNotMatch(text.stderr + json.stdout, /invented skill/i);
});

test("each problem says what to do, and its JSON holds the details", async () => {
  const expected: [ErrorName, RegExp, object][] = [
    [
      "cv-too-long",
      /"scale": 0\.88.* 8\.8 pt/,
      { fit: { scale: 0.88, points: 8.8 } },
    ],
    ["cv-text-too-small", /7 pt.* 7\.2 pt/, { points: 7 }],
    [
      "theme-invalid",
      /style\.css: @import/,
      { file: "style.css", refused: "@import" },
    ],
    ["pdf-check-failed", /the text/, { check: "text" }],
    [
      "cv-character-unsupported",
      /^ {2}basics\.label$/m,
      { fields: ["basics.label"] },
    ],
  ];
  for (const [name, sentence, details] of expected) {
    const { args, ports } = scenarios[name as keyof typeof scenarios];
    assert.ok(ports);
    assert.match((await run(args, ports)).stderr, sentence);
    const json = await run([...args, "--json"], ports);
    assert.deepEqual(JSON.parse(json.stdout), {
      ...{ schema: 1, ok: false, errors: [name] },
      ...details,
    });
  }
});

test("a text that cannot be reduced enough has to be shortened", async () => {
  const openBrowser = inventedBrowser({ height: 2000 });
  const ports = machineWith(web(), { openBrowser });
  const { stderr } = await run(["cv", "preview", "web"], ports);
  assert.match(stderr, /7\.2 pt.*shorten/i);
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
    [["cv", "preview", "web", "--from", "other"], "arguments-invalid"],
    [["cv", "edit", "web"], "arguments-invalid"],
    [["cv", "edit"], "arguments-invalid"],
    [["cv", "edit", "web", "other"], "arguments-invalid"],
    [["cv", "edit", "web", "--from", "other"], "arguments-invalid"],
    [["application"], "command-unknown"],
    [["application", "new", "workshop"], "command-unknown"],
    [["application", "export"], "arguments-invalid"],
    [["application", "edit", "workshop"], "arguments-invalid"],
    [["application", "edit"], "arguments-invalid"],
    [["application", "edit", "a", "b"], "arguments-invalid"],
    [["application", "edit", "a", "--from", "web"], "arguments-invalid"],
    [["application", "list", "workshop"], "arguments-invalid"],
    [["application", "list", "--from", "web"], "arguments-invalid"],
    [["skills"], "command-unknown"],
    [["skills", "install", "apply"], "arguments-invalid"],
    [["application", "export", "a", "--from", "web"], "arguments-invalid"],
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

const setLabel = (value: string) => ({
  change: { do: "set", field: "basics.label", value },
  revision: 0,
});

test("cv edit shows the address, saves what is changed, and stops when it is asked", async () => {
  const said: string[] = [];
  const editor = editorWith((ask) => ask("change", setLabel("Tester")), said);
  const ports = machineWith(web(), { editor });
  assert.deepEqual(await run(["cv", "edit", "web"], ports), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  const [address = "", ...after] = said;
  assert.match(address, /^Editing web: http:\/\/127\.0\.0\.1:1\/#secret\n/u);
  assert.deepEqual(after, ["opened http://127.0.0.1:1/#secret", "closed"]);
  const saved = await ports.disk.readText("/data/cvs/web.json");
  assert.match(String(saved), /"label": "Tester"/u);
});

test("cv edit says what it could not save, and ends with the code of a problem", async () => {
  const ports: Ports = machineWith(web(), {
    editor: editorWith((ask) => ask("change", setLabel(""))),
  });
  const empty = await run(["cv", "edit", "web"], ports);
  assert.equal(empty.exitCode, exitCodes.problemFound);
  assert.match(empty.stderr, /^Some fields.*\n {2}basics\.label\n$/u);

  const changed: Ports = machineWith(web(), {
    editor: editorWith(async (ask) => {
      await changed.disk.replaceFile("/data/cvs/web.json", "{");
      await ask("change", setLabel("Tester"));
    }),
  });
  const { exitCode, stderr } = await run(["cv", "edit", "web"], changed);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /^Another program changed the file/u);
  assert.equal(await changed.disk.readText("/data/cvs/web.json"), "{");
});

test("an export made from the editor is the one of cv export", async () => {
  const filesAfter = async (args: string[], changes: Partial<Ports> = {}) => {
    const disk = memoryDisk({
      ...themeIn("/tool/theme"),
      "/data/cvs/web.json": web().web,
    });
    const outcome = await run(args, machineWith({}, { ...changes, disk }));
    assert.equal(outcome.exitCode, exitCodes.ok, outcome.stderr);
    return [...disk.files].filter(([path]) => path.includes("/exports/"));
  };
  const editor = editorWith((ask) => ask("export", {}));
  const exported = await filesAfter(["cv", "export", "web"]);
  assert.equal(exported.length, 3);
  assert.deepEqual(
    await filesAfter(["cv", "edit", "web"], { editor }),
    exported,
  );
});

test("cv edit opens nothing without Chrome, and closes its own at the end", async () => {
  const said: string[] = [];
  const none = { openBrowser: () => Promise.resolve(null) };
  const without = { ...editorWith(() => undefined, said), ...none };
  const ports = machineWith(web(), { editor: without });
  const { exitCode, stderr } = await run(["cv", "edit", "web"], ports);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /Google Chrome/u);
  assert.deepEqual(said, []);

  const log: string[] = [];
  const editor = { ...editorWith(), openBrowser: inventedBrowser({ log }) };
  await run(["cv", "edit", "web"], machineWith(web(), { editor }));
  assert.deepEqual(log, ["close"]);
});

test("cv edit opens nothing for a CV or a theme that it cannot read", async () => {
  const said: string[] = [];
  const editor = editorWith(() => undefined, said);
  for (const cvs of [{}, { web: "{" }, web({ theme: "absent" })]) {
    const ports = machineWith(cvs, { editor });
    const { exitCode, stderr } = await run(["cv", "edit", "web"], ports);
    assert.equal(exitCode, exitCodes.problemFound);
    assert.notEqual(stderr, "");
  }
  assert.deepEqual(said, []);
});

const workshop = "/data/applications/workshop";
const editWorkshop = ["application", "edit", "workshop"];

const writeLabel = (value: string, revision = 0) => ({
  change: { do: "write", field: "basics.label", value },
  revision,
});

/** A machine with the application "workshop", and what somebody does in its editor. */
function machineToEdit(
  use?: (
    ask: (name: string, body?: unknown) => Promise<unknown>,
    ports: Ports,
  ) => unknown,
  said: string[] = [],
  application: object = exampleApplication,
): Ports {
  const ports: Ports = {
    ...machineWithApplication(JSON.stringify(application)),
    editor: editorWith(
      (ask) => use?.((name, body = {}) => ask(name, body), ports),
      said,
    ),
  };
  return ports;
}

test("application edit opens the page of the application, and saves what is changed", async () => {
  const said: string[] = [];
  const ports = machineToEdit(async (ask) => {
    await ask("application/change", writeLabel("Tester"));
    await ask("letter/change", { change: "Dear team", revision: 0 });
  }, said);
  assert.deepEqual(await run(editWorkshop, ports), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  const [address = "", ...after] = said;
  const page = "http://127.0.0.1:1/application.html#secret";
  assert.ok(address.startsWith(`Editing workshop: ${page}\n`));
  assert.deepEqual(after, [`opened ${page}`, "closed"]);
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  assert.match(String(saved), /"label": "Tester"/u);
  const letter = await ports.disk.readText(`${workshop}/letter.txt`);
  assert.equal(letter, "Dear team");
});

test("application edit writes nothing by being opened, even when a file changes meanwhile", async () => {
  const ports = machineToEdit(async (ask, { disk }) => {
    await ask("application/open");
    await ask("letter/open");
    await disk.replaceFile(`${workshop}/letter.txt`, "From Claude");
  });
  const { exitCode } = await run(editWorkshop, ports);
  assert.equal(exitCode, exitCodes.ok);
  const { disk } = ports;
  assert.equal(
    await disk.readText(`${workshop}/application.json`),
    JSON.stringify(exampleApplication),
  );
  assert.equal(await disk.readText(`${workshop}/letter.txt`), "From Claude");
});

test("application edit says each thing that it could not save", async () => {
  const ports = machineToEdit(async (ask, { disk }) => {
    await ask("application/change", writeLabel(""));
    await disk.replaceFile(`${workshop}/letter.txt`, "From Claude");
    await ask("letter/change", { change: "Mine", revision: 0 });
    await ask("open");
    await ask("change", setLabel(""));
  });
  const { exitCode, stdout, stderr } = await run(editWorkshop, ports);
  assert.deepEqual([exitCode, stdout], [exitCodes.problemFound, ""]);
  assert.match(
    stderr,
    /^Some fields of the application.*\n {2}changes\.label/u,
  );
  assert.match(stderr, /^Another program changed.*\n {2}letter\.txt$/mu);
  assert.match(stderr, /^Some fields of the CV.*\n {2}basics\.label$/mu);
  const letter = await ports.disk.readText(`${workshop}/letter.txt`);
  assert.equal(letter, "From Claude");
});

test("an export made from the editor is the one of application export", async () => {
  const filesAfter = async (args: string[], ports: Ports) => {
    await ports.disk.replaceFile(`${workshop}/letter.txt`, "Dear team");
    const outcome = await run(args, ports);
    assert.equal(outcome.exitCode, exitCodes.ok, outcome.stderr);
    const files: [string, unknown][] = [];
    for (const folder of await ports.disk.readNames("/data/exports")) {
      for (const name of ["export.json", "letter.txt"]) {
        const path = `/data/exports/${folder}/${name}`;
        files.push([path, await ports.disk.readText(path)]);
      }
    }
    return files;
  };
  const exported = await filesAfter(
    ["application", "export", "workshop"],
    machineToEdit(),
  );
  assert.equal(exported.length, 2);
  const editor = machineToEdit((ask) => ask("application/export"));
  assert.deepEqual(await filesAfter(editWorkshop, editor), exported);
});

test("an application is sent on the date of the machine, even just after midnight", async () => {
  const ports = machineToEdit(async (ask) => {
    await ask("application/export");
    await ask("application/send");
  });
  const now = () => new Date(2027, 0, 5, 0, 3);
  await run(editWorkshop, { ...ports, now });
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  const { steps } = JSON.parse(String(saved)) as typeof exampleApplication;
  assert.deepEqual(steps.at(-1), { on: "2027-01-05", state: "sent" });
});

test("application edit opens with a skill that the CV does not hold, to remove it", async () => {
  const skills = [{ name: "Tools", keywords: ["Invented", "Git"] }];
  const ports = machineToEdit(
    async (ask) => {
      const change = { do: "leave", group: 0, skill: 0 };
      await ask("application/change", { change, revision: 0 });
    },
    [],
    { ...exampleApplication, changes: { skills } },
  );
  assert.equal((await run(editWorkshop, ports)).exitCode, exitCodes.ok);
  const saved = await ports.disk.readText(`${workshop}/application.json`);
  assert.doesNotMatch(String(saved), /Invented/u);
});

test("application edit opens nothing when something is missing", async () => {
  const said: string[] = [];
  const nobody = () => undefined;
  const wrong: [Ports, RegExp][] = [
    [machineToEdit(nobody, said, {}), /^Some fields of the application/u],
    [
      machineToEdit(nobody, said, { ...exampleApplication, cv: "absent" }),
      /^No CV has this name/u,
    ],
  ];
  const ports = machineToEdit(nobody, said);
  const none = { openBrowser: () => Promise.resolve(null) };
  const without = { ...ports, editor: { ...ports.editor, ...none } };
  wrong.push([without, /^Google Chrome/u]);
  for (const [machine, sentence] of wrong) {
    const { exitCode, stderr } = await run(editWorkshop, machine);
    assert.equal(exitCode, exitCodes.problemFound);
    assert.match(stderr, sentence);
  }
  const absent = await run(["application", "edit", "absent"], ports);
  assert.match(absent.stderr, /^No application has this name/u);
  const { exitCode } = await run(["application", "edit", "My Job"], ports);
  assert.equal(exitCode, exitCodes.usage);
  assert.deepEqual(said, []);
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
