---
title: Serve the page to this machine only
order: 3
issue: 93
github:
  state: closed
  pr: 99
  merged_at: 2027-01-01T17:12:35Z
  synced_at: 2027-01-01T17:29:11.813Z
---

# Serve the page to this machine only

The editor is a page in the Chrome of the person, which also shows other sites. This task makes the small server behind it, and refuses
whatever does not come from this page: another machine, another site, a host name that leads here, a call without the secret of the session.
It also opens an address in Chrome, and draws the sheet with the field of each text written on it, so that the page knows what it changes.
The page to print does not change by one byte.

**Files**

- Create: `src/core/cv/edit/page-server.ts`, `src/adapters/page-server.ts`, `src/adapters/open-page.ts`
- Modify: `src/core/cv/html.ts`, `src/core/cv/page.ts`
- Test: `src/core/cv/page.test.ts`, `src/adapters/page-server.test.ts`, `src/adapters/open-page.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/edit/change-cv.ts`: `changeCv(draft, change)`, in a test only.
- Produces, in `src/core/cv/edit/page-server.ts`: the port `ServePage`, `(page: { folder: string; calls: Calls }) => Promise<PageServer>`.
  `Calls` gives a function for each name, which receives what the page sent and gives what goes back, or null when it refuses it. A
  `PageServer` has its `address`, with the secret after `#`, and `close()`.
- Produces, in `src/adapters/page-server.ts`: `servePage: ServePage`. The page calls `POST /<name>` with the secret in the header
  `x-secret`, and JSON.
- Produces, in `src/adapters/open-page.ts`: `openPage(address: string): void`, which never fails.
- Produces, in `src/core/cv/page.ts`: `writeEditedPage(cv, theme): { html: string; sheet: string }`. `sheet` is the `<main>` alone. Each text
  has `data-field`, its path, and each thing that can move or be removed has `data-item`. Empty texts are drawn.

- [ ] **Write the failing test**

In `src/core/cv/page.test.ts`, replace:

```ts
import { writePage } from "./page.ts";
```

with:

```ts
import { changeCv } from "./edit/change-cv.ts";
import { writeEditedPage, writePage } from "./page.ts";
```

In `src/core/cv/page.test.ts`, add at the end:

```ts
const marks = (html: string, name: string) =>
  [...html.matchAll(new RegExp(` data-${name}="([^"]*)"`, "gu"))].map(
    ([, value]) => value,
  );

