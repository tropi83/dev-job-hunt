import assert from "node:assert/strict";
import { test } from "node:test";
import { findRefused } from "./style-sheet.ts";

const refused: [string, string][] = [
  ['.cv::before { content: "Hired" }', "content"],
  [".cv::before { CONTENT : attr(class) }", "content"],
  [".cv::before { content/**/: counter(x) }", "content"],
  ['.cv::before { content: "" "Hired" }', "content"],
  ['.cv::before { content: "";content:"Hired" }', "content"],
  [".cv { background: url(https://example.com/a.png) }", "url("],
  [".cv { background: URL( 'a.png' ) }", "url("],
  [".cv { background: image-set('a.png' 1x) }", "image-set("],
  [".cv { background: -webkit-image-set('a.png' 1x) }", "image-set("],
  ["@import 'https://example.com/a.css';", "@import"],
  ["@font-face { font-family: Other }", "@font-face"],
  [".cv { background: \\75rl(a.png) }", "\\"],
  ["</style><script>", "</style"],
  ["</STYLE >", "</style"],
];

for (const [css, found] of refused) {
  test(`refused: ${css}`, () => {
    assert.equal(findRefused(css), found);
  });
}

test("a string cannot pass for a comment, to hide what follows", () => {
  const hidden = "background: url(a.png);";
  for (const css of [
    `.a { quotes: "/*"; ${hidden} quotes: "*/" }`,
    `.a { quotes: '/*'; ${hidden} quotes: '*/' }`,
    `.a { quotes: "/*\n; ${hidden} /* */ }`,
    `.a { quotes: "\\"/*"; ${hidden} quotes: "*/" }`,
  ]) {
    assert.notEqual(findRefused(css), null, css);
  }
});

const accepted = [
  '.cv::before { content: ""; width: 3pt }',
  ".cv::before { content: '' !important }",
  ".cv::after { content: none }",
  ".cv { align-content: center; justify-content: center }",
  ".cv { font-size: calc(9pt * var(--cv-scale)) }",
  "/* url(a.png), @import and content: 'x' in a comment */ .cv { color: red }",
];

for (const css of accepted) {
  test(`accepted: ${css}`, () => {
    assert.equal(findRefused(css), null);
  });
}
