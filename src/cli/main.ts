import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openChrome } from "../adapters/chrome.ts";
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import { openPage } from "../adapters/open-page.ts";
import { servePage } from "../adapters/page-server.ts";
import { readPdf } from "../adapters/pdf.ts";
import { describeTool } from "../adapters/tool.ts";
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);
const toolFolder = fileURLToPath(new URL("../..", import.meta.url));

/** Ends with Ctrl+C, or when the terminal is closed. A second Ctrl+C stops the program at once. */
function untilStopped(): Promise<void> {
  return new Promise((resolve) => {
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
      process.once(signal, () => {
        resolve();
      });
    }
  });
}

async function outcomeOf(): Promise<Outcome> {
  try {
    return await run(args, {
      environment: readEnvironment(),
      fileSystem,
      disk,
      defaultTheme: join(toolFolder, "themes", "default"),
      skills: join(toolFolder, "skills"),
      // The whole path of Node, because a version manager may give another one in the data folder. On
      // Windows too, each shell that Claude Code may use reads a path with these bars.
      toolCommand: [process.execPath, fileURLToPath(import.meta.url)]
        .map((path) => `"${path.replaceAll(sep, "/")}"`)
        .join(" "),
      openBrowser: () => openChrome(),
      readPdf,
      editor: {
        folder: join(toolFolder, "src", "editor", "page"),
        ...{ servePage, openPage, untilStopped },
        openBrowser: () => openChrome("chrome", false),
        say: (text) => process.stdout.write(text),
      },
      now: () => new Date(),
      describeTool: () => describeTool(toolFolder),
    });
  } catch (error) {
    return describeUnexpected(error, {
      json: asksForJson(args),
      wholeError: showsWholeErrors(process.env),
    });
  }
}

const outcome = await outcomeOf();
process.stdout.write(outcome.stdout);
process.stderr.write(outcome.stderr);
// Not process.exit(), which can cut the output short.
process.exitCode = outcome.exitCode;
