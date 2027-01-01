import assert from "node:assert/strict";
import { test } from "node:test";
import { guardWordsPath, readGuardWords } from "./guard-words.ts";

const utf8 = (text: string) => new TextEncoder().encode(text);
const mark = "\ufeff";

test("the list is in the data folder, written as the system writes a path", () => {
  assert.equal(guardWordsPath("/data", "linux"), "/data/guard-words.txt");
  assert.equal(
    guardWordsPath(String.raw`D:\data`, "win32"),
    String.raw`D:\data\guard-words.txt`,
  );
});

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    readGuardWords(utf8("# Companies\r\nSociété Inventée\r\n\r\n  zorglub \n")),
    ["Société Inventée", "zorglub"],
  );
});

test("the mark that some editors put first is not part of the first word", () => {
  assert.deepEqual(readGuardWords(utf8(`${mark}zorglub\n`)), ["zorglub"]);
});

test("a list without a word is still a list", () => {
  assert.deepEqual(readGuardWords(utf8("")), []);
  assert.deepEqual(readGuardWords(utf8("# Companies\n")), []);
});

const unreadable: [string, Buffer][] = [
  ["UTF-16", Buffer.from(`${mark}Société Inventée\n`, "utf16le")],
  ["UTF-16 without an accent", Buffer.from(`${mark}zorglub\n`, "utf16le")],
  ["UTF-16 without its mark", Buffer.from("Société Inventée\n", "utf16le")],
  // Valid UTF-8, where each letter is followed by NUL: no word would ever be found.
  ["UTF-16 without either", Buffer.from("zorglub\n", "utf16le")],
  ["Latin-1", Buffer.from("Société Inventée\n", "latin1")],
];

for (const [name, content] of unreadable) {
  test(`a list in ${name} is not read, rather than read wrong`, () => {
    assert.equal(readGuardWords(content), null);
  });
}
