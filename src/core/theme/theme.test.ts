import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../testing/memory-disk.ts";
import {
  inventedFont,
  inventedManifest,
  inventedTheme,
} from "../../testing/theme.ts";
import { loadTheme, readTheme } from "./theme.ts";

test("a theme is read whole", () => {
  const files = inventedTheme();
  const result = readTheme(files);
  assert.ok(result.ok);
  const { style, fonts, drawings, icons, area } = result.value;
  assert.equal(result.value.files, files);
  assert.equal(style, ".cv { color: navy }");
  assert.deepEqual(
    fonts.map(({ family, weight, postScriptName, characters }) => [
      family,
      weight,
      postScriptName,
      characters.size,
    ]),
    [["Invented", 400, "Invented-Regular", 3]],
  );
  assert.deepEqual(
    drawings.map(({ place, of }) => [place, of]),
    [
      ["page", null],
      ["title", ["work"]],
    ],
  );
  assert.match(icons.email, /^<svg aria-hidden="true"/);
  assert.deepEqual(area, inventedManifest.area);
});

function manifestWith(change: object) {
  return {
    "theme.json": JSON.stringify({ ...inventedManifest, ...change }),
  };
}

const withId = '<svg><path id="wave" d="M0 0"/></svg>';
const area = inventedManifest.area;

const refused: [
  string,
  Parameters<typeof inventedTheme>[0],
  string,
  string | null,
][] = [
  ["a missing manifest", { "theme.json": null }, "theme.json", null],
  ["a manifest that is not JSON", { "theme.json": "{" }, "theme.json", null],
  ["a newer version", manifestWith({ version: 2 }), "theme.json", "version"],
  ["an unknown field", manifestWith({ script: "" }), "theme.json", "script"],
  [
    "a family that leaves its string",
    manifestWith({
      fonts: [{ ...inventedManifest.fonts[0], family: 'a"; } b {' }],
    }),
    "theme.json",
    "fonts[0].family",
  ],
  [
    "an area without width",
    manifestWith({ area: { ...area, right: area.left } }),
    "theme.json",
    "area",
  ],
  [
    "a bottom edge that goes back",
    manifestWith({
      area: {
        ...area,
        bottom: [
          [100, 800],
          [0, 800],
        ],
      },
    }),
    "theme.json",
    "area.bottom",
  ],
  ["a missing style", { "style.css": null }, "style.css", null],
  ["a refused style", { "style.css": "@import 'a';" }, "style.css", "@import"],
  ["a missing font", { "fonts/regular.ttf": null }, "fonts/regular.ttf", null],
  ["a wrong font", { "fonts/regular.ttf": "no" }, "fonts/regular.ttf", null],
  [
    "a refused drawing",
    { "drawings/page.svg": "<svg><text>a</text></svg>" },
    "drawings/page.svg",
    "<text>",
  ],
  ["a missing icon", { "icons/github.svg": null }, "icons/github.svg", null],
  [
    "a name that two drawings share",
    { "drawings/page.svg": withId, "icons/url.svg": withId },
    "icons/url.svg",
    "id",
  ],
];

for (const [title, changes, file, found] of refused) {
  test(`${title} is refused, by its file`, () => {
    assert.deepEqual(readTheme(inventedTheme(changes)), {
      ok: false,
      problem: { name: "theme-invalid", file, refused: found },
    });
  });
}

test("a drawing may serve two places", () => {
  const drawings = [
    { place: "title", of: ["work"], file: "drawings/title.svg" },
    { place: "title", of: ["skills"], file: "drawings/title.svg" },
  ];
  const changes = manifestWith({ drawings });
  const files = inventedTheme({ ...changes, "drawings/title.svg": withId });
  assert.equal(readTheme(files).ok, true);
});

test("a theme is loaded from its folder", async () => {
  const disk = memoryDisk(
    Object.fromEntries(
      [...inventedTheme()].map(([path, bytes]) => [`/themes/a/${path}`, bytes]),
    ),
  );
  assert.equal((await loadTheme("/themes/a", disk)).ok, true);
  assert.deepEqual(await loadTheme("/themes/b", disk), {
    ok: false,
    problem: { name: "theme-not-found" },
  });
});

test("a theme may have several weights of one family", () => {
  const fonts = [
    { family: "Invented", weight: 400, file: "fonts/regular.ttf" },
    { family: "Invented", weight: 700, file: "fonts/bold.ttf" },
  ];
  const bold = inventedFont({ name: "Invented-Bold" });
  const files = inventedTheme({
    ...manifestWith({ fonts }),
    "fonts/bold.ttf": bold,
  });
  const result = readTheme(files);
  assert.ok(result.ok);
  assert.equal(result.value.fonts[1]?.bytes, files.get("fonts/bold.ttf"));
});
