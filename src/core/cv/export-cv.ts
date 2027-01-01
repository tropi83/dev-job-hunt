import { fail, succeed, type Result } from "../result.ts";
import type { Cv } from "./format.ts";
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";
import { loadCv } from "./load-cv.ts";
import { makeCv, type Studio } from "./make-cv.ts";
import { currentVersion } from "./migrations.ts";
import type { MakingProblem } from "./problems.ts";

export interface ToolDescription {
  readonly version: string;
  /** Null when the tool is not at the root of a repository of its own. */
  readonly commit: string | null;
  readonly hasUncommittedChanges: boolean | null;
}

export interface Exporter extends Studio {
  readonly now: () => Date;
  readonly describeTool: () => Promise<ToolDescription>;
}

/** What an export says of the CV it was made from. */
export interface Origin {
  /** The one that the folder bears. */
  readonly name: string;
  /** Where the content comes from, as `export.json` keeps it. */
  readonly source: { readonly cv: string; readonly application?: string };
  /** What is kept beside the PDF: the name and the text of each file. */
  readonly files: readonly (readonly [string, string])[];
}

/** Makes a CV to send, in a folder of its own, and gives the path of its PDF. */
export async function exportCv(
  { name }: { readonly name: string },
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const loaded = await loadCv(name, exporter);
  if (!loaded.ok) return loaded;
  const origin = { name, source: { cv: name }, files: [] };
  return await exportContent(loaded.value, origin, exporter);
}

/** The same for a CV that is already read. */
export async function exportContent(
  cv: Cv,
  { name, source, files }: Origin,
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const { disk, paths, now, describeTool } = exporter;
  const made = await makeCv(cv, exporter);
  if (!made.ok) return made;
  const { theme, pdf, browserVersion, check } = made.value;
  const date = now();
  const details = {
    version: 1,
    date: date.toISOString(),
    ...source,
    theme: { name: cv.theme, sha256: await fingerprint(theme.files) },
    chrome: browserVersion,
    tool: await describeTool(),
  };
  // The copy is one folder deeper than the CV: the way to its schema is longer.
  const $schema = `../../schemas/cv-${String(currentVersion)}.json`;
  const copy = { ...cv, $schema };
  const file = pdfName(cv.basics);
  const prepared = await disk.prepareFolder(
    paths.exports,
    new Map<string, string | Uint8Array>([
      [file, pdf],
      [jsonName(cv.basics), `${JSON.stringify(copy, null, 2)}\n`],
      ["export.json", `${JSON.stringify(details, null, 2)}\n`],
      ...files,
    ]),
  );
  try {
    const failed = await check(await prepared.read(file));
    if (failed !== null) {
      return fail({ name: "pdf-check-failed", check: failed });
    }
    const wanted = folderName(date, name, cv.basics.label);
    for (let number = 1; ; number++) {
      const folder = number === 1 ? wanted : `${wanted}-${String(number)}`;
      const result = await prepared.place(paths.exported(folder));
      if (result === "placed") return succeed(paths.exported(folder, file));
      if (result === "locked") return fail({ name: "output-locked" });
    }
  } finally {
    await prepared.discard();
  }
}
