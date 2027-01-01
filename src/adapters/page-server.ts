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

export const servePage: ServePage = async ({ folder, calls, first = "" }) => {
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
    address: `http://${host}/${first}#${secret}`,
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
