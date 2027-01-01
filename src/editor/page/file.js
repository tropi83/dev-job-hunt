import { call } from "./program.js";

/**
 * What the page does with an answer.
 *
 * @typedef {object} Then
 * @property {boolean} [draws] The sheet is drawn again.
 * @property {boolean} [checks] It is drawn again if something else changed it.
 * @property {string} [focus] The caret goes in this field.
 */

/**
 * Asks the program about one file. What is asked goes one after the other: each change needs the
 * revision that the last one gave.
 *
 * @template {object} V What the program gives each time.
 * @param {object} file
 * @param {V} file.first
 * @param {string} [file.folder] What the names of its calls start with.
 * @param {() => void} file.flush Sends what was typed: it goes first.
 * @param {(then: Then) => void} file.start
 * @param {(view: V, then: Then) => void} file.receive
 * @param {() => void} file.show Shows the last view.
 * @param {(hasStopped: boolean) => void} file.fail
 * @param {(then: Then) => void} [file.end]
 */
export function openFile({ first, folder = "", flush, ...page }) {
  let view = first;
  /** How many calls have no answer yet. */
  let asked = 0;
  let last = Promise.resolve(true);

  return {
    view: () => view,
    isBusy: () => asked > 0,

    /** Ends once all that was written is sent. Gives false when the last call had no answer. */
    settle: () => {
      flush();
      return last;
    },

    /**
     * @param {string} name
     * @param {() => object | null} [body] Called once what was asked before is done. Null when there
     *   is nothing to ask any more.
     * @param {Then} [then]
     * @returns {Promise<boolean>} False when the program did not answer.
     */
    ask: (name, body = () => ({}), then = {}) => {
      flush();
      asked++;
      page.start(then);
      const answer = last.then(async () => {
        /** @type {unknown} */
        let failure = null;
        try {
          const sent = body();
          if (sent !== null) {
            view = /** @type {V} */ (await call(folder + name, sent));
            page.receive(view, then);
          }
        } catch (error) {
          failure = error;
        }
        asked--;
        if (failure === null) page.show();
        // A browser gives this error when nothing answers.
        else page.fail(failure instanceof TypeError);
        page.end?.(then);
        return failure === null;
      });
      last = answer;
      return answer;
    },
  };
}
