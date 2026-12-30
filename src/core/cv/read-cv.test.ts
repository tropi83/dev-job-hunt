import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { exampleCv } from "./example.ts";
import { cvFormat, cvSchema } from "./format.ts";
import { readCv } from "./read-cv.ts";

/** What the example becomes once one of its parts is replaced. */
function exampleWith(change: object): string {
  return JSON.stringify({ ...exampleCv, ...change });
}

function basicsWith(change: object): string {
  return exampleWith({ basics: { ...exampleCv.basics, ...change } });
}

function invalidFields(content: string): readonly string[] {
  const result = readCv(content);
  assert.ok(!result.ok && result.problem.name === "cv-invalid");
  return result.problem.fields;
}

test("the example is read as it is written", () => {
  assert.deepEqual(readCv(JSON.stringify(exampleCv)), {
    ok: true,
    value: exampleCv,
  });
});

test("the example holds each kind of section", () => {
  assert.deepEqual(exampleCv.sections.map(({ type }) => type).toSorted(), [
    "certificates",
    "education",
    "interests",
    "languages",
    "other",
    "projects",
    "skills",
    "work",
  ]);
});

test("the example shows how to write an address", () => {
  const items = exampleCv.sections.flatMap((it) =>
    "items" in it ? [...it.items] : [],
  );
  assert.equal(items.filter((it) => "url" in it).length, 2);
});

test("the mark that some editors put first in a file is accepted", () => {
  assert.equal(readCv(`\ufeff${JSON.stringify(exampleCv)}`).ok, true);
});

test("a file that is not JSON is unreadable", () => {
  assert.deepEqual(readCv('{ "version": 1, '), {
    ok: false,
    problem: { name: "cv-unreadable" },
  });
});

test("a file of a newer version is refused, whatever it holds", () => {
  assert.deepEqual(readCv('{ "version": 2, "unknown": true }'), {
    ok: false,
    problem: { name: "cv-version-newer" },
  });
});

const invalid: [string, string, string[]][] = [
  ["a list", "[]", ["(root)"]],
  ["a missing version", exampleWith({ version: undefined }), ["version"]],
  ["an unknown field", exampleWith({ colour: "red" }), ["colour"]],
  ["an unknown field inside", basicsWith({ age: 40 }), ["basics.age"]],
  ["an empty text", basicsWith({ label: "" }), ["basics.label"]],
  ["a blank text", basicsWith({ label: " \n" }), ["basics.label"]],
  [
    "a contact of an unknown type",
    basicsWith({ contacts: [{ type: "fax", text: "none" }] }),
    ["basics.contacts[0].type"],
  ],
  [
    "a text with an unknown mark",
    basicsWith({ summary: { title: "Profile", text: [{ html: "<b>" }] } }),
    ["basics.summary.text"],
  ],
  [
    "a text that only holds line breaks",
    basicsWith({ summary: { title: "Profile", text: [{ break: true }] } }),
    ["basics.summary.text"],
  ],
  [
    "a wrong month",
    exampleWith({
      sections: [
        {
          type: "work",
          title: "Experience",
          items: [{ position: "Developer", startDate: "2023-13" }],
        },
      ],
    }),
    ["sections[0].items[0].startDate"],
  ],
  [
    "a date in a section that has none",
    exampleWith({
      sections: [
        {
          type: "interests",
          title: "Interests",
          items: [{ name: "Chess", dates: "2020" }],
        },
      ],
    }),
    ["sections[0].items[0].dates"],
  ],
  [
    "an unknown section",
    exampleWith({ sections: [{ type: "hobbies", title: "Hobbies" }] }),
    ["sections[0].type"],
  ],
  [
    "a section that appears twice",
    exampleWith({
      sections: ["One", "Two"].map((title) => ({
        type: "other",
        title,
        lines: ["A line"],
      })),
    }),
    ["sections[1].type"],
  ],
  [
    "an address that a link may not have",
    basicsWith({
      contacts: [{ type: "url", text: "Site", url: "javascript:alert(1)" }],
    }),
    ["basics.contacts[0].url"],
  ],
  [
    "an address in a section that has none",
    exampleWith({
      sections: [
        {
          type: "interests",
          title: "Interests",
          items: [{ name: "Chess", url: "https://example.com" }],
        },
      ],
    }),
    ["sections[0].items[0].url"],
  ],
  ["a theme that leaves its folder", exampleWith({ theme: "../x" }), ["theme"]],
  ["a scale of zero", exampleWith({ scale: 0 }), ["scale"]],
];

for (const [title, content, fields] of invalid) {
  test(`${title} is refused, by the path of its field`, () => {
    assert.deepEqual(invalidFields(content), fields);
  });
}

test("control characters are removed, and a line break in a string is a space", () => {
  const result = readCv(
    basicsWith({ label: "Web\u0000 dev\u001beloper\nhere" }),
  );
  assert.ok(result.ok);
  assert.equal(result.value.basics.label, "Web developer here");
});

test("a contact and the items of four sections may have an address", () => {
  const url = "https://Example.com";
  const written = "https://example.com/";
  const sections = [
    { type: "work", title: "Work", items: [{ position: "Developer", url }] },
    { type: "projects", title: "Projects", items: [{ name: "Atlas", url }] },
    { type: "education", title: "School", items: [{ studyType: "Web", url }] },
    { type: "certificates", title: "Proofs", items: [{ name: "Web", url }] },
  ];
  const contacts = [{ type: "url", text: "Site", url }];
  const basics = { ...exampleCv.basics, contacts };
  const result = readCv(exampleWith({ basics, sections }));
  assert.ok(result.ok);
  assert.equal(result.value.basics.contacts[0]?.url, written);
  assert.deepEqual(
    result.value.sections.map((it) => "items" in it && it.items[0]),
    sections.map(({ items: [item] }) => ({ ...item, url: written })),
  );
});

test("a CV of today is still read once a later version adds a section", () => {
  // An invented version 2, with one more kind of section.
  const talks = z.strictObject({ type: z.literal("talks"), title: z.string() });
  const { sections } = cvFormat.shape;
  const nextFormat = cvFormat.extend({
    version: z.literal(2),
    sections: z.array(z.union([sections.element, talks])),
  });
  const result = readCv(JSON.stringify(exampleCv), {
    format: nextFormat,
    steps: [(cv) => cv],
  });
  assert.deepEqual(result, { ok: true, value: { ...exampleCv, version: 2 } });
});

test("the JSON schema describes the same format", () => {
  const schema = JSON.parse(cvSchema()) as Record<string, unknown>;
  assert.match(String(schema["$schema"]), /^https:\/\/json-schema\.org\//);
  assert.equal(schema["additionalProperties"], false);
  assert.deepEqual(
    Object.keys(schema["properties"] as object),
    Object.keys(cvFormat.shape),
  );
  // What has a default value may be left out.
  assert.deepEqual(schema["required"], [
    "version",
    "language",
    "basics",
    "sections",
  ]);
});
