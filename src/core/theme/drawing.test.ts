import assert from "node:assert/strict";
import { test } from "node:test";
import { readDrawing } from "./drawing.ts";

const wave = `<?xml version="1.0" encoding="UTF-8"?>
<!-- A drawing, with a <text> in its comment. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox='0 0 595 842'>
  <defs>
    <linearGradient id="sea"><stop offset="0" stop-color="#123"/></linearGradient>
  </defs>
  <path fill="url(#sea)" d="M0 0h595v80z" />
</svg>
`;

test("shapes are kept, and hidden from what reads the page", () => {
  const result = readDrawing(wave);
  assert.ok(result.ok);
  assert.deepEqual(result.value.ids, ["sea"]);
  assert.equal(
    result.value.svg,
    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842">' +
      '<defs><linearGradient id="sea"><stop offset="0" stop-color="#123"></stop></linearGradient></defs>' +
      '<path fill="url(#sea)" d="M0 0h595v80z"></path></svg>',
  );
});

const inside = (content: string) => `<svg viewBox="0 0 9 9">${content}</svg>`;

const refused: [string, string, string][] = [
  ["a text", inside("<text>Hired</text>"), "<text>"],
  ["words between the shapes", inside("<g>Hired</g>"), "Hired"],
  ["an image", inside('<image href="a.png"/>'), "<image>"],
  ["a link", inside('<a href="https://example.com"></a>'), "<a>"],
  ["a script", inside("<script>run()</script>"), "<script>"],
  ["a style", inside("<style>path{}</style>"), "<style>"],
  ["something from elsewhere", inside('<use href="#a"/>'), "<use>"],
  ["HTML", inside("<foreignObject></foreignObject>"), "<foreignObject>"],
  ["the attribute of a style", inside('<path style="x"/>'), "style"],
  ["an event", inside('<path onload="run()"/>'), "onload"],
  [
    "a filling from the Internet",
    inside('<path fill="url(https://example.com/a)"/>'),
    "fill",
  ],
  ["a disguise", inside('<path fill="u\\72l(a)"/>'), "fill"],
  ["an entity", inside('<path fill="&#117;rl(a)"/>'), "fill"],
  ["a tag that closes too much", "<svg></svg></div>", "</div>"],
  ["a tag that is not closed", "<svg><g></svg>", "</svg>"],
  ["a drawing cut in the middle", "<svg><g>", "<g>"],
  ["two drawings", "<svg></svg><svg></svg>", "<svg>"],
  ["something else than a drawing", "<path/>", "<path>"],
  ["a definition of entities", "<!DOCTYPE svg><svg></svg>", "<!DOCTYPE svg>"],
  ["an empty file", "", "(empty)"],
];

for (const [title, svg, found] of refused) {
  test(`${title} is refused`, () => {
    assert.deepEqual(readDrawing(svg), { ok: false, problem: found });
  });
}

test("a very long file is read at once", { timeout: 2000 }, () => {
  const shapes = '<path d="M0 0h9"/>'.repeat(20_000);
  assert.equal(readDrawing(inside(shapes)).ok, true);
  assert.equal(readDrawing(`<svg ${"a ".repeat(200_000)}`).ok, false);
});
