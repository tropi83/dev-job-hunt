import { editorCalls } from "../core/cv/edit/calls.ts";
import type { Measurer } from "../core/cv/edit/measurer.ts";
import { dayOf } from "../core/cv/history.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import { applicationCalls } from "../core/jobs/edit/calls.ts";
import { openCvPage } from "../core/jobs/edit/cv-page.ts";
import { openLetter } from "../core/jobs/edit/letter.ts";
import { openApplication } from "../core/jobs/edit/session.ts";
import { exportApplication } from "../core/jobs/make-application.ts";
import {
  applicationWords,
  editorWords,
  editProblem,
  exportReport,
  letterReport,
  pageReport,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { serveEditor } from "./edit.ts";
import type { Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Shows an application, its letter and its CV in the browser, until the person stops the command. */
export async function runEditApplication(
  name: string,
  ports: Ports,
): Promise<Outcome> {
  return await inDataFolder(ports, false, async (paths) => {
    const store = { ...ports, paths };
    const opened = await openApplication(name, store);
    if (!opened.ok) return problemOutcome(opened.problem, false);
    const application = opened.value;
    const loaded = await loadThemeOf(application.cv(), store);
    if (!loaded.ok) return problemOutcome(loaded.problem, false);
    const theme = loaded.value;
    const letter = await openLetter(name, store);

    const { openBrowser } = ports.editor;
    const { cv } = application.state().value;
    const open = (measurer: Measurer) => {
      const cvPage = openCvPage(cv, store, (session) =>
        editorCalls({
          ...{ session, theme, words: editorWords, measurer },
          ...{ describe: editProblem, describePage: pageReport },
          describeExport: exportReport,
        }),
      );
      const calls = applicationCalls({
        ...{ application, letter, cvPage, theme, measurer },
        words: applicationWords,
        readOffer: () => ports.disk.readText(paths.offer(name)),
        exportAll: () => exportApplication({ name }, { ...store, openBrowser }),
        today: () => dayOf(ports.now()),
        describe: {
          ...{ problem: editProblem, page: pageReport },
          ...{ export: exportReport, letter: letterReport },
        },
      });
      const unsaved = async () => {
        const problems = [
          await application.unsaved(),
          await letter.unsaved(),
          await cvPage.unsaved(),
        ];
        return problems.filter((it) => it !== null);
      };
      return { calls, unsaved };
    };
    const first = "application.html";
    return await serveEditor({ name, theme, first }, open, ports);
  });
}
