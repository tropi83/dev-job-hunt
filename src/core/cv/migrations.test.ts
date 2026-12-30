import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentVersion,
  migrate,
  migrations,
  type Migration,
} from "./migrations.ts";

// Invented versions: "job" becomes "label" in version 2, and "tags" appears in version 3.
const steps: readonly Migration[] = [
  ({ job, ...cv }) => ({ ...cv, label: job }),
  (cv) => ({ ...cv, tags: [] }),
];

test("an old CV goes through each step, and its version follows", () => {
  const old = { version: 1, job: "Web developer" };
  assert.deepEqual(migrate(old, steps), {
    version: 3,
    label: "Web developer",
    tags: [],
  });
  assert.deepEqual(old, { version: 1, job: "Web developer" });
});

test("a CV starts at the step of its own version", () => {
  const cv = { version: 2, label: "Web developer", job: "kept" };
  assert.deepEqual(migrate(cv, steps), { ...cv, version: 3, tags: [] });
});

test("a CV of the current version is left as it is", () => {
  const cv = { version: 3, label: "Web developer" };
  assert.deepEqual(migrate(cv, steps), cv);
});

test("a CV of a newer version is refused", () => {
  assert.equal(migrate({ version: 4 }, steps), null);
});

test("a version that is not one is left to the format, which refuses it", () => {
  for (const version of [undefined, 0, 1.5, "1"]) {
    assert.deepEqual(migrate({ version }, steps), { version });
  }
});

test("there is one step for each past version", () => {
  assert.equal(migrations.length, currentVersion - 1);
});
