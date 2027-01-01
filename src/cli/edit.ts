import type { OpenBrowser } from "../core/browser.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer, type Measurer } from "../core/cv/edit/measurer.ts";
import type { Calls, ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exportContent } from "../core/cv/export-cv.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import type { Theme } from "../core/theme/theme.ts";
import {
  allSaved,
  editing,
  editorWords,
  editProblem,
  exportReport,
  pageReport,
  problemReport,
  type AnyProblem,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export interface EditorPorts {
  /** The folder of the page that the tool brings. */
  readonly folder: string;
  readonly servePage: ServePage;
  /** The browser that measures and exports. Ctrl+C does not stop it: the command closes it. */
  readonly openBrowser: OpenBrowser;
  /** Opens an address in the Chrome of the person. */
  readonly openPage: (address: string) => void;
  /** Ends when the person stops the command. */
  readonly untilStopped: () => Promise<void>;
  /** Writes in the terminal at once: the command goes on. */
  readonly say: (text: string) => void;
}

/** Shows a CV in the browser, and saves it there until the person stops the command. */
export async function runEdit(name: string, ports: Ports): Promise<Outcome> {
  return await inDataFolder(ports, false, async (paths) => {
    const store = { ...ports, paths };
    const opened = await openSession(name, store);
    if (!opened.ok) return problemOutcome(opened.problem, false);
    const session = opened.value;
    const theme = await loadThemeOf(session.state().cv, store);
    if (!theme.ok) return problemOutcome(theme.problem, false);

    const { openBrowser } = ports.editor;
    const origin = { name, source: { cv: name }, files: [] };
    const open = (measurer: Measurer) => ({
      calls: editorCalls({
        ...{ session, theme: theme.value, words: editorWords, measurer },
        exportCv: (cv) => exportContent(cv, origin, { ...store, openBrowser }),
        describe: editProblem,
        describePage: pageReport,
        describeExport: exportReport,
      }),
      unsaved: async () => {
        const finished = await session.finished();
        return finished.ok ? [] : [finished.problem];
      },
    });
    return await serveEditor({ name, theme: theme.value }, open, ports);
  });
}

interface Served {
  readonly name: string;
  readonly theme: Theme;
  /** The file of the page that the address opens. */
  readonly first?: string;
}

interface OpenEditor {
  readonly calls: Calls;
  /** What could not be saved, once the page is closed. */
  readonly unsaved: () => Promise<readonly AnyProblem[]>;
}

/** Shows a page until the person stops the command, then says what could not be saved. */
export async function serveEditor(
  { name, theme, ...page }: Served,
  open: (measurer: Measurer) => OpenEditor,
  { editor }: Ports,
): Promise<Outcome> {
  const { folder, servePage, openBrowser, openPage, untilStopped, say } =
    editor;
  const measurer = await openMeasurer(theme, openBrowser);
  if (measurer === null) {
    return problemOutcome({ name: "browser-not-found" }, false);
  }
  const { calls, unsaved } = open(measurer);
  try {
    const server = await servePage({ folder, calls, ...page });
    say(editing(name, server.address));
    openPage(server.address);
    await untilStopped();
    await server.close();
  } finally {
    await measurer.close();
  }
  const problems = await unsaved();
  if (problems.length === 0) {
    return { exitCode: exitCodes.ok, stdout: `${allSaved}\n`, stderr: "" };
  }
  return {
    exitCode: exitCodes.problemFound,
    stdout: "",
    stderr: problems.map((it) => `${problemReport(it)}\n`).join(""),
  };
}
