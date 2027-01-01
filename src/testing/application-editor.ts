import assert from "node:assert/strict";
import type { OpenBrowser } from "../core/browser.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer } from "../core/cv/edit/measurer.ts";
import type { Calls } from "../core/cv/edit/page-server.ts";
import type { Disk } from "../core/disk.ts";
import { applicationCalls } from "../core/jobs/edit/calls.ts";
import { openCvPage } from "../core/jobs/edit/cv-page.ts";
import { openLetter } from "../core/jobs/edit/letter.ts";
import { openApplication } from "../core/jobs/edit/session.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
import type { Result } from "../core/result.ts";
import type { Theme } from "../core/theme/theme.ts";
import {
  applicationWords,
  editorWords,
  editProblem,
  exportReport,
  letterReport,
  pageReport,
} from "../messages/en.ts";

/** What the page of an application may ask, for the one named "workshop" in "/data", on 5 January. */
export async function openWorkshop({
  disk,
  theme,
  openBrowser,
  exportAll,
}: {
  disk: Disk;
  theme: Theme;
  openBrowser: OpenBrowser;
  exportAll: () => Promise<Result<string, ApplyingProblem>>;
}): Promise<Calls> {
  const store = { disk, paths: dataPaths("/data", "linux") };
  const application = await openApplication("workshop", store);
  assert.ok(application.ok);
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  const cvPage = openCvPage("web", store, (session) =>
    editorCalls({
      ...{ session, theme, words: editorWords, measurer },
      ...{ describe: editProblem, describePage: pageReport },
      describeExport: exportReport,
    }),
  );
  return applicationCalls({
    ...{ application: application.value, cvPage, theme, measurer, exportAll },
    letter: await openLetter("workshop", store),
    words: applicationWords,
    readOffer: () => disk.readText(store.paths.offer("workshop")),
    today: () => "2027-01-05",
    describe: {
      ...{ problem: editProblem, page: pageReport },
      ...{ export: exportReport, letter: letterReport },
    },
  });
}
