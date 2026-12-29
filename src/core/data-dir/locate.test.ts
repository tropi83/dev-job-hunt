import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDataDir } from "./locate.ts";
import type { Environment } from "./ports.ts";

const windows: Environment = {
  platform: "win32",
  homeDir: "C:\\Users\\exemple",
  variables: { APPDATA: "C:\\Users\\exemple\\AppData\\Roaming" },
};
const linux: Environment = {
  platform: "linux",
  homeDir: "/home/exemple",
  variables: {},
};
const macOs: Environment = {
  platform: "darwin",
  homeDir: "/Users/exemple",
  variables: {},
};

const systemDirs: [string, Environment, string][] = [
  ["Windows", windows, "C:\\Users\\exemple\\AppData\\Roaming\\dev-job-hunt"],
  [
    "Windows without APPDATA",
    { ...windows, variables: {} },
    "C:\\Users\\exemple\\AppData\\Roaming\\dev-job-hunt",
  ],
  ["Linux", linux, "/home/exemple/.local/share/dev-job-hunt"],
  [
    "Linux with XDG_DATA_HOME",
    { ...linux, variables: { XDG_DATA_HOME: "/donnees" } },
    "/donnees/dev-job-hunt",
  ],
  [
    "Linux with a relative XDG_DATA_HOME, which its specification says to ignore",
    { ...linux, variables: { XDG_DATA_HOME: "donnees" } },
    "/home/exemple/.local/share/dev-job-hunt",
  ],
  ["macOS", macOs, "/Users/exemple/Library/Application Support/dev-job-hunt"],
];

for (const [title, environment, path] of systemDirs) {
  test(`the folder of the system: ${title}`, () => {
    assert.deepEqual(locateDataDir(environment), { path, source: "system" });
  });
}

test("DEV_JOB_HUNT_DATA_DIR chooses another folder", () => {
  const variables = {
    ...windows.variables,
    DEV_JOB_HUNT_DATA_DIR: "D:\\donnees",
  };
  assert.deepEqual(locateDataDir({ ...windows, variables }), {
    path: "D:\\donnees",
    source: "variable",
  });
});

test("an empty DEV_JOB_HUNT_DATA_DIR is the same as none", () => {
  const variables = { DEV_JOB_HUNT_DATA_DIR: "" };
  assert.equal(locateDataDir({ ...linux, variables }).source, "variable");
});
