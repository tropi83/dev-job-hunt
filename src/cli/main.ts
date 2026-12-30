import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openChrome } from "../adapters/chrome.ts";
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import { readPdf } from "../adapters/pdf.ts";
import { describeTool } from "../adapters/tool.ts";
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);
const toolFolder = fileURLToPath(new URL("../..", import.meta.url));

async function outcomeOf(): Promise<Outcome> {
  try {
    return await run(args, {
      environment: readEnvironment(),
      fileSystem,
      disk,
      defaultTheme: join(toolFolder, "themes", "default"),
      openBrowser: () => openChrome(),
      readPdf,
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
