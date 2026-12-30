import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDefaultTheme } from "../../testing/default-theme.ts";
import { findUnsupported } from "../cv/characters.ts";
import { exampleCv } from "../cv/example.ts";
import { writePage } from "../cv/page.ts";

const theme = await loadDefaultTheme();

test("the default theme is accepted, with its two fonts", () => {
  assert.deepEqual(
    theme.fonts.map(({ postScriptName, weight }) => [postScriptName, weight]),
    [
      ["Roboto-Regular", 400],
      ["Roboto-Bold", 700],
    ],
  );
});

test("its fonts have the characters of the example, and those of French", () => {
  const { texts } = writePage(exampleCv, theme);
  const french =
    "\u00e0\u00e2\u00e6\u00e7\u00e9\u00e8\u00ea\u00eb\u00ee\u00ef\u00f4\u0153\u00f9\u00fb\u00fc\u00ff";
  const signs = "\u00ab\u00a0\u00bb\u2019\u2013\u2014\u2026\u2022\u20ac";
  const more = [
    { text: french + french.toUpperCase() + signs, field: "french" },
  ];
  assert.deepEqual(findUnsupported([...texts, ...more], theme.fonts), []);
});

test("each license is beside what it covers", () => {
  const textOf = (file: string) =>
    new TextDecoder().decode(theme.files.get(file));
  assert.match(textOf("fonts/LICENSE"), /SIL Open Font License, Version 1\.1/u);
  assert.match(textOf("icons/LICENSE"), /^MIT License\n\nCopyright \(c\)/u);
});
