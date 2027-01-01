import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  dayOf,
  fingerprint,
  folderName,
  jsonName,
  pdfName,
} from "./history.ts";

const basics = {
  firstName: "Camille",
  lastName: "EXEMPLE",
  label: "Web developer",
};
const date = new Date(2026, 0, 5, 9, 3, 7);

test("the folder of an export is sorted by its date and its time", () => {
  assert.equal(
    folderName(date, "fictional-workshop", "Web developer"),
    "2026-01-05_090307_fictional-workshop_web-developer",
  );
});

test("the files bear the name of the person", () => {
  assert.equal(pdfName(basics), "CV_Camille_EXEMPLE_Web_developer.pdf");
  assert.equal(jsonName(basics), "cv-exemple-camille.json");
});

test("only letters without accents and digits remain in the names", () => {
  const label = "D\u00e9veloppeuse \u0153uvres / C++ (.NET) ..\\";
  assert.equal(
    folderName(date, "web", label),
    "2026-01-05_090307_web_developpeuse-oeuvres-c-net",
  );
  assert.equal(
    pdfName({ ...basics, firstName: "Ana\u00ebl-Zo\u00e9", label }),
    "CV_Anael_Zoe_EXEMPLE_Developpeuse_oeuvres_C_NET.pdf",
  );
});

test("a name without any such letter is left out", () => {
  const none = { firstName: "\u4e16", lastName: "\u754c", label: "\u4e16" };
  assert.equal(folderName(date, "web", none.label), "2026-01-05_090307_web");
  assert.equal(pdfName(none), "CV.pdf");
  assert.equal(jsonName(none), "cv.json");
});

test("a long name is cut, without a separator at its end", () => {
  const label = `${"a".repeat(59)} b`;
  assert.ok(folderName(date, "web", label).endsWith(`_${"a".repeat(59)}`));
  const long = pdfName({ ...basics, label: "word ".repeat(100) });
  assert.ok(long.length <= 104);
  assert.match(long, /[a-z]\.pdf$/u);
});

test("the fingerprint of a theme is the one that sha256sum gives of its list", async () => {
  const files = { "theme.json": "{}", "fonts/a.ttf": "font" };
  const encoded = (it: Record<string, string>) =>
    new Map(
      Object.entries(it).map(([path, text]) => [
        path,
        new TextEncoder().encode(text),
      ]),
    );
  const sha256 = (text: string) =>
    createHash("sha256").update(text).digest("hex");
  const list = `${sha256("font")}  fonts/a.ttf\n${sha256("{}")}  theme.json\n`;
  assert.equal(await fingerprint(encoded(files)), sha256(list));

  for (const other of [
    { ...files, "theme.json": "{ }" },
    { "theme.json": "{}", "fonts/b.ttf": "font" },
  ]) {
    assert.notEqual(await fingerprint(encoded(other)), sha256(list));
  }
});

test("a day is the one of the machine, on both sides of midnight", () => {
  assert.equal(dayOf(new Date(2027, 0, 4, 23, 57)), "2027-01-04");
  assert.equal(dayOf(new Date(2027, 0, 5, 0, 3)), "2027-01-05");
});
