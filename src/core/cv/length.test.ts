import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sheet, TextBox } from "../browser.ts";
import type { Area } from "../theme/manifest.ts";
import { checkLength } from "./length.ts";

const area: Area = { left: 40, right: 500, top: 30, bottom: [[0, 800]] };

const box = (changes: Partial<TextBox> = {}): TextBox => ({
  ...{ left: 50, right: 100, top: 100, bottom: 110 },
  ...{ size: 10, running: true },
  ...changes,
});

/** A page whose texts depend on the scale. */
function sheet(measure: (scale: number) => TextBox[]): Sheet {
  return {
    measure: (scale) => Promise.resolve(measure(scale)),
    print: () => Promise.reject(new Error("nothing is printed here")),
    close: () => Promise.resolve(),
  };
}

/** A running text of 10 pt at the scale 1, which ends at this height. */
const growing = (height: number) =>
  sheet((scale) => [box({ bottom: height * scale, size: 10 * scale })]);

test("a text that fits is accepted", async () => {
  assert.equal(await checkLength(growing(800), 1, area), null);
});

test("a text that fits once reduced gives the largest scale, and its size", async () => {
  assert.deepEqual(await checkLength(growing(900), 1, area), {
    name: "cv-too-long",
    fit: { scale: 0.88, points: 8.8 },
  });
});

test("a text that would have to be smaller than 7.2 pt has to be shortened", async () => {
  // 0.72 fits, 0.71 would be too small.
  assert.deepEqual(await checkLength(growing(1111), 1, area), {
    name: "cv-too-long",
    fit: { scale: 0.72, points: 7.2 },
  });
  assert.deepEqual(await checkLength(growing(1112), 1, area), {
    name: "cv-too-long",
    fit: null,
  });
});

test("a scale that gives less than 7.2 pt is refused, even when all fits", async () => {
  assert.equal(await checkLength(growing(100), 0.72, area), null);
  assert.deepEqual(await checkLength(growing(100), 0.71, area), {
    name: "cv-text-too-small",
    points: 7.1,
  });
});

test("only the running text has a smallest size, unless there is none", async () => {
  const small = box({ running: false, size: 6 });
  assert.equal(
    await checkLength(
      sheet(() => [small, box()]),
      1,
      area,
    ),
    null,
  );
  assert.deepEqual(
    await checkLength(
      sheet(() => [small]),
      1,
      area,
    ),
    { name: "cv-text-too-small", points: 6 },
  );
});

test("a text may leave its area by any side", async () => {
  for (const out of [{ left: 39 }, { right: 501 }, { top: 29 }]) {
    const problem = await checkLength(
      sheet(() => [box(), box(out)]),
      1,
      area,
    );
    assert.equal(problem?.name, "cv-too-long", JSON.stringify(out));
  }
});

test("the bottom edge is followed from point to point", async () => {
  const slope: Area = {
    ...area,
    bottom: [
      [100, 700],
      [200, 600],
      [300, 800],
    ],
  };
  const fits = async (left: number, right: number, bottom: number) =>
    (await checkLength(
      sheet(() => [box({ left, right, bottom })]),
      1,
      slope,
    )) === null;
  assert.deepEqual(
    [await fits(50, 60, 700), await fits(50, 60, 701)],
    [true, false],
  );
  assert.deepEqual(
    [await fits(110, 150, 650), await fits(110, 150, 651)],
    [true, false],
  );
  // The lowest point is between the two ends of this text.
  assert.deepEqual(
    [await fits(150, 250, 600), await fits(150, 250, 601)],
    [true, false],
  );
  assert.deepEqual(
    [await fits(400, 450, 800), await fits(400, 450, 801)],
    [true, false],
  );
});
