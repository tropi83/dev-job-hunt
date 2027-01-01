import { exportContent, type Exporter } from "../cv/export-cv.ts";
import type { Cv } from "../cv/format.ts";
import { loadCv, type CvStore } from "../cv/load-cv.ts";
import type { Studio } from "../cv/make-cv.ts";
import { previewContent } from "../cv/preview-cv.ts";
import type { MakingProblem } from "../cv/problems.ts";
import { succeed, type Result } from "../result.ts";
import { adaptCv, type UnknownSkills } from "./adapt-cv.ts";
import type { ApplicationProblem } from "./application.ts";
import { loadApplication } from "./load-application.ts";

/** What can stop the preview or the export of an application. */
export type ApplyingProblem =
  MakingProblem | ApplicationProblem | UnknownSkills;

interface Order {
  readonly name: string;
}

/** Makes the preview of an application, always in the same file, and gives its path. */
export async function previewApplication(
  { name }: Order,
  studio: Studio,
): Promise<Result<string, ApplyingProblem>> {
  const adapted = await loadAdapted(name, studio);
  if (!adapted.ok) return adapted;
  // No CV has a name with this character: none loses its preview.
  return await previewContent(adapted.value.cv, `application_${name}`, studio);
}

/** Makes the CV to send, keeps it with the letter, and gives the path of its PDF. */
export async function exportApplication(
  { name }: Order,
  exporter: Exporter,
): Promise<Result<string, ApplyingProblem>> {
  const adapted = await loadAdapted(name, exporter);
  if (!adapted.ok) return adapted;
  const { cv, origin } = adapted.value;
  const text = await exporter.disk.readText(exporter.paths.letter(name));
  const letter = text?.trim() === "" ? null : text;
  return await exportContent(
    cv,
    {
      name,
      source: { cv: origin, application: name },
      files: letter === null ? [] : [["letter.txt", letter]],
    },
    exporter,
  );
}

interface Adapted {
  readonly cv: Cv;
  /** The name of the CV it starts from. */
  readonly origin: string;
}

/** The CV is read each time: what is corrected in it reaches every application. */
async function loadAdapted(
  name: string,
  store: CvStore,
): Promise<Result<Adapted, ApplyingProblem>> {
  const application = await loadApplication(name, store);
  if (!application.ok) return application;
  const { cv: origin, changes } = application.value;
  const loaded = await loadCv(origin, store);
  if (!loaded.ok) return loaded;
  const adapted = adaptCv(loaded.value, changes);
  if (!adapted.ok) return adapted;
  return succeed({ cv: { ...adapted.value, from: origin }, origin });
}
