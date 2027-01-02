import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import type { Application } from "../application.ts";
import { changeOne, tableChange, type TableChange } from "./change-one.ts";

const path = "/data/applications/workshop/application.json";
const paths = dataPaths("/data", "linux");
const { offer, steps } = exampleApplication;
const [prepared = assert.fail()] = steps;
const sent = { on: "2027-01-05", state: "sent" } as const;

function opened(changes: Partial<Application> = {}, locked: string[] = []) {
  const first = { ...exampleApplication, ...changes };
  const disk = memoryDisk({ [path]: JSON.stringify(first) }, { locked });
  return {
    ...{ disk, first },
    change: (asked: TableChange, name = "workshop") =>
      changeOne(name, asked, { disk, paths, today: "2027-01-08" }),
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
  };
}

const elsewhere = {
  ...{ name: "application-changed-elsewhere", file: "application.json" },
  refused: null,
};

test("another step goes at the end, with the date of the machine", async () => {
  const { change, saved, first } = opened({ note: "Call" });
  assert.equal(await change({ do: "addStep", state: "interview" }), null);
  const added = { on: "2027-01-08", state: "interview" };
  assert.deepEqual(saved(), { ...first, steps: [prepared, added] });
});

test("the step that an application has already is not written twice", async () => {
  const { change, disk } = opened();
  const before = disk.files.get(path);
  assert.equal(await change({ do: "addStep", state: "prepared" }), null);
  assert.equal(disk.files.get(path), before);
});

test("the date of a step is corrected, and a step is removed, but not the only one", async () => {
  const { change, saved, first } = opened({ steps: [prepared, sent] });
  const on = "2027-01-06";
  const late = { do: "dateStep", at: 1, step: sent, on } as const;
  assert.equal(await change(late), null);
  const moved = { ...sent, on };
  assert.deepEqual(saved(), { ...first, steps: [prepared, moved] });
  assert.equal(await change({ do: "removeStep", at: 0, step: prepared }), null);
  assert.deepEqual(saved().steps, [moved]);
  assert.deepEqual(await change({ do: "removeStep", at: 0, step: moved }), {
    ...{ name: "application-invalid", fields: ["steps"] },
  });
  assert.deepEqual(saved().steps, [moved]);
});

test("the company, the job, the link and the note are written, and nothing else", async () => {
  const { change, saved, first } = opened();
  const write = (field: "company" | "title" | "url", value: string) =>
    change({ do: "write", field, before: offer[field] ?? "", value });
  assert.equal(await write("company", "  Other Workshop "), null);
  assert.equal(await write("title", "Tester"), null);
  assert.equal(await write("url", "https://jobs.example.com/43"), null);
  const note = "Call on Monday\nat 10";
  const noted = { do: "write", field: "note", before: "", value: note };
  assert.equal(await change(tableChange.parse(noted)), null);
  const url = "https://jobs.example.com/43";
  const changed = { company: "Other Workshop", title: "Tester", url };
  assert.deepEqual(saved(), { ...first, offer: changed, note });
});

test("a link and a note that are emptied leave the file", async () => {
  const { change, saved } = opened({ note: "Call" });
  const empty = (field: "url" | "note", before = "") =>
    change({ do: "write", field, before, value: " " });
  assert.equal(await empty("url", offer.url), null);
  assert.equal(await empty("note", "Call"), null);
  const { company, title } = offer;
  assert.deepEqual(saved(), {
    ...exampleApplication,
    offer: { company, title },
  });
});

test("what the format refuses is not written", async () => {
  const { change, disk } = opened();
  const before = disk.files.get(path);
  const refused = async (field: "company" | "title" | "url", value: string) => {
    const asked = { do: "write", field, before: offer[field] ?? "", value };
    return await change(tableChange.parse(asked));
  };
  for (const [field, value] of [
    ["company", " "],
    ["title", ""],
    ["url", "javascript:alert(1)"],
  ] as const) {
    assert.deepEqual(await refused(field, value), {
      ...{ name: "application-invalid", fields: [`offer.${field}`] },
    });
  }
  assert.equal(disk.files.get(path), before);
});

test("what somebody else wrote since stays, and what the page did not see is not replaced", async () => {
  const { change, saved, disk, first } = opened();
  const other = { ...first, changes: { label: "Tester" }, note: "From Claude" };
  disk.files.set(path, JSON.stringify({ ...other, steps: [prepared, sent] }));
  assert.equal(await change({ do: "addStep", state: "interview" }), null);
  const added = { on: "2027-01-08", state: "interview" };
  const now = { ...other, steps: [prepared, sent, added] };
  assert.deepEqual(saved(), now);

  for (const asked of [
    { do: "write", field: "note", before: "", value: "Mine" },
    { do: "removeStep", at: 1, step: prepared },
    { do: "removeStep", at: 3, step: sent },
    { do: "dateStep", at: 2, step: sent, on: "2027-01-01" },
  ]) {
    assert.deepEqual(await change(tableChange.parse(asked)), elsewhere);
  }
  assert.deepEqual(saved(), now);
  const same = { do: "write", field: "note", before: "", value: other.note };
  assert.equal(await change(tableChange.parse(same)), null);
});

test("nothing is written in a file that is gone, that cannot be read, or that is held", async () => {
  const asked = { do: "addStep", state: "sent" } as const;
  const gone = opened();
  gone.disk.files.delete(path);
  assert.deepEqual(await gone.change(asked), { name: "application-not-found" });
  assert.equal(gone.disk.files.size, 0);

  const broken = opened();
  broken.disk.files.set(path, "{");
  assert.deepEqual(await broken.change(asked), {
    name: "application-unreadable",
  });
  assert.equal(broken.disk.files.get(path), "{");

  const held = opened({}, [path]);
  assert.deepEqual(await held.change(asked), { name: "output-locked" });
  assert.deepEqual(held.saved(), held.first);
  for (const name of ["../cvs/web", "", "My job", "con"]) {
    assert.deepEqual(await held.change(asked, name), {
      name: "application-name-invalid",
    });
  }
});

test("a page can only ask for these changes", () => {
  for (const wrong of [
    null,
    { do: "addStep", state: "won" },
    { do: "addStep", state: "sent", on: "2027-01-01" },
    { do: "dateStep", at: 0, step: prepared, on: "2027-02-30" },
    { do: "write", field: "cv", before: "web", value: "other" },
    { do: "write", field: "note", value: "Mine" },
  ]) {
    assert.equal(tableChange.safeParse(wrong).success, false);
  }
});
