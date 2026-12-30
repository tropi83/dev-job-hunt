import assert from "node:assert/strict";
import { test } from "node:test";
import { isName } from "./name.ts";

test("lowercase letters, digits and single hyphens make a name", () => {
  for (const name of ["cv", "fictional-workshop", "2026-web", "console"]) {
    assert.equal(isName(name), true, name);
  }
});

test("a name that could lead to another file is refused", () => {
  const refused = [
    "",
    "Workshop",
    "caf\u00e9",
    "a b",
    "a--b",
    "-a",
    "a-",
    "a.json",
    "../a",
    "a/b",
    "a\\b",
    "a\n",
    "a".repeat(61),
  ];
  for (const name of refused) assert.equal(isName(name), false, name);
});

test("a name that Windows keeps for itself is refused on every system", () => {
  for (const name of ["con", "nul", "aux", "prn", "com1", "lpt9"]) {
    assert.equal(isName(name), false, name);
  }
});