test("without its marks, the sheet of the editor is the page to print", () => {
  const { html, sheet } = writeEditedPage(exampleCv, theme);
  const printed = writePage(exampleCv, theme).html;
  assert.equal(html.replace(/ data-(?:field|item)="[^"]*"/gu, ""), printed);
  assert.ok(html.includes(sheet));
  assert.match(sheet, /^<main class="cv" style="--cv-scale:1">.*<\/main>$/u);
  assert.doesNotMatch(printed, /data-/u);
});

test("each text of the sheet bears the field it comes from, once", () => {
  const { texts } = writePage(exampleCv, theme);
  const { sheet } = writeEditedPage(exampleCv, theme);
  assert.deepEqual(marks(sheet, "field"), [
    ...new Set(texts.map(({ field }) => field)),
  ]);
});

test("what can move or be removed is marked too", () => {
  const items = marks(writeEditedPage(exampleCv, theme).sheet, "item");
  assert.deepEqual(items.slice(0, 7), [
    "basics.contacts[0]",
    "basics.contacts[1]",
    "basics.contacts[2]",
    "basics.summary",
    "sections[0]",
    "sections[0].items[0]",
    "sections[0].items[1]",
  ]);
  assert.equal(items.at(-1), "sections[7]");
});

test("an empty text has its place on the sheet, and no link", () => {
  const empty = changeCv(exampleCv, {
    do: "set",
    field: "sections[2].items[0].name",
    value: "",
  });
  assert.ok(empty);
  const { sheet } = writeEditedPage(empty, theme);
  assert.match(
    sheet,
    /<span class="cv-item-title" data-field="sections\[2\]\.items\[0\]\.name"><\/span>/u,
  );
});
```

Create `src/adapters/page-server.test.ts`:

```ts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { servePage } from "./page-server.ts";

const folder = mkdtempSync(join(tmpdir(), "page-"));
writeFileSync(join(folder, "index.html"), "<title>The page</title>");
writeFileSync(join(folder, "page.js"), "export {};");
writeFileSync(join(folder, "tsconfig.json"), "{}");
const received: unknown[] = [];
const server = await servePage({
  folder,
  calls: {
    echo: (body) => {
      received.push(body);
      return Promise.resolve({ body });
    },
    refuse: () => Promise.resolve(null),
    fail: () => Promise.reject(new Error("open /example/secret")),
  },
});
after(async () => {
  await server.close();
  rmSync(folder, { recursive: true, force: true });
});
const { port, hash, hostname, pathname } = new URL(server.address);
const secret = hash.slice(1);

interface Answer {
  readonly status: number | undefined;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly text: string;
}

/** Asks as any program can, with the headers that a browser would not let a page write. */
function ask(
  path: string,
  {
    method = "POST",
    headers = { "x-secret": secret },
    body = "{}",
  }: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const sent = request(
      { host: "127.0.0.1", port, path, method, headers },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (part: string) => (text += part));
        response.on("end", () => {
          const { statusCode: status, headers: given } = response;
          resolve({ status, headers: given, text });
        });
      },
    );
    sent.on("error", reject);
    sent.end(method === "POST" ? body : undefined);
  });
}

test("the address is on this machine, with a secret that is not sent", () => {
  assert.deepEqual([hostname, pathname], ["127.0.0.1", "/"]);
  assert.match(secret, /^[0-9a-f]{64}$/u);
});

