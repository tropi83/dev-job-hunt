import type { CvStore } from "../cv/load-cv.ts";
import {
  lastStep,
  type Application,
  type ApplicationProblem,
} from "./application.ts";
import { loadApplication } from "./load-application.ts";

export interface ListedApplication extends Pick<
  Application,
  "cv" | "offer" | "steps" | "note"
> {
  readonly name: string;
}

export interface BrokenApplication {
  readonly application: string;
  readonly error: ApplicationProblem["name"];
  readonly fields?: readonly string[];
}

export interface ApplicationList {
  readonly applications: readonly ListedApplication[];
  readonly problems: readonly BrokenApplication[];
}

/** Every application, the latest change first. One that cannot be read hides no other. */
export async function listApplications(
  store: CvStore,
): Promise<ApplicationList> {
  const applications: ListedApplication[] = [];
  const problems: BrokenApplication[] = [];
  for (const name of await store.disk.readNames(store.paths.applications)) {
    // No folder of an application has a dot in its name: this is a file, often one of the system.
    if (name.includes(".")) continue;
    const loaded = await loadApplication(name, store);
    if (loaded.ok) {
      const { cv, offer, steps, note } = loaded.value;
      const own = note === undefined ? {} : { note };
      applications.push({ name, cv, offer, steps, ...own });
    } else {
      const { name: error, ...details } = loaded.problem;
      problems.push({ application: name, error, ...details });
    }
  }
  const date = ({ steps }: ListedApplication) => lastStep(steps).on;
  applications.sort((a, b) => date(b).localeCompare(date(a)));
  return { applications, problems };
}
