import { fileURLToPath } from "node:url";
import { openChrome } from "../adapters/chrome.ts";
import { disk } from "../adapters/disk.ts";
import { readEnvironment } from "../adapters/environment.ts";
import { fileSystem } from "../adapters/file-system.ts";
import { readPdf } from "../adapters/pdf.ts";
import type { Outcome } from "./outcome.ts";
import { asksForJson, run } from "./run.ts";
import { describeUnexpected, showsWholeErrors } from "./unexpected.ts";

const args = process.argv.slice(2);

async function outcomeOf(): Promise<Outcome> {
  try {
    return await run(args, {
      environment: readEnvironment(),
      fileSystem,
      disk,
      defaultTheme: fileURLToPath(
        new URL("../../themes/default", import.meta.url),
      ),
      openBrowser: () => openChrome(),
      readPdf,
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
