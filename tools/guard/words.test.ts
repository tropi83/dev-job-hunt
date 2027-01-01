import assert from "node:assert/strict";
import { test } from "node:test";
import { findWordLines } from "./words.ts";

test("a word is found whatever its case and its accents", () => {
  assert.deepEqual(
    findWordLines("nothing\nat SOCIETE inventée\nZorglub.", [
      "Société Inventée",
      "zorglub",
    ]),
    [2, 3],
  );
});

test("a word is not found inside another, and its signs mean nothing", () => {
  assert.deepEqual(
    findWordLines("zorglubien minizorglub axb", ["zorglub", "a.b"]),
    [],
  );
});
