import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedBrowser } from "../../../testing/browser.ts";
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
import type { OpenBrowser } from "../../browser.ts";
import { readTheme } from "../../theme/theme.ts";
import { exampleCv } from "../example.ts";
import { openMeasurer } from "./measurer.ts";

const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
assert.ok(loaded.ok);
const theme = loaded.value;

async function measurerOf(openBrowser: OpenBrowser) {
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  return measurer;
}

test("a CV is checked with the rules of the export", async () => {
  const right = await measurerOf(inventedBrowser());
  assert.equal(await right.check(exampleCv), null);
  const long = await measurerOf(inventedBrowser({ height: 900 }));
  assert.equal((await long.check(exampleCv))?.name, "cv-too-long");
  const basics = { ...exampleCv.basics, label: "\u4f60" };
  assert.deepEqual(await right.check({ ...exampleCv, basics }), {
    ...{ name: "cv-character-unsupported", fields: ["basics.label"] },
  });
});

test("the size that fits is the largest one, up to 100 %", async () => {
  const long = await measurerOf(inventedBrowser({ height: 900 }));
  const fit = await long.fit(exampleCv);
  assert.ok(fit);
  assert.equal(await long.check({ ...exampleCv, scale: fit.scale }), null);
  const above = Math.round(fit.scale * 100 + 1) / 100;
  assert.notEqual(await long.check({ ...exampleCv, scale: above }), null);

  const short = await measurerOf(inventedBrowser({ height: 300 }));
  assert.equal((await short.fit({ ...exampleCv, scale: 0.8 }))?.scale, 1);
  const endless = await measurerOf(inventedBrowser({ height: 5000 }));
  assert.equal(await endless.fit(exampleCv), null);
});

test("the browser stays open, each sheet is closed, and another browser takes over", async () => {
  const log: string[] = [];
  let isLost = false;
  const open = inventedBrowser({ log });
  const measurer = await measurerOf(async () => {
    log.push("browser");
    const browser = await open();
    assert.ok(browser);
    return {
      ...browser,
      open: async (html) => {
        if (isLost) {
          isLost = false;
          throw new Error("lost");
        }
        const sheet = await browser.open(html);
        return {
          ...sheet,
          close: () => {
            log.push("closed");
            return Promise.resolve();
          },
        };
      },
    };
  });
  await measurer.check(exampleCv);
  await measurer.check(exampleCv);
  assert.deepEqual(log.splice(0), [
    ...["browser", "open", "closed", "open", "closed"],
  ]);
  isLost = true;
  assert.equal(await measurer.check(exampleCv), null);
  assert.deepEqual(log.splice(0), ["close", "browser", "open", "closed"]);
  await measurer.close();
  assert.deepEqual(log, ["close"]);
});

test("nothing is measured without a browser", async () => {
  assert.equal(await openMeasurer(theme, () => Promise.resolve(null)), null);
});
