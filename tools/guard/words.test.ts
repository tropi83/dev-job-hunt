import assert from "node:assert/strict";
import { test } from "node:test";
import { findWordLines, parseWords } from "./words.ts";

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    parseWords("# Entreprises\r\nSociété Inventée\r\n\r\n  zorglub \n"),
    ["Société Inventée", "zorglub"],
  );
});

test("a word is found whatever its case and its accents", () => {
  assert.deepEqual(
    findWordLines("rien\nchez SOCIETE inventée\nZorglub.", [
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
