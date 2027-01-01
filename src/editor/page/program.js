/** @typedef {import("../../core/cv/edit/view.ts").View} View */

const key = "secret";

// It is after the # of the address, which a browser sends to nobody. It leaves the address bar, and
// stays in this tab, so that the page can be loaded again.
const secret = location.hash.slice(1) || (sessionStorage.getItem(key) ?? "");
sessionStorage.setItem(key, secret);
history.replaceState(null, "", location.pathname);

/**
 * Asks something of the program that saves the CV. Fails with a TypeError when it has stopped.
 *
 * @param {string} name
 * @param {object} [body]
 * @returns {Promise<unknown>}
 */
export async function call(name, body = {}) {
  const answer = await fetch(`/${name}`, {
    method: "POST",
    headers: { "x-secret": secret },
    body: JSON.stringify(body),
  });
  if (!answer.ok) throw new Error(String(answer.status));
  /** @type {unknown} */
  const value = await answer.json();
  return value;
}
