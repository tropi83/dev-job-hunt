import { byId } from "./elements.js";
import { call } from "./program.js";

/**
 * @typedef {import("../../core/cv/edit/view.ts").Opening} Opening
 * @typedef {import("../../core/cv/edit/view.ts").Report} Report
 * @typedef {import("../../core/cv/edit/view.ts").View} View
 */

/**
 * The size of the text, whether it fits on the page, and the export.
 *
 * @param {object} page
 * @param {Opening} page.opening
 * @param {() => View} page.viewOf
 * @param {(scale: number) => void} page.resize Shows this size on the sheet, before it is chosen.
 * @param {(scale: number) => void} page.choose
 * @param {() => void} page.fit
 * @param {() => Promise<void>} page.settle Ends once all that was written is sent.
 * @param {() => void} page.check Asks for what the editor says of the file.
 * @param {(field: string) => HTMLElement} page.buttonTo Goes to a field.
 */
export function openMaking({ opening, viewOf, buttonTo, ...orders }) {
  const { words, scales } = opening;
  const size = byId("size", HTMLInputElement);
  const percent = byId("percent", HTMLElement);
  const lengthBox = byId("length", HTMLElement);
  const exportButton = byId("export", HTMLButtonElement);
  const exportedBox = byId("exported", HTMLElement);
  /** The revision that was measured last. */
  let measured = -1;
  let isMeasuring = false;

  size.min = String(scales.smallest * 100);
  size.max = String(scales.largest * 100);

  function showPercent() {
    percent.textContent = `${size.value} %`;
  }

  /** One measure at a time, and another one when the CV changed meanwhile. Saving never waits for it. */
  async function measure() {
    const { revision } = viewOf();
    if (isMeasuring || revision === measured) return;
    isMeasuring = true;
    try {
      const report = await reportOf("measure");
      if (viewOf().revision === revision) show(lengthBox, report);
    } catch {
      // The state of the page already says that the program has stopped.
      show(lengthBox, null);
    }
    measured = revision;
    isMeasuring = false;
    await measure();
  }

  /**
   * @param {HTMLElement} box
   * @param {Report | null} report
   */
  function show(box, report) {
    if (report === null) {
      box.replaceChildren();
      return;
    }
    const message = document.createElement("p");
    message.textContent = report.message;
    box.dataset.state = report.isRight ? "right" : "wrong";
    box.replaceChildren(message, ...report.fields.map(buttonTo));
  }

  async function exportFile() {
    exportButton.disabled = true;
    show(exportedBox, { isRight: true, message: words.exporting, fields: [] });
    try {
      await orders.settle();
      show(exportedBox, await reportOf("export"));
    } catch {
      show(exportedBox, { isRight: false, message: words.failed, fields: [] });
    }
    exportButton.disabled = false;
    orders.check();
  }

  size.addEventListener("input", () => {
    showPercent();
    orders.resize(Number(size.value) / 100);
  });
  size.addEventListener("change", () => {
    orders.choose(Number(size.value) / 100);
  });
  byId("fit", HTMLButtonElement).addEventListener("click", orders.fit);
  exportButton.addEventListener("click", () => void exportFile());

  return {
    /** Once nothing is being saved. */
    draw() {
      size.value = String(Math.round(viewOf().cv.scale * 100));
      showPercent();
      void measure();
    },
  };
}

/** @param {string} name */
async function reportOf(name) {
  const answer = await call(name);
  return /** @type {{ report: Report | null }} */ (answer).report;
}
