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
  assert.equal(
    script.headers["content-type"],
    "text/javascript; charset=utf-8",
  );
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

test("the address opens another page of the folder when it is asked", async () => {
  const other = await servePage({ folder, calls: {}, first: "page.js" });
  try {
    const { pathname: path, hash: own } = new URL(other.address);
    assert.equal(path, "/page.js");
    assert.match(own, /^#[\da-f]{64}$/u);
  } finally {
    await other.close();
  }
});
