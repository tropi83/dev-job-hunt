import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import type { Cv, Section } from "../../cv/format.ts";
import { adaptAnyway } from "../adapt-cv.ts";
import type { Application, Changes } from "../application.ts";
import {
  applicationChange,
  type ApplicationChange,
} from "./change-application.ts";
import { differingParts } from "./compare.ts";
import { openApplication } from "./session.ts";

const path = "/data/applications/workshop/application.json";
const cvPath = "/data/cvs/web.json";
const paths = dataPaths("/data", "linux");
const { label, summary, skills } = exampleApplication.changes;
const job = "sections[1].items[0]";
const line = `${job}.highlights[1]`;

async function opened(changes: Changes = {}, cv: Cv = exampleCv) {
  const content = JSON.stringify({ ...exampleApplication, changes });
  const disk = memoryDisk({ [path]: content, [cvPath]: JSON.stringify(cv) });
  const session = await openApplication("workshop", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Application;
  const { change, state } = session.value;
  const ask = (asked: ApplicationChange) => change(asked, state().revision);
  const write = (field: string, value: string) =>
    ask({ do: "set", field, value });
  /** What the sheet shows of a part. */
  const shown = <T extends Section["type"]>(type: T) => {
    const { sections } = adaptAnyway(session.value.cv(), state().value.changes);
    return sections.find((it) => it.type === type) as
      Extract<Section, { type: T }> | undefined;
  };
  return { ...session.value, disk, content, saved, ask, write, shown };
}

test("an application, or a CV, that cannot be read is not opened", async () => {
  const problemOf = async (
    files: Record<string, string>,
    name = "workshop",
  ) => {
    const disk = memoryDisk(files);
    const session = await openApplication(name, { disk, paths });
    return session.ok ? null : session.problem.name;
  };
  const application = { [path]: JSON.stringify(exampleApplication) };
  assert.equal(await problemOf({}), "application-not-found");
  assert.equal(await problemOf({}, "My job"), "application-name-invalid");
  assert.equal(await problemOf({ [path]: "{" }), "application-unreadable");
  assert.equal(await problemOf(application), "cv-not-found");
  assert.equal(
    await problemOf({ ...application, [cvPath]: "{" }),
    "cv-unreadable",
  );
});

test("the file is left alone until something changes, even one that could be shorter", async () => {
  const same = { label: exampleCv.basics.label, scale: exampleCv.scale };
  const { disk, content, save, state, write, saved } = await opened(same);
  await save();
  assert.equal(disk.files.get(path), content);
  assert.deepEqual([state().problem, state().canUndo], [null, false]);
  await write("basics.firstName", "Dominique");
  assert.deepEqual(saved().changes, { firstName: "Dominique" });
});

test("a text of the sheet is written in the application, with its part, and never in the CV", async () => {
  const { disk, write, saved } = await opened();
  const before = disk.files.get(cvPath);
  await write("basics.summary.text", " At  ease ");
  const { title } = exampleCv.basics.summary ?? assert.fail();
  assert.deepEqual(saved().changes, { summary: { title, text: "At ease" } });
  await write(line, "Wrote every test");
  const { sections = [], ...others } = saved().changes;
  assert.deepEqual(Object.keys(others), ["summary"]);
  assert.deepEqual(
    sections.map(({ type }) => type),
    ["work"],
  );
  assert.equal(disk.files.get(cvPath), before);
  assert.deepEqual(saved(), {
    ...exampleApplication,
    changes: saved().changes,
  });
});

test("lines, experiences and parts are added, moved and removed", async () => {
  const { ask, write, saved, shown } = await opened();
  await ask({ do: "add", list: `${job}.highlights`, at: 0 });
  assert.equal(saved().changes.sections, undefined);
  assert.equal(shown("work")?.items[0]?.highlights?.[0], "");
  await write(`${job}.highlights[0]`, "Invented line");
  await ask({ do: "move", list: "sections[1].items", from: 0, to: 1 });
  const moved = shown("work")?.items.at(1);
  assert.equal(moved?.highlights?.[0], "Invented line");
  assert.equal(moved.highlights.length, 3);
  await ask({ do: "remove", field: "sections[2]" });
  assert.equal(shown("projects"), undefined);
  assert.equal(saved().changes.order?.includes("projects"), false);
  await ask({ do: "remove", field: "basics.summary" });
  assert.equal(saved().changes.summary, null);
});

test("a part that was not changed follows the CV, and one that becomes the same again too", async () => {
  const { disk, readCv, write, shown, saved } = await opened();
  await write(line, "Wrote every test");
  const title = { "sections[1].title": "Jobs", "sections[2].title": "Works" };
  const sections = exampleCv.sections.map((it, index) => {
    const now = Object.entries(title)[index - 1]?.[1];
    return now === undefined ? it : { ...it, title: now };
  });
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, sections }));
  await readCv();
  assert.equal(shown("work")?.title, "Experience");
  assert.equal(shown("projects")?.title, "Works");
  await write("sections[1].title", "Jobs");
  const own = exampleCv.sections[1];
  assert.ok(own?.type === "work");
  await write(line, own.items[0]?.highlights?.[1] as string);
  assert.deepEqual(saved().changes, {});
});

