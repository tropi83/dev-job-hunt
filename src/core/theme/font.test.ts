import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedFont } from "../../testing/theme.ts";
import { readFont } from "./font.ts";

for (const format of [4, 12] as const) {
  test(`the name and the characters are read, in a table of format ${String(format)}`, () => {
    const characters = "Za\u00e9\u20ac";
    const font = readFont(inventedFont({ characters, format }));
    assert.equal(font?.postScriptName, "Invented-Regular");
    assert.deepEqual([...font.characters], [0x5a, 0x61, 0xe9, 0x20ac]);
  });
}

test("a character beyond the first 65,536 is read", () => {
  const font = readFont(inventedFont({ characters: "\u{1f600}", format: 12 }));
  assert.deepEqual([...(font?.characters ?? [])], [0x1f600]);
});

test("what is not a font gives nothing", () => {
  const whole = inventedFont({ characters: "abc" });
  const files = [
    new Uint8Array(),
    new TextEncoder().encode("wOF2, a compressed font"),
    whole.slice(0, 60),
    new Uint8Array(200),
  ];
  for (const bytes of files) assert.equal(readFont(bytes), null);
});
