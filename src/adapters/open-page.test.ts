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