test("what belongs to the CV alone is refused, and no call can name anything else", async () => {
  const { write, disk } = await opened();
  const before = [...disk.files];
  for (const field of ["language", "theme", "version", "from", "$schema"]) {
    assert.equal(await write(field, "fr"), false, field);
  }
  assert.equal(await write("sections[1].type", "other"), false);
  assert.deepEqual([...disk.files], before);
  const wrong = [
    { do: "write", field: "basics.label", value: "x" },
    { do: "set", field: "basics.label", value: "x", path: "/etc" },
    { do: "restore" },
    { do: "putBack", field: 1 },
    { do: "tick", skill: ["Git"] },
    { do: "send", on: "2027-01-04" },
  ];
  for (const asked of wrong) {
    assert.ok(
      !applicationChange.safeParse(asked).success,
      JSON.stringify(asked),
    );
  }
});

test("a text that is emptied is a problem, and the file keeps the last one", async () => {
  const { write, state, saved } = await opened();
  await write("basics.label", "Tester");
  await write("basics.label", "");
  assert.deepEqual(state().problem, {
    name: "application-invalid",
    fields: ["basics.label"],
  });
  assert.equal(saved().changes.label, "Tester");
  await write("basics.label", "Developer");
  await write(`${job}.position`, "");
  const { problem } = state();
  assert.ok(problem?.name === "application-invalid");
  assert.deepEqual(problem.fields, [`${job}.position`]);
});

