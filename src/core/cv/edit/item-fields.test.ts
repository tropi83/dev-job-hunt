import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { inventedTheme } from "../../../testing/theme.ts";
import { readTheme } from "../../theme/theme.ts";
import { exampleCv } from "../example.ts";
import { cvFormat, type Section } from "../format.ts";
import { writeEditedPage } from "../page.ts";
import { itemFields, panelFields, type ItemKind } from "./item-fields.ts";

interface Shape {
  readonly const?: string;
  readonly properties?: Readonly<Record<string, Shape>>;
  readonly items?: Shape;
  readonly oneOf?: readonly Shape[];
}

const format = z.toJSONSchema(cvFormat, { io: "input" }) as Shape;
const keysOf = (shape?: Shape) => Object.keys(shape?.properties ?? {}).sort();
const fieldsOf = (kind: ItemKind) =>
  [...itemFields[kind].shown, ...itemFields[kind].hidden].sort();

const loaded = readTheme(inventedTheme());
assert.ok(loaded.ok);
const theme = loaded.value;

test("each field of the format is on the sheet or in the panel", () => {
  // The editor keeps these as they are.
  const kept = ["$schema", "from", "theme", "version"];
  // The size of the text has its own place in the panel.
  const own = ["basics", "scale", "sections"];
  assert.deepEqual(keysOf(format), [...kept, ...own, "language"].sort());
  const basics = format.properties?.basics;
  assert.deepEqual(keysOf(basics), [
    ...["contacts", "contactsTitle", "firstName", "label", "lastName"],
    "summary",
  ]);
  assert.deepEqual(panelFields, ["language", "basics.contactsTitle"]);
  const contact = basics?.properties?.contacts?.items;
  assert.deepEqual(keysOf(contact), fieldsOf("contact"));

  const parts = format.properties?.sections?.items?.oneOf ?? [];
  assert.equal(parts.length, 8);
  for (const { properties } of parts) {
    const type = properties?.type?.const as Section["type"];
    if (type === "other") continue;
    assert.deepEqual(keysOf(properties?.items?.items), fieldsOf(type), type);
  }
});

test("the sheet draws each field that it is said to show", () => {
  exampleCv.sections.forEach((section, index) => {
    if (section.type === "other") return;
    const { shown, hidden } = itemFields[section.type];
    const item = Object.fromEntries(
      shown.map((it) => [it, /s$/u.test(it) && it !== "dates" ? [""] : ""]),
    );
    const sections = [...exampleCv.sections];
    sections[index] = { ...section, items: [item] } as unknown as Section;
    const { sheet } = writeEditedPage({ ...exampleCv, sections }, theme);
    const isDrawn = (it: string) =>
      sheet.includes(`data-field="sections[${String(index)}].items[0].${it}`);
    assert.deepEqual(shown.filter(isDrawn), shown);
    assert.deepEqual(hidden.filter(isDrawn), []);
  });
});
