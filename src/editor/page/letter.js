import { byId } from "./elements.js";
import { openFile } from "./file.js";

/**
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 * @typedef {import("../../core/jobs/edit/view.ts").LetterView} LetterView
 */

const delay = 300;

/**
 * The letter: a plain text that is sent whole at each pause.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {LetterView} page.first
 * @param {() => void} page.start
 * @param {() => void} page.show
 * @param {(hasStopped: boolean) => void} page.fail
 * @param {() => void} page.save
 */
export function openLetter({ words, first, ...page }) {
  const area = byId("text", HTMLTextAreaElement);
  const count = byId("count", HTMLElement);
  const copyButton = byId("copy", HTMLButtonElement);
  const copied = byId("copied", HTMLElement);
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** How many other texts are on their way: what would be typed now would be lost. */
  let coming = 0;

  const file = openFile({
    ...{ first, folder: "letter/", flush, fail: page.fail },
    start: ({ draws }) => {
      if (draws === true) coming++;
      area.readOnly = coming > 0;
      page.start();
    },
    receive: (view, { draws }) => {
      if (draws === true || !view.accepted) area.value = view.text;
    },
    show: () => {
      draw();
      page.show();
    },
    end: ({ draws }) => {
      if (draws === true) coming--;
      area.readOnly = coming > 0;
    },
  });

  /** Sends what was typed, without waiting any longer. */
  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    const body = () => ({
      change: area.value,
      revision: file.view().revision,
    });
    void file.ask("change", body);
  }

  function draw() {
    const { isRight, message } = file.view().length;
    count.textContent = message;
    count.dataset.state = isRight ? "right" : "wrong";
    copyButton.disabled = area.value.trim() === "";
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(area.value);
      copied.textContent = words.copied;
    } catch {
      area.focus();
      area.select();
      copied.textContent = words.notCopied;
    }
  }

  area.ariaLabel = words.letterTab;
  area.value = first.text;
  draw();
  area.addEventListener("input", () => {
    copied.textContent = "";
    copyButton.disabled = area.value.trim() === "";
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  });
  area.addEventListener("keydown", (event) => {
    const isControl = event.ctrlKey || event.metaKey;
    if (!isControl || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    page.save();
  });
  copyButton.addEventListener("click", () => void copy());

  return { ...file, isWaiting: () => timer !== undefined };
}