test("a profile is added to an application whose CV has none, and only then", async () => {
  const { summary: own, ...basics } = exampleCv.basics;
  assert.ok(own);
  const it = await opened({}, { ...exampleCv, basics });
  const add = { do: "add", list: "basics.summary" } as const;
  assert.equal(await it.ask(add), true);
  assert.equal(it.state().problem?.name, "application-invalid");
  await it.write("basics.summary.title", "Profile");
  await it.write("basics.summary.text", "At ease");
  assert.deepEqual(it.saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
  assert.equal(await (await opened()).ask(add), false);
});

test("each part that differs can be taken from the CV again", async () => {
  const { ask, state, write, saved } = await opened({
    ...{ label, summary, skills, scale: 0.9, contacts: [] },
    firstName: "Dominique",
  });
  await write(line, "Wrote every test");
  await ask({ do: "move", list: "sections", from: 0, to: 3 });
  const now = () =>
    differingParts(
      exampleCv,
      adaptAnyway(exampleCv, state().value.changes),
    ).map(({ what }) => what);
  assert.deepEqual(now().toSorted(), [
    ...["contacts", "firstName", "label", "order", "scale"],
    ...["skills", "summary", "work"],
  ]);
  for (const what of now()) assert.ok(await ask({ do: "restore", what }), what);
  assert.deepEqual([now(), saved().changes], [[], {}]);
  for (const what of ["work", "steps", "language"]) {
    assert.equal(await ask({ do: "restore", what }), false);
  }
});

test("one text is taken from the CV again, and the others stay", async () => {
  const { ask, write, saved, shown } = await opened();
  await write(line, "Wrote every test");
  await write(`${job}.position`, "Developer");
  await ask({ do: "restoreText", field: line });
  assert.equal(
    shown("work")?.items[0]?.highlights?.[1],
    "Wrote the end-to-end tests of the customer area",
  );
  assert.equal(shown("work")?.items[0]?.position, "Developer");
  await ask({ do: "restoreText", field: `${job}.position` });
  assert.deepEqual(saved().changes, {});
  for (const field of [line, "basics", "nothing"]) {
    assert.equal(await ask({ do: "restoreText", field }), false);
  }
});

test("what was left out goes back where it was", async () => {
  const { ask, saved } = await opened();
  const fields = [
    ...[line, `${job}.location`, `${job}.highlights[0]`],
    ...["sections[3]", "sections[2]", "basics.summary", "basics.contacts[1]"],
  ];
  for (const field of fields) {
    assert.ok(await ask({ do: "remove", field }), field);
  }
  // Two parts are gone: on the sheet, this line has another field than in the CV.
  assert.ok(await ask({ do: "remove", field: "sections[5].lines[0]" }));
  for (const field of ["sections[7].lines[0]", ...fields]) {
    assert.notDeepEqual(saved().changes, {});
    assert.ok(await ask({ do: "putBack", field }), field);
  }
  assert.deepEqual(saved().changes, {});
  assert.equal(await ask({ do: "putBack", field: line }), false);
});

test("what is written among the skills is a skill that the person adds", async () => {
  const gone = [{ name: "Tools", keywords: ["Gone", "Git"] }];
  const { ask, write, saved, state } = await opened({ skills: gone });
  const keyword = "sections[0].items[0].keywords[1]";
  await write(keyword, "Invented Tool");
  assert.deepEqual(saved().changes.added, ["Invented Tool"]);
  await write(keyword, "Invented Tool 2");
  assert.deepEqual(saved().changes.added, ["Invented Tool 2"]);
  // One that was refused before is not confirmed by a change elsewhere.
  await write("sections[0].title", "My tools");
  assert.deepEqual(saved().changes.added, ["Invented Tool 2"]);
  assert.equal(saved().changes.skills, undefined);
  await write(keyword, "sql");
  assert.equal("added" in saved().changes, false);
  await ask({ do: "restore", what: "skills" });
  assert.deepEqual(state().value.changes, {});
});

test("Undo brings back the exact application before", async () => {
  const { ask, undo, saved, write } = await opened({ skills });
  const before = saved();
  await ask({ do: "tick", skill: "sql" });
  await write(line, "Wrote every test");
  await ask({ do: "restore", what: "skills" });
  await undo();
  assert.equal(saved().changes.skills?.length, 2);
  await undo();
  await undo();
  assert.deepEqual(saved(), before);
});

test("an application is sent once, after it was prepared", async () => {
  const { ask, undo, saved } = await opened();
  const send = { do: "send", on: "2027-01-05" } as const;
  assert.equal(await ask(send), true);
  assert.deepEqual(saved().steps, [
    ...exampleApplication.steps,
    { on: "2027-01-05", state: "sent" },
  ]);
  assert.equal(await ask(send), false);
  await undo();
  assert.deepEqual(saved().steps, exampleApplication.steps);
});

test("the CV is the last right one of its file", async () => {
  const { disk, cv, cvProblem, readCv } = await opened();
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, null]);
  disk.files.set(cvPath, "{");
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, { name: "cv-unreadable" }]);
});

test("a file that is broken, or that starts from another CV, cannot be taken", async () => {
  const { disk, write, takeFile, state, keepMine, saved } = await opened();
  const other = JSON.stringify({ ...exampleApplication, cv: "other" });
  for (const [content, refused] of [
    ["{", { name: "application-unreadable" }],
    [other, { name: "application-invalid", fields: ["cv"] }],
  ] as const) {
    disk.files.set(path, content);
    await write("basics.label", "Tester");
    await takeFile();
    assert.deepEqual(state().problem, {
      ...{ name: "application-changed-elsewhere", file: "application.json" },
      refused,
    });
  }
  await keepMine();
  assert.deepEqual([saved().cv, saved().changes.label], ["web", "Tester"]);
});

test("a skill that is refused is kept by the person, and then it is theirs", async () => {
  const gone = [{ name: "Tools", keywords: ["Gone", "Lost", "Git"] }];
  const { ask, saved } = await opened({ skills: gone });
  assert.equal(await ask({ do: "keep", skill: "git" }), false);
  assert.equal(await ask({ do: "keep", skill: "gone" }), true);
  assert.deepEqual(saved().changes, { skills: gone, added: ["Gone"] });
  assert.equal(await ask({ do: "keep", skill: "gone" }), false);
  await ask({ do: "leave", group: 0, skill: 0 });
  assert.deepEqual(saved().changes, {
    skills: [{ name: "Tools", keywords: ["Lost", "Git"] }],
  });
  await ask({ do: "addSkill", group: "Tools", skill: "Invented Tool" });
  assert.deepEqual(saved().changes.added, ["Invented Tool"]);
});

test("the editor keeps the note that it does not show", async () => {
  const { disk, takeFile, write, saved } = await opened();
  const note = "Call on Monday\nat 10";
  disk.files.set(path, JSON.stringify({ ...saved(), note }));
  await takeFile();
  await write("basics.label", "Tester");
  assert.deepEqual([saved().note, saved().changes.label], [note, "Tester"]);
});
