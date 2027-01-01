import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import type { TextBox } from "../core/browser.ts";

/** Waits until this holds, and no more than some seconds. */
export async function until(isTrue: () => boolean, what: string) {
  for (let count = 0; !isTrue(); count++) {
    assert.ok(count < 100, what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Compares where the sheet of an editor shows each line with where the PDF has it, in points. */
export async function assertSamePlaces(page: Page, boxes: readonly TextBox[]) {
  const seen = await page.evaluate<[number, number, number][]>(`(() => {
    const { contentDocument: page } = document.querySelector("#frame");
    const texts = page.createTreeWalker(page.querySelector(".cv"), 4);
    const boxes = [];
    while (texts.nextNode()) {
      if (texts.currentNode.data.trim() === "") continue;
      const range = page.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const { left, top, right } of range.getClientRects())
        boxes.push([left, top, right].map((it) => it * 0.75));
    }
    return boxes;
  })()`);
  assert.equal(seen.length, boxes.length);
  boxes.forEach(({ left, top, right }, index) => {
    const [x = 0, y = 0, end = 0] = seen[index] ?? [];
    const gap = Math.max(
      ...[x - left, y - top, end - right].map((it) => Math.abs(it)),
    );
    assert.ok(gap < 0.1, `line ${String(index)} is ${String(gap)} pt away`);
  });
}
