import type { EditProblem } from "../core/cv/edit/session.ts";
import type { EditorWords } from "../core/cv/edit/view.ts";
import { smallestPoints } from "../core/cv/length.ts";
import type { MakingProblem } from "../core/cv/problems.ts";
import type { PdfCheck } from "../core/cv/pdf-check.ts";
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";
import { guardWordsFile, type GuardWordsReport } from "../core/guard-words.ts";
import { lastStep } from "../core/jobs/application.ts";
import type { ApplicationList } from "../core/jobs/list-applications.ts";
import type { ApplicationEditProblem } from "../core/jobs/edit/problems.ts";
import type { ApplicationWords } from "../core/jobs/edit/view.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Unexpected error",
  "command-unknown": "Unknown command.",
  "arguments-invalid": "Unknown option or argument.",
  "data-dir-relative": "The path of the data folder must be absolute.",
  "data-dir-in-git-repo":
    "The data folder is in a git repository, once its links are resolved: it could be published.",
  "data-dir-not-a-folder":
    "The data folder is a file, or a link that leads nowhere.",
  "data-dir-not-writable": "The data folder cannot be written.",
  "cv-name-invalid":
    "The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most.",
  "cv-not-found": "No CV has this name.",
  "cv-already-exists": "A CV has this name already. It is left untouched.",
  "cv-unreadable": "The file of the CV is not valid JSON.",
  "cv-invalid": "Some fields of the CV are missing, empty or wrong:",
  "cv-version-newer":
    "The CV comes from a newer version of the tool. It is left untouched.",
  "cv-character-unsupported":
    "The fonts of the theme lack a character that these fields hold:",
  "cv-too-long": "The text does not fit in the page.",
  "cv-text-too-small": "The scale of the CV makes the text too small.",
  "theme-not-found": "The theme of the CV does not exist.",
  "theme-invalid": "A file of the theme is missing or refused:",
  "browser-not-found":
    "Google Chrome is not installed: it makes the PDF, and no other browser is used instead.",
  "pdf-check-failed": "The PDF failed a check, and was not kept:",
  "output-locked":
    "Another program holds the file or the folder to write. Close it, then try again.",
  "application-name-invalid":
    "The name of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most.",
  "application-not-found": "No application has this name.",
  "application-unreadable":
    "The file application.json of the application is not valid JSON.",
  "application-invalid":
    "Some fields of the application are missing, empty or wrong:",
  "cv-skill-unknown":
    "The CV of the application does not hold these skills. Remove them, or keep them in its editor if they are true:",
  "cv-changed-elsewhere":
    "Another program changed the file of the CV. Nothing was replaced.",
  "application-changed-elsewhere":
    "Another program changed this file of the application. Nothing was replaced:",
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Commands:
  doctor             says whether the tool is ready, and where your data lives
  cv new <name>      creates a CV to fill
  cv edit <name>     opens it in Google Chrome, to change it on its sheet
  cv preview <name>  makes its PDF, always in the same file, to look at it
  cv export <name>   makes the PDF to send, and keeps it with its content
  application list   shows where each of your applications stands
  application preview <name>
                     makes the CV adapted to an offer, to look at it
  application export <name>
                     makes the one to send, and keeps it with the letter
  application edit <name>
                     opens both in Google Chrome, to correct them
  skills install     gives Claude Code its skills, in the folder of your data

