import { z } from "zod";
import type { CvStore } from "../../cv/load-cv.ts";
import { isSame } from "../../json.ts";
import {
  lastStep,
  readApplication,
  states,
  step,
  writeApplication,
  type Application,
  type Step,
} from "../application.ts";
import type { ApplicationEditProblem } from "../edit/problems.ts";
import { loadApplication } from "../load-application.ts";

const at = z.int().min(0);

/** What the table may change. Each change says what the page saw: nothing else is ever replaced. */
export const tableChange = z.discriminatedUnion("do", [
  /** Today. */
  z.strictObject({ do: z.literal("addStep"), state: z.enum(states) }),
  z.strictObject({
    ...{ do: z.literal("dateStep"), at, step },
    on: z.iso.date(),
  }),
  z.strictObject({ do: z.literal("removeStep"), at, step }),
  z.strictObject({
    do: z.literal("write"),
    field: z.enum(["company", "title", "url", "note"]),
    /** Empty when there was none. */
    before: z.string(),
    value: z.string(),
  }),
]);

export type TableChange = z.output<typeof tableChange>;

/** Changes one thing in an application, as its file holds it now. Gives what prevented it, or null. */
export async function changeOne(
  name: string,
  change: TableChange,
  { today, ...store }: CvStore & { readonly today: string },
): Promise<ApplicationEditProblem | null> {
  const loaded = await loadApplication(name, store);
  if (!loaded.ok) return loaded.problem;
  const changed = changeIn(loaded.value, change, today);
  if (changed === null) {
    const file = "application.json";
    return { name: "application-changed-elsewhere", file, refused: null };
  }
  const checked = readApplication(writeApplication(changed));
  if (!checked.ok) return checked.problem;
  if (isSame(checked.value, loaded.value)) return null;
  const path = store.paths.application(name);
  const content = writeApplication(checked.value);
  const isWritten = await store.disk.replaceFile(path, content);
  return isWritten ? null : { name: "output-locked" };
}

/** Null when the application is no longer as the page saw it. */
function changeIn(
  application: Application,
  change: TableChange,
  today: string,
): Application | null {
  const { steps } = application;
  switch (change.do) {
    case "addStep": {
      const { state } = change;
      return lastStep(steps).state === state
        ? application
        : { ...application, steps: [...steps, { on: today, state }] };
    }
    case "dateStep":
      return changeStep(application, change, [
        { on: change.on, state: change.step.state },
      ]);
    case "removeStep":
      return changeStep(application, change, []);
    case "write":
      return write(application, change);
  }
}

function changeStep(
  application: Application,
  { at, step }: { readonly at: number; readonly step: Step },
  next: readonly Step[],
): Application | null {
  const steps = application.steps.toSpliced(at, 1, ...next);
  return isSame(application.steps[at], step) ? { ...application, steps } : null;
}

function write(
  application: Application,
  { field, before, value }: Extract<TableChange, { do: "write" }>,
): Application | null {
  const { offer, note: known = "", ...others } = application;
  const now = field === "note" ? known : (offer[field] ?? "");
  if (now === value) return application;
  if (now !== before) return null;
  // The spaces around a name are never meant. Those of a note may be.
  const text = value.trim();
  if (field === "note") {
    return { ...others, offer, ...(text === "" ? {} : { note: value }) };
  }
  if (field === "url" && text === "") {
    const { company, title } = offer;
    return { ...application, offer: { company, title } };
  }
  return { ...application, offer: { ...offer, [field]: text } };
}