test("the page and its script are given, and nothing else of the folder", async () => {
  const get = (path: string) => ask(path, { method: "GET", headers: {} });
  const page = await get("/");
  assert.equal(page.status, 200);
  assert.equal(page.text, "<title>The page</title>");
  assert.equal(page.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(page.headers["cache-control"], "no-store");
  assert.match(
    String(page.headers["content-security-policy"]),
    /^default-src 'none'; script-src 'self';/u,
  );
  const script = await get("/page.js");
  assert.equal(script.headers["content-type"], "text/javascript; charset=utf-8");
  for (const path of ["/tsconfig.json", "/absent.js", "/../page.js", "/echo"]) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test("a call with the secret is answered", async () => {
  const answer = await ask("/echo", { body: '{"a":1}' });
  assert.equal(answer.status, 200);
  assert.deepEqual(JSON.parse(answer.text), { body: { a: 1 } });
});

test("a call without the secret, or from another host name, is refused before it is read", async () => {
  received.length = 0;
  const host = `evil.example:${port}`;
  const wrong: Record<string, string>[] = [
    {},
    { "x-secret": "" },
    { "x-secret": secret.replace(/^./u, (it) => (it === "0" ? "1" : "0")) },
    { "x-secret": `${secret}0` },
    { "x-secret": secret, host },
    { "x-secret": secret, host: "127.0.0.1" },
  ];
  for (const headers of wrong) {
    assert.equal((await ask("/echo", { headers })).status, 403);
  }
  const page = await ask("/", { method: "GET", headers: { host } });
  assert.equal(page.status, 403);
  // What a browser asks before it lets another site send the header.
  const before = await ask("/echo", { method: "OPTIONS", headers: {} });
  assert.equal(before.status, 403);
  assert.equal(before.headers["access-control-allow-origin"], undefined);
  assert.deepEqual(received, []);
});

test("what is not JSON, too large, unknown or refused changes nothing", async () => {
  received.length = 0;
  assert.equal((await ask("/echo", { body: "{" })).status, 400);
  const body = JSON.stringify("a".repeat(1_100_000));
  assert.equal((await ask("/echo", { body })).status, 413);
  assert.equal((await ask("/absent")).status, 404);
  assert.equal((await ask("/toString")).status, 404);
  assert.equal((await ask("/refuse")).status, 400);
  assert.deepEqual(received, []);
});

test("an error that nobody expected says nothing of the machine, and the server goes on", async () => {
  const answer = await ask("/fail");
  assert.deepEqual([answer.status, answer.text], [500, ""]);
  assert.equal((await ask("/echo")).status, 200);
});

test("once it is closed, nothing answers", async () => {
  const other = await servePage({ folder, calls: {} });
  await other.close();
  await assert.rejects(fetch(other.address));
});
```

Create `src/adapters/open-page.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { openingCommand } from "./open-page.ts";

const address = "http://127.0.0.1:1234/#abc";

test("each system opens the page in Google Chrome, and never in another browser", () => {
  assert.deepEqual(openingCommand("win32", address), [
    "cmd",
    ["/d", "/c", "start", "", "chrome", address],
  ]);
  assert.deepEqual(openingCommand("darwin", address), [
    "open",
    ["-a", "Google Chrome", address],
  ]);
  assert.deepEqual(openingCommand("linux", address), [
    "google-chrome",
    [address],
  ]);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/page.test.ts src/adapters/page-server.test.ts src/adapters/open-page.test.ts
```

Expected: the three files fail, because `writeEditedPage` and both adapters do not exist.

- [ ] **Write the implementation**

Create `src/core/cv/edit/page-server.ts`:

```ts
/** What the page may ask, by name. Each one receives what was sent, and gives null to refuse it. */
export type Calls = Readonly<
  Record<string, (body: unknown) => Promise<object | null>>
>;

export interface PageServer {
  /** With a secret after `#`, without which nothing is answered. */
  readonly address: string;
  readonly close: () => Promise<void>;
}

/** Shows the page of a folder to this machine only, and answers its calls. */
export type ServePage = (page: {
  readonly folder: string;
  readonly calls: Calls;
}) => Promise<PageServer>;
```

Create `src/adapters/page-server.ts`:

```ts
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import type { Calls, ServePage } from "../core/cv/edit/page-server.ts";
import { parseJson } from "../core/json.ts";

const types: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const headers = {
  // The sheet is in a frame that has the same rules: its style and its fonts are in it.
  "content-security-policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
    "font-src data:",
    "img-src data:",
    "frame-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  "cache-control": "no-store",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

const mostBytes = 1_000_000;

interface Answer {
  readonly status: number;
  readonly type?: string;
  readonly content?: string | Uint8Array;
}

export const servePage: ServePage = async ({ folder, calls }) => {
  const files = await readPage(folder);
  const secret = randomBytes(32).toString("hex");
  const server = createServer((request, response) => {
    void answer(request).then(({ status, type, content }) => {
      const contentType = type === undefined ? {} : { "content-type": type };
      response.writeHead(status, { ...headers, ...contentType });
      response.end(content);
    });
  });
  // Only this machine can reach this address. The system chooses a port that is free.
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const host = `127.0.0.1:${String((server.address() as AddressInfo).port)}`;

  async function answer(request: IncomingMessage): Promise<Answer> {
    // The name of another site can lead to this machine: the browser then sends this name.
    if (request.headers.host !== host) return { status: 403 };
    if (request.method === "GET") {
      return files.get(request.url ?? "") ?? { status: 404 };
    }
    const given = request.headers["x-secret"];
    if (typeof given !== "string" || !isSame(given, secret)) {
      return { status: 403 };
    }
    try {
      return await answerCall(request, calls);
    } catch {
      // Its message may hold a path.
      return { status: 500 };
    }
  }

  return {
    address: `http://${host}/#${secret}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
};

async function answerCall(
  request: IncomingMessage,
  calls: Calls,
): Promise<Answer> {
  const name = (request.url ?? "").slice(1);
  const call = Object.hasOwn(calls, name) ? calls[name] : undefined;
  if (request.method !== "POST" || call === undefined) return { status: 404 };
  const text = await readBody(request);
  if (text === null) return { status: 413 };
  const body = parseJson(text);
  const result = body === undefined ? null : await call(body);
  if (result === null) return { status: 400 };
  const content = JSON.stringify(result);
  return { status: 200, type: "application/json", content };
}

/** Null when it is too large. The rest is read and forgotten, so that the answer can be received. */
async function readBody(request: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    if (size <= mostBytes) parts.push(part);
  }
  return size > mostBytes ? null : Buffer.concat(parts).toString("utf8");
}

/** The files that a browser reads, by the path where it asks for them. */
async function readPage(folder: string): Promise<Map<string, Answer>> {
  const files = new Map<string, Answer>();
  for (const name of await readdir(folder)) {
    const type = types[extname(name)];
    if (type === undefined) continue;
    const content = await readFile(join(folder, name));
    const path = name === "index.html" ? "/" : `/${name}`;
    files.set(path, { status: 200, type, content });
  }
  return files;
}

/** Takes the same time wherever they differ. */
function isSame(given: string, wanted: string): boolean {
  const [a, b] = [Buffer.from(given), Buffer.from(wanted)];
  return a.length === b.length && timingSafeEqual(a, b);
}
```

Create `src/adapters/open-page.ts`:

```ts
import { spawn } from "node:child_process";

/** Opens an address in the Google Chrome of the person. Nothing is said when it cannot. */
export function openPage(address: string): void {
  const [command, args] = openingCommand(process.platform, address);
  const child = spawn(command, args, {
    detached: process.platform !== "win32",
    stdio: "ignore",
    windowsHide: true,
  });
  // The address is also written in the terminal.
  child.on("error", () => undefined);
  child.unref();
}

/** Each system knows where Chrome is, except for Linux, where its name is always the same. */
export function openingCommand(
  platform: NodeJS.Platform,
  address: string,
): [string, string[]] {
  switch (platform) {
    case "win32":
      // The empty text is the title of a window: without it, `start` takes the next one for it.
      return ["cmd", ["/d", "/c", "start", "", "chrome", address]];
    case "darwin":
      return ["open", ["-a", "Google Chrome", address]];
    default:
      return ["google-chrome", [address]];
  }
}
```

In `src/core/cv/html.ts`, replace:

```ts
  readonly href?: string;
  readonly children: readonly Node[];
}
```

with:

```ts
  readonly href?: string;
  readonly marks?: Marks;
  readonly children: readonly Node[];
}

/** What only the sheet of the editor shows, as paths of the CV. */
export interface Marks {
  /** The field that holds the text of a box. */
  readonly field?: string;
  /** What the box draws, when it can move or be removed. */
  readonly item?: string;
}
```

In `src/core/cv/html.ts`, replace:

```ts
  children: readonly Node[],
): Box {
  return { tag, className, children };
}
```

with:

```ts
  children: readonly Node[],
  marks: Marks = {},
): Box {
  return { tag, className, children, marks };
}
```

In `src/core/cv/html.ts`, replace:

```ts
export function toHtml(node: Node): string {
```

with:

```ts
/** `isEdited` also writes the marks. */
export function toHtml(node: Node, isEdited = false): string {
```

In `src/core/cv/html.ts`, replace:

```ts
  const { tag, className, href, children } = node;
  const target = href === undefined ? "" : ` href="${escapeHtml(href)}"`;
  return `<${tag} class="${className}"${target}>${children.map(toHtml).join("")}</${tag}>`;
}
```

with:

```ts
  const { tag, className, href, marks = {}, children } = node;
  const target = href === undefined ? "" : ` href="${escapeHtml(href)}"`;
  const written = Object.entries(isEdited ? marks : {})
    .map(([name, path]) => ` data-${name}="${escapeHtml(String(path))}"`)
    .join("");
  const inside = children.map((it) => toHtml(it, isEdited)).join("");
  return `<${tag} class="${className}"${target}${written}>${inside}</${tag}>`;
}
```

In `src/core/cv/page.ts`, replace:

```ts
export function writePage(cv: Cv, theme: Theme): Page {
  const sheet = box("main", "cv", [
```

with:

```ts
export function writePage(cv: Cv, theme: Theme): Page {
  const sheet = drawSheet(cv, theme);
  return {
    html: writeDocument(cv, theme, writeSheet(cv, sheet)),
    texts: leavesOf(sheet),
    titles: countTags(sheet, "h2"),
    links: addressesOf(sheet),
  };
}

export interface EditedPage {
  readonly html: string;
  /** The sheet alone, to put in the place of the one that the page shows. */
  readonly sheet: string;
}

/** The same page, where each text says its field. The texts of the CV may be empty. */
export function writeEditedPage(cv: Cv, theme: Theme): EditedPage {
  const sheet = writeSheet(cv, drawSheet(cv, theme), true);
  return { html: writeDocument(cv, theme, sheet), sheet };
}

function drawSheet(cv: Cv, theme: Theme): Box {
  return box("main", "cv", [
```

In `src/core/cv/page.ts`, replace:

```ts
  const { firstName, lastName, label } = cv.basics;
  const title = `${firstName} ${lastName} - ${label}`;
  const body = toHtml(sheet).replace(
    '<main class="cv">',
    `<main class="cv" style="--cv-scale:${String(cv.scale)}">`,
  );
  const html = `<!doctype html>
```

with:

```ts
}

function writeSheet(cv: Cv, sheet: Box, isEdited = false): string {
  return toHtml(sheet, isEdited).replace(
    '<main class="cv">',
    `<main class="cv" style="--cv-scale:${String(cv.scale)}">`,
  );
}

function writeDocument(cv: Cv, theme: Theme, sheet: string): string {
  const { firstName, lastName, label } = cv.basics;
  const title = `${firstName} ${lastName} - ${label}`;
  return `<!doctype html>
```

In `src/core/cv/page.ts`, replace:

```ts
<body>${body}</body>
</html>
`;
  return {
    html,
    texts: leavesOf(sheet),
    titles: countTags(sheet, "h2"),
    links: addressesOf(sheet),
  };
}
```

with:

```ts
<body>${sheet}</body>
</html>
`;
}
```

In `src/core/cv/page.ts`, replace:

```ts
  const field = (name: string) => ["basics", name];
  return box("header", "cv-header", [
    box("h1", "cv-name", [
      box("span", "cv-first-name", words(firstName, field("firstName"))),
      { mark: "space" },
      box("span", "cv-last-name", words(lastName, field("lastName"))),
    ]),
    box("p", "cv-label", words(label, field("label"))),
  ]);
}
```

with:

```ts
  const field = (name: string) => ["basics", name];
  return box("header", "cv-header", [
    box("h1", "cv-name", [
      textBox("span", "cv-first-name", firstName, field("firstName")),
      { mark: "space" },
      textBox("span", "cv-last-name", lastName, field("lastName")),
    ]),
    textBox("p", "cv-label", label, field("label")),
  ]);
}
```

In `src/core/cv/page.ts`, replace:

```ts
  const items = basics.contacts.map(({ type, text, url }, index) =>
    box("li", `cv-contact cv-contact-${type}`, [
      box("span", "cv-icon", [{ svg: theme.icons[type] }]),
      box(
        "span",
        "cv-contact-text",
        linked(
          url ?? addressIn(type, text),
          words(text, ["basics", "contacts", index, "text"]),
        ),
      ),
    ]),
  );
```

with:

```ts
  const items = basics.contacts.map(({ type, text, url }, index) => {
    const path = ["basics", "contacts", index];
    const address = url ?? addressIn(type, text);
    return box(
      "li",
      `cv-contact cv-contact-${type}`,
      [
        box("span", "cv-icon", [{ svg: theme.icons[type] }]),
        textBox("span", "cv-contact-text", text, [...path, "text"], address),
      ],
      { item: fieldPath(path) },
    );
  });
```

In `src/core/cv/page.ts`, replace:

```ts
    box("section", "cv-section cv-summary", [
      titleBox(content.title, [...path, "title"], "summary", theme),
      box("p", "cv-line", words(content.text, [...path, "text"])),
    ]),
  ];
}
```

with:

```ts
    box(
      "section",
      "cv-section cv-summary",
      [
        titleBox(content.title, [...path, "title"], "summary", theme),
        textBox("p", "cv-line", content.text, [...path, "text"]),
      ],
      { item: fieldPath(path) },
    ),
  ];
}
```

In `src/core/cv/page.ts`, replace:

```ts
  return box("section", `cv-section cv-${type}`, [
    titleBox(title, [...path, "title"], type, theme),
    ...content,
  ]);
}
```

with:

```ts
  return box(
    "section",
    `cv-section cv-${type}`,
    [titleBox(title, [...path, "title"], type, theme), ...content],
    { item: fieldPath(path) },
  );
}
```

In `src/core/cv/page.ts`, replace:

```ts
      : [box("span", "cv-dates", words(item.dates, [...path, "dates"]))];
```

with:

```ts
      : [textBox("span", "cv-dates", item.dates, [...path, "dates"])];
```

In `src/core/cv/page.ts`, replace:

```ts
    return [
      box("span", className, linked(address, words(text, [...path, field]))),
    ];
```

with:

```ts
    return [textBox("span", className, text, [...path, field], address)];
```

In `src/core/cv/page.ts`, replace:

```ts
  return box("div", "cv-item", [
    box("p", "cv-head", head.slice(0, -1)),
    ...(description === undefined
      ? []
      : [box("p", "cv-line", words(description, [...path, "description"]))]),
    ...list("cv-keyword", keywords, [...path, "keywords"]),
    ...lines(highlights, [...path, "highlights"]),
    ...lines(rest, [...path, "lines"]),
  ]);
}
```

with:

```ts
  const content = [
    box("p", "cv-head", head.slice(0, -1)),
    ...(description === undefined
      ? []
      : [textBox("p", "cv-line", description, [...path, "description"])]),
    ...list("cv-keyword", keywords, [...path, "keywords"]),
    ...lines(highlights, [...path, "highlights"]),
    ...lines(rest, [...path, "lines"]),
  ];
  return box("div", "cv-item", content, { item: fieldPath(path) });
}
```

In `src/core/cv/page.ts`, replace:

```ts
    box("li", className, words(text, [...path, index])),
```

with:

```ts
    textBox("li", className, text, [...path, index]),
```

In `src/core/cv/page.ts`, replace:

```ts
    box("span", "cv-title-text", words(title, path)),
  ]);
}
```

with:

```ts
    textBox("span", "cv-title-text", title, path),
  ]);
}
```

In `src/core/cv/page.ts`, replace:

```ts
function linked(address: string | null | undefined, text: Node[]): Node[] {
  return address === null || address === undefined
    ? text
    : [link(address, text)];
}
```

with:

```ts
/** The box of one text, which leads to this address when there is one. */
function textBox(
  tag: string,
  className: string,
  text: Text,
  path: Path,
  address?: string | null,
): Box {
  const inside = words(text, path);
  const isLinked = address !== null && address !== undefined && text !== "";
  const children = isLinked ? [link(address, inside)] : inside;
  return box(tag, className, children, { field: fieldPath(path) });
}
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/page.test.ts src/adapters/page-server.test.ts src/adapters/open-page.test.ts
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Serve the page to this machine only"
```