Options:
  --from <name>      with cv new, copies this CV
  --json             writes the result as JSON
  --help             shows this help`;

/** What each command says of the file it wrote. */
export const cvReport = {
  new: (path: string) => `CV created: ${path}`,
  preview: (path: string) => `Preview made: ${path}`,
  export: (path: string) => `Export made: ${path}`,
};

export function editing(name: string, address: string): string {
  return [
    `Editing ${name}: ${address}`,
    "Keep this address for you: it opens your CV while this command runs.",
    "Press Ctrl+C here to stop.\n",
  ].join("\n");
}

export const allSaved = "Everything is saved.";

/** What the page says of a problem. It shows the fields itself. */
export function editProblem(
  problem: EditProblem | ApplicationEditProblem,
): string {
  const sentence =
    problem.name === "application-changed-elsewhere"
      ? `Another program changed ${problem.file}. Nothing was replaced.`
      : errorMessages[problem.name];
  const isRefused = "refused" in problem && problem.refused !== null;
  return isRefused
    ? `${sentence} ${errorMessages[problem.refused.name]}`
    : sentence;
}

/** What the page says of the length of the CV, and of what else would refuse the export. */
export function pageReport(
  problem: MakingProblem | ApplyingProblem | null,
): string {
  if (problem === null) return "The text fits on the page.";
  switch (problem.name) {
    case "cv-too-long": {
      if (problem.fit === null) {
        return "The text does not fit on the page, and no size that can be read makes it fit. Shorten it.";
      }
      const percent = String(Math.round(problem.fit.scale * 100));
      return `The text does not fit on the page. It would at ${percent} %.`;
    }
    case "cv-character-unsupported":
      return errorMessages[problem.name];
    case "cv-skill-unknown":
      return "Your CV does not hold some of these skills. Keep them or remove them in the panel.";
    default:
      return problemReport(problem);
  }
}

export function exportReport(path: string): string {
  return `Exported: ${path}`;
}

/** What the page of the editor shows. */
export const editorWords: EditorWords = {
  title: "CV editor",
  shared: "What you change here changes all your applications.",
  back: "Back to the application",
  saved: "Saved",
  saving: "Saving...",
  notSaved: "Not saved",
  failed: "Not saved: the program met an unexpected error.",
  stopped:
    "The program has stopped: nothing is saved any more. Run the command again.",
  undo: "Undo",
  redo: "Redo",
  bold: "Bold",
  keep: "Keep mine",
  take: "Take the file",
  retry: "Try again",
  up: "Move up",
  down: "Move down",
  add: "Add one after",
  remove: "Remove",
  selected: "Selected",
  missing: "Add a part",
  document: "The CV",
  page: "The page",
  size: "Size",
  fit: "Fit to one page",
  export: "Export the PDF",
  exporting: "Exporting...",
  kinds: {
    contact: "Contact",
    skills: "Skill",
    work: "Job",
    projects: "Project",
    education: "Degree",
    certificates: "Certificate",
    languages: "Language",
    interests: "Interest",
  },
  parts: {
    summary: "Profile",
    skills: "Skills",
    work: "Experience",
    projects: "Projects",
    education: "Education",
    certificates: "Certificates",
    languages: "Languages",
    interests: "Interests",
    other: "Other",
  },
  contactTypes: {
    email: "Email",
    phone: "Phone",
    location: "Place",
    url: "Website",
    github: "GitHub",
    linkedin: "LinkedIn",
  },
  columns: ["Left", "Right"],
  names: {
    firstName: "First name",
    lastName: "Last name",
    label: "Job title",
    contactsTitle: "Title of the contacts",
    title: "Title",
    text: "Text",
    name: "Name",
    "work.name": "Company",
    keywords: "Keyword",
    dates: "Dates",
    position: "Position",
    location: "Location",
    description: "Description",
    highlights: "Line",
    lines: "Line",
    studyType: "Degree",
    institution: "School",
    issuer: "Issued by",
    language: "Language",
    fluency: "Level",
    type: "Type",
    url: "Link",
    column: "Column",
    startDate: "Start, such as 2026-09",
    endDate: "End, such as 2026-09",
  },
};

/** What the page of an application shows. */
export const applicationWords: ApplicationWords = {
  ...editorWords,
  title: "Application editor",
  cvTab: "CV",
  letterTab: "Letter",
  offerTab: "Offer",
  yourCv: "Your CV",
  openCv: "Open your CV",
  ofApplication:
    "What you change here is for this application only. Your CV stays as it is:",
  differs: "Not the same as in your CV",
  restore: "Use the one of the CV",
  inYourCv: "In your CV:",
  showMarks: "Show what differs",
  nextChange: "Next change",
  onlyMoved: "only the order",
  leftOut: "Left out of this application:",
  putBack: "Put back",
  changing: {
    ...editorWords.parts,
    ...{ firstName: "First name", lastName: "Last name", label: "Job title" },
    ...{ contactsTitle: "Title of the contacts", contacts: "Contacts" },
    ...{ order: "Order of the parts", scale: "Size" },
  },
  skills: "Your skills",
  unknownSkills:
    "Your CV does not hold these, and you did not add them. Keep them only if they are true:",
  keepSkill: "Keep it",
  shareSkill: "Add to your CV",
  notInCv: "Not in your CV",
  leaveGroup: "Leave out",
  addSkill: "Add a skill",
  addGroup: "Add a group",
  groupName: "Name of a new group",
  firstSkill: "Its first skill",
  send: "Mark as sent",
  sendNote: "It only writes the date: you answer the offer yourself.",
  sentOn: "Marked as sent on",
  copy: "Copy",
  copied: "Copied.",
  notCopied: "Your browser refused. The letter is selected: press Ctrl+C.",
  openOffer: "Open the page of the offer",
  noOffer: "This application has no file offer.md.",
};

export function letterReport(count: number, most: number): string {
  const words = `${String(count)} ${count === 1 ? "word" : "words"}`;
  return count > most ? `${words}, more than ${String(most)}.` : `${words}.`;
}

const checkMessages = {
  page: "it is not one A4 page",
  area: "a text is outside the page",
  text: "the text is not the one of the CV, or not in its order",
  fonts:
    "a font is not one of the theme, or it is not embedded as it should be",
  tags: "the tags do not follow the titles, or hold a figure or a form field",
  links: "the links are not those of the CV, or not in its order",
} satisfies Record<PdfCheck, string>;

export function skillsInstalled(path: string): string {
  return `Skills installed: ${path}\nOpen Claude Code in the data folder to use them.`;
}

/** One line for each application that could be read. */
export function applicationLines({
  applications,
  problems,
}: ApplicationList): string {
  if (applications.length === 0 && problems.length === 0) {
    return "No application yet.\n";
  }
  return applications
    .map(({ name, offer, steps }) => {
      const { on, state } = lastStep(steps);
      return `${on}  ${state.padEnd(9)}  ${name}: ${offer.title}, ${offer.company}\n`;
    })
    .join("");
}

/** What is wrong with each of the others. */
export function brokenApplicationLines({ problems }: ApplicationList): string {
  return problems
    .map(({ application, error, fields = [] }) =>
      [
        `${application}: ${errorMessages[error]}\n`,
        ...fields.map((field) => `  ${field}\n`),
      ].join(""),
    )
    .join("");
}

export type AnyProblem = ApplyingProblem | EditProblem | ApplicationEditProblem;

export function problemReport(problem: AnyProblem): string {
  return [
    errorMessages[problem.name],
    ...detailsOf(problem).map((detail) => `  ${detail}`),
  ].join("\n");
}

function detailsOf(problem: AnyProblem): readonly string[] {
  const least = `${String(smallestPoints)} pt`;
  switch (problem.name) {
    case "cv-invalid":
    case "cv-character-unsupported":
    case "application-invalid":
    case "cv-skill-unknown":
      return problem.fields;
    case "cv-too-long": {
      if (problem.fit === null) {
        return [`Even at ${least}, the least, it does not. Shorten the text.`];
      }
      const { scale, points } = problem.fit;
      return [
        `Shorten it, or write "scale": ${String(scale)} in the CV: the text will be ${String(points)} pt.`,
      ];
    }
    case "cv-text-too-small":
      return [
        `It would be ${String(problem.points)} pt, and the least is ${least}.`,
      ];
    case "theme-invalid": {
      const { file, refused } = problem;
      return [refused === null ? file : `${file}: ${refused}`];
    }
    case "pdf-check-failed":
      return [checkMessages[problem.check]];
    case "application-changed-elsewhere":
      return [problem.file];
    default:
      return [];
  }
}

export interface DoctorReport {
  readonly dataDir: DataDirReport;
  readonly browserVersion: string | null;
  readonly leftovers: readonly string[];
  /** Null when the data folder has a problem: nothing is looked for in it. */
  readonly guardWords: GuardWordsReport | null;
}

export function doctorReport({
  dataDir: { path, source, exists, problem },
  browserVersion,
  leftovers,
  guardWords,
}: DoctorReport): string {
  const origin =
    source === "variable"
      ? "the variable DEV_JOB_HUNT_DATA_DIR"
      : "the folder of the system";
  const state = exists ? "exists" : "will be created at the first write";
  return [
    `Data folder: ${path}`,
    `Chosen by: ${origin}`,
    problem === null ? `State: ${state}` : `Problem: ${errorMessages[problem]}`,
    browserVersion === null
      ? `Problem: ${errorMessages["browser-not-found"]}`
      : `Google Chrome: ${browserVersion}`,
    ...(guardWords === null
      ? []
      : [`Words that the guard refuses: ${guardWordsState(guardWords)}`]),
    ...(leftovers.length === 0
      ? []
      : [
          "Left by an export or a preview that was cut. Delete it if none is running:",
          ...leftovers.map((it) => `  ${it}`),
        ]),
    ...(problem === null && browserVersion !== null
      ? ["Everything is ready."]
      : []),
  ].join("\n");
}

function guardWordsState({ exists, count }: GuardWordsReport): string {
  if (!exists) {
    return `no ${guardWordsFile}. You only need it to commit to the repository of this tool.`;
  }
  if (count === null) {
    return `unknown, ${guardWordsFile} is not in UTF-8. Save it again in UTF-8.`;
  }
  return count === 0 ? `none, ${guardWordsFile} holds no word` : String(count);
}
