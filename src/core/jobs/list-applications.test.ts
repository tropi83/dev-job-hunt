import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { listApplications } from "./list-applications.ts";

const paths = dataPaths("/data", "linux");
const { cv, offer, steps } = exampleApplication;

const write = (changes: object = {}) =>
  JSON.stringify({ ...exampleApplication, ...changes });

test("without an application, the list is empty", async () => {
  assert.deepEqual(await listApplications({ disk: memoryDisk(), paths }), {
    applications: [],
    problems: [],
  });
});

test("the application that changed last comes first, without its changes of the CV", async () => {
  const sent = [...steps, { on: "2027-01-08", state: "sent" }];
  const disk = memoryDisk({
    "/data/applications/first/application.json": write(),
    "/data/applications/second/application.json": write({ steps: sent }),
  });
  assert.deepEqual(await listApplications({ disk, paths }), {
    applications: [
      { name: "second", cv, offer, steps: sent },
      { name: "first", cv, offer, steps },
    ],
    problems: [],
  });
});

test("what cannot be read is shown with its problem, and hides nothing", async () => {
  const disk = memoryDisk({
    "/data/applications/My offers/application.json": write(),
    "/data/applications/broken/application.json": "{",
    "/data/applications/good/application.json": write(),
    "/data/applications/only-an-offer/offer.md": "An offer",
    "/data/applications/wrong/application.json": write({ steps: [] }),
  });
  const { applications, problems } = await listApplications({ disk, paths });
  assert.deepEqual(
    applications.map(({ name }) => name),
    ["good"],
  );
  assert.deepEqual(problems, [
    { application: "My offers", error: "application-name-invalid" },
    { application: "broken", error: "application-unreadable" },
    { application: "only-an-offer", error: "application-not-found" },
    { application: "wrong", error: "application-invalid", fields: ["steps"] },
  ]);
});

test("a file that a system or a person left among the folders is not an application", async () => {
  const disk = memoryDisk({
    "/data/applications/.DS_Store": "",
    "/data/applications/desktop.ini": "",
    "/data/applications/notes.txt": "",
  });
  const { applications, problems } = await listApplications({ disk, paths });
  assert.deepEqual([...applications, ...problems], []);
});

test("the note is listed with the applications that have one", async () => {
  const note = "Call on Monday\nat 10";
  const disk = memoryDisk({
    "/data/applications/first/application.json": write({ note }),
    "/data/applications/second/application.json": write(),
  });
  const { applications } = await listApplications({ disk, paths });
  assert.deepEqual(applications, [
    { name: "first", cv, offer, steps, note },
    { name: "second", cv, offer, steps },
  ]);
});
