---
title: Stop with the last window
order: 11
issue: 152
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.005Z
---

# Stop with the last window

With a shortcut, nobody looks at the terminal: the program has to stop by itself. Each page now keeps one call open for as long as it lives.
A few seconds after the last one is cut, `dashboard` stops. Loading a page again or going to another one takes less time than that. While
something is not saved, it does not stop: it says why, and the address still works.

Chrome opens six connections to an address at most, and each window now keeps one. No button opens a second window, so this is no limit for
a person, but it is one to know.

**Files**

- Modify: `src/core/cv/edit/page-server.ts`, `src/adapters/page-server.ts`, `src/editor/page/program.js`, `src/cli/dashboard.ts`,
  `src/messages/en.ts`, `docs/CLI.md`
- Test: `src/adapters/page-server.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`, `src/editor/pages-of-the-table.test.ts`

**Interfaces**

- Consumes: `runDashboard(ports)`, from "Open the dashboard".
- Produces: the call `window`, which only ends with the program; `untilLeft()` in `PageServer` and `patience` in `ServePage`;
  `notStopped(address, problems)` in `src/messages/en.ts`.

- [ ] **Write the failing test**

In `src/adapters/page-server.test.ts`, replace:

```ts
import { after, test } from "node:test";
```

with:

```ts
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
```

In `src/adapters/page-server.test.ts`, add at the end:

```ts
/** A server that waits 300 ms for another window, and what tells whether the last one left. */
async function serveWindows() {
  const windows = await servePage({ folder, calls: {}, patience: 300 });
  const { origin, hash: own } = new URL(windows.address);
  const given = { "x-secret": own.slice(1) };
  const open = async (headers: Record<string, string> = given) => {
    const closing = new AbortController();
    const { status } = await fetch(`${origin}/window`, {
      ...{ method: "POST", headers, body: "{}", signal: closing.signal },
    });
    const close = () => {
      closing.abort();
    };
    return { status, close };
  };
  const watch = () => {
    const seen = { isLeft: false };
    void windows.untilLeft().then(() => (seen.isLeft = true));
    return seen;
  };
  return { open, watch, close: windows.close };
}

test("the last window that is closed is known, and a page that is loaded again is not one", async () => {
  const { open, watch, close } = await serveWindows();
  try {
    const seen = watch();
    const [one, other] = [await open(), await open()];
    one.close();
    await wait(600);
    assert.equal(seen.isLeft, false, "another window is there");
    other.close();
    await wait(100);
    const again = await open();
    await wait(600);
    assert.equal(seen.isLeft, false, "the page was loaded again");
    again.close();
    await wait(600);
    assert.equal(seen.isLeft, true);

    const next = watch();
    await wait(600);
    assert.equal(next.isLeft, false, "no window came back");
    (await open()).close();
    await wait(600);
    assert.equal(next.isLeft, true);
  } finally {
    await close();
  }
});

test("nothing is left before a window came, nor by a program without the secret", async () => {
  const { open, watch, close } = await serveWindows();
  try {
    const seen = watch();
    const stranger = await open({ "x-secret": "wrong" });
    assert.equal(stranger.status, 403);
    stranger.close();
    await wait(600);
    assert.equal(seen.isLeft, false);
  } finally {
    await close();
  }
});
```

In `src/cli/run.test.ts`, replace:

```ts
        address: `http://127.0.0.1:1/${first}#secret`,
```

with:

```ts
        address: `http://127.0.0.1:1/${first}#secret`,
        untilLeft: never,
```

In `src/cli/run.test.ts`, replace:

```ts
/** An editor without a browser: `use` does what the person would, then it is stopped. */
```

with:

```ts
const never = () => new Promise<void>(() => undefined);

/** An editor without a browser: `use` does what the person would, then it is stopped. */
```

In `src/cli/run.test.ts`, replace:

```ts
test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

with:

```ts
/** An editor that nobody stops, and whose windows are closed each time that this function ends. */
function editorLeft(
  said: string[],
  untilLeft: (ask: Ask) => Promise<void>,
): Ports["editor"] {
  const base = editorWith(undefined, said);
  return {
    ...{ ...base, untilStopped: never },
    servePage: async (page) => ({
      ...(await base.servePage(page)),
      untilLeft: () =>
        untilLeft((name, body, key) => {
          const calls = key === undefined ? page.calls : page.callsOf?.(key);
          return calls?.[name]?.(body) ?? assert.fail(name);
        }),
    }),
  };
}

test("dashboard stops by itself once its last window is closed", async () => {
  const said: string[] = [];
  const editor = editorLeft(said, () => Promise.resolve());
  const ports = { ...machineWithApplication(application()), editor };
  assert.deepEqual(await run(["dashboard"], ports), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  assert.match(said[0] ?? "", /stops by itself/u);
  assert.equal(said.at(-1), "closed");
});

test("dashboard goes on while something is not saved, and says why", async () => {
  const said: string[] = [];
  let key = "";
  let times = 0;
  const editor = editorLeft(said, async (ask) => {
    times++;
    if (times === 1) {
      const body = { kind: "application", name: "workshop" };
      ({ key } = (await ask("table/page", body)) as { key: string });
      await ask("application/change", writeLabel(""), key);
    }
    if (times === 3) await ask("application/undo", {}, key);
  });
  const ports = { ...machineWithApplication(application()), editor };
  const { exitCode, stderr } = await run(["dashboard"], ports);
  assert.deepEqual([exitCode, stderr, times], [exitCodes.ok, "", 3]);
  const [, , first = "", second, last] = said;
  const page = "http://127.0.0.1:1/dashboard.html#secret";
  assert.match(first, /^The window is closed.*\nSome fields/u);
  assert.ok(first.includes(page));
  assert.deepEqual([second, last], [first, "closed"]);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

In `src/cli/main.test.ts`, replace:

```ts
    stop: async (option = "") => {
```

with:

```ts
    /** Opens a window and closes it, then waits for the end of the command. */
    leave: async () => {
      const ended = new Promise((resolve) => child.on("exit", resolve));
      const closing = new AbortController();
      await fetch(`${origin}/window`, {
        ...{ method: "POST", body: "{}", signal: closing.signal },
        headers: { "x-secret": hash.slice(1) },
      });
      closing.abort();
      assert.equal(await ended, 0, output);
      assert.match(output, /Everything is saved\.\n$/u);
    },
    stop: async (option = "") => {
```

In `src/cli/main.test.ts`, replace:

```ts
async function readTrash(
```

with:

```ts
test("dashboard stops by itself a few seconds after its window is closed", async (t) => {
  const { leave } = await openEditor(t, ["dashboard"]);
  const start = Date.now();
  await leave();
  const seconds = (Date.now() - start) / 1000;
  assert.ok(seconds >= 4.9, `${String(seconds)} s`);
});

async function readTrash(
```

In `src/editor/pages-of-the-table.test.ts`, replace:

```ts
async function show(t: TestContext, files: Record<string, string> = {}) {
```

with:

```ts
async function show(
  t: TestContext,
  files: Record<string, string> = {},
  patience = 60_000,
) {
```

In `src/editor/pages-of-the-table.test.ts`, replace:

```ts
  const server = await servePage({ folder, calls, callsOf, first });
```

with:

```ts
  const page = { folder, calls, callsOf, first, patience };
  const server = await servePage(page);
```

In `src/editor/pages-of-the-table.test.ts`, replace:

```ts
    ...{ disk, openWindow, window: await openWindow() },
```

with:

```ts
    ...{ disk, server, openWindow, window: await openWindow() },
```

In `src/editor/pages-of-the-table.test.ts`, add at the end:

```ts
test("a window is there until it is closed, whatever its page", async (t) => {
  const { server, window } = await show(t, {}, 1000);
  let isLeft = false;
  const left = server.untilLeft().then(() => (isLeft = true));
  const { page, press, editorOf, goBack } = window;
  await page.reload();
  await press("Tester");
  await editorOf("Clock & Co");
  await page.waitForTimeout(1500);
  await page.reload();
  await editorOf("Clock & Co");
  await goBack();
  await page.waitForTimeout(1500);
  assert.equal(isLeft, false);
  await page.close();
  await left;
});
```

- [ ] **Run it to verify it fails**

```
node --test src/adapters/page-server.test.ts src/cli/run.test.ts src/cli/main.test.ts src/editor/pages-of-the-table.test.ts
```

Expected: `untilLeft` does not exist, and `dashboard` only stops with Ctrl+C.

- [ ] **Write the implementation**

In `src/core/cv/edit/page-server.ts`, replace:

```ts
  readonly address: string;
```

with:

```ts
  readonly address: string;
  /** Ends when a window was there, and none has been for a few seconds. It may be called again. */
  readonly untilLeft: () => Promise<void>;
```

In `src/core/cv/edit/page-server.ts`, replace:

```ts
  readonly first?: string;
```

with:

```ts
  readonly first?: string;
  /** How long a page may take to be loaded again, in milliseconds. */
  readonly patience?: number;
```

In `src/adapters/page-server.ts`, replace:

```ts
import { createServer, type IncomingMessage } from "node:http";
```

with:

```ts
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
```

In `src/adapters/page-server.ts`, replace:

```ts
  first = "",
}) => {
```

with:

```ts
  first = "",
  patience = 5000,
}) => {
```

In `src/adapters/page-server.ts`, replace:

```ts
  const server = createServer((request, response) => {
    void answer(request).then(({ status, type, content }) => {
```

with:

```ts
  const windows = watchWindows(patience);
  const server = createServer((request, response) => {
    void answer(request).then((given) => {
      if (given === "window") {
        windows.hold(response);
        return;
      }
      const { status, type, content } = given;
```

In `src/adapters/page-server.ts`, replace:

```ts
  async function answer(request: IncomingMessage): Promise<Answer> {
```

with:

```ts
  async function answer(request: IncomingMessage): Promise<Answer | "window"> {
```

In `src/adapters/page-server.ts`, replace:

```ts
    const key = request.headers["x-page"];
```

with:

```ts
    if (request.method === "POST" && request.url === "/window") return "window";
    const key = request.headers["x-page"];
```

In `src/adapters/page-server.ts`, replace:

```ts
    address: `http://${host}/${first}#${secret}`,
```

with:

```ts
    address: `http://${host}/${first}#${secret}`,
    untilLeft: windows.untilLeft,
```

In `src/adapters/page-server.ts`, replace:

```ts
async function answerCall(
```

with:

```ts
/**
 * Knows when the last window is closed. Each page makes a call that never ends: the browser cuts it
 * when the page goes, whatever the reason.
 */
function watchWindows(patience: number) {
  const open = new Set<ServerResponse>();
  const waiting: (() => void)[] = [];
  let timer: NodeJS.Timeout | undefined;

  function leave() {
    for (const end of waiting.splice(0)) end();
  }

  return {
    hold: (response: ServerResponse) => {
      clearTimeout(timer);
      open.add(response);
      response.on("close", () => {
        open.delete(response);
        if (open.size > 0) return;
        clearTimeout(timer);
        // The program does not stay for it: the server already keeps it running.
        timer = setTimeout(leave, patience).unref();
      });
      response.writeHead(200, headers);
      response.flushHeaders();
    },
    untilLeft: () =>
      new Promise<void>((resolve) => {
        waiting.push(resolve);
      }),
  };
}

async function answerCall(
```

In `src/editor/page/program.js`, replace:

```js
export async function call(name, body = {}) {
  const answer = await fetch(`/${name}`, {
    method: "POST",
    headers: { "x-secret": secret, ...(isFromTable ? { "x-page": own } : {}) },
    body: JSON.stringify(body),
  });
  if (!answer.ok) throw new Error(String(answer.status));
  /** @type {unknown} */
  const value = await answer.json();
  return value;
}
```

with:

```js
export async function call(name, body = {}) {
  const answer = await send(name, body);
  if (!answer.ok) throw new Error(String(answer.status));
  /** @type {unknown} */
  const value = await answer.json();
  return value;
}

/**
 * @param {string} name
 * @param {object} body
 */
function send(name, body) {
  return fetch(`/${name}`, {
    method: "POST",
    headers: { "x-secret": secret, ...(isFromTable ? { "x-page": own } : {}) },
    body: JSON.stringify(body),
  });
}

/** Tells the program that this window is there: this call only ends when the page goes. */
async function stay() {
  try {
    for (;;) {
      const answer = await send("window", {});
      if (!answer.ok) return;
      // Something else may cut it: the page then says again that it is there.
      await answer.text().catch(() => "");
    }
  } catch {
    // The program has stopped. The next call says it.
  }
}
void stay();
```

In `src/cli/dashboard.ts`, replace:

```ts
import {
  showing,
```

with:

```ts
import {
  notStopped,
  showing,
```

In `src/cli/dashboard.ts`, replace:

```ts
      await untilStopped();
      await server.close();
```

with:

```ts
      const stopped = untilStopped().then(() => true);
      for (;;) {
        const left = server.untilLeft().then(() => false);
        const isAsked = await Promise.race([stopped, left]);
        const problems = isAsked ? [] : await unsaved();
        if (problems.length === 0) break;
        say(notStopped(server.address, problems));
      }
      await server.close();
```

In `src/messages/en.ts`, replace:

```ts
    "Keep this address for you: it opens them while this command runs.",
    "Press Ctrl+C here to stop.\n",
  ].join("\n");
}
```

with:

```ts
    "Keep this address for you: it opens them while this command runs.",
    "It stops by itself when you close the window, or with Ctrl+C here.\n",
  ].join("\n");
}

/** What the dashboard says when its window is closed, and something would be lost. */
export function notStopped(
  address: string,
  problems: readonly AnyProblem[],
): string {
  return [
    "The window is closed, and something is not saved. This command goes on.",
    ...problems.map(problemReport),
    `To correct it, open this address: ${address}`,
    "To stop without it, press Ctrl+C here.\n",
  ].join("\n");
}
```

In `docs/CLI.md`, replace:

```md
`dashboard` shows all your applications in a window of Google Chrome without tabs. The command runs until you press Ctrl+C in the terminal. It
has no JSON. Each change is in the folder of your data at once, and what Claude wrote appears when you come back to the window.
```

with:

```md
`dashboard` shows all your applications in a window of Google Chrome without tabs. The command stops by itself a few seconds after you close
the window, or with Ctrl+C in the terminal. While something is not saved, it goes on and says why. It has no JSON. Each change is in the
folder of your data at once, and what Claude wrote appears when you come back to the window.
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/adapters/page-server.test.ts src/cli/run.test.ts src/cli/main.test.ts src/editor/pages-of-the-table.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md
git commit -m "Stop with the last window"
```
