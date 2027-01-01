import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { readApplication } from "./application.ts";
import { loadApplication } from "./load-application.ts";

const { offer, steps, changes } = exampleApplication;

function fieldsRefusedIn(change: object): readonly string[] {
  const content = JSON.stringify({ ...exampleApplication, ...change });
  const result = readApplication(content);
  assert.ok(!result.ok);
  assert.ok(result.problem.name === "application-invalid");
  return result.problem.fields;
}

test("an application is read as it was written", () => {
  assert.deepEqual(readApplication(JSON.stringify(exampleApplication)), {
    ok: true,
    value: exampleApplication,
  });
});

test("an offer without an address, and a CV without a change, are accepted", () => {
  const { company, title } = offer;
  const simple = {
    ...exampleApplication,
    offer: { company, title },
    changes: {},
  };
  assert.ok(readApplication(JSON.stringify(simple)).ok);
});

test("only the title, the profile and the skills can change", () => {
  for (const field of ["sections", "work", "education", "contacts"]) {
    assert.deepEqual(
      fieldsRefusedIn({ changes: { ...changes, [field]: [] } }),
      [`changes.${field}`],
    );
  }
});

test("each wrong field is named", () => {
  const late = { on: "2027-01-05", state: "won" };
  const wrong: [object, string][] = [
    [{ version: 2 }, "version"],
    [{ cv: "../web" }, "cv"],
    [{ offer: { ...offer, company: " " } }, "offer.company"],
    [{ offer: { ...offer, url: "javascript:alert(1)" } }, "offer.url"],
    [{ steps: [] }, "steps"],
    [{ steps: [{ on: "2027-02-30", state: "sent" }] }, "steps[0].on"],
    [{ steps: [...steps, late] }, "steps[1].state"],
    [{ changes: { skills: [] } }, "changes.skills"],
    [{ changes: { scale: 1.6 } }, "changes.scale"],
    [{ changes: undefined }, "changes"],
  ];
  for (const [change, field] of wrong) {
    assert.deepEqual(fieldsRefusedIn(change), [field]);
  }
});

test("an application is looked for in its folder, under a name that is checked", async () => {
  const folder = "/data/applications";
  const disk = memoryDisk({
    [`${folder}/broken/application.json`]: "{",
    [`${folder}/only-an-offer/offer.md`]: "An offer",
  });
  const store = { disk, paths: dataPaths("/data", "linux") };
  const names = [];
  for (const name of ["../cvs", "absent", "only-an-offer", "broken"]) {
    const result = await loadApplication(name, store);
    names.push(result.ok ? null : result.problem.name);
  }
  assert.deepEqual(names, [
    "application-name-invalid",
    "application-not-found",
    "application-not-found",
    "application-unreadable",
  ]);
});
