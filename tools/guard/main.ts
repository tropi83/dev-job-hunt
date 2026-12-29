import {
  findPersonalData,
  isForbiddenFile,
  type Kind,
} from "./personal-data.ts";
import { findSecretLines } from "./secrets.ts";
import {
  messageSubjects,
  repositorySubjects,
  stagedSubjects,
  type Subject,
} from "./subjects.ts";
import { findWordLines, readWords, wordsFile } from "./words.ts";

const kindNames = {
  email: "adresse email",
  phone: "numéro de téléphone",
  "machine-path": "chemin d'un poste",
} satisfies Record<Kind, string>;

function subjectsOf([mode, messageFile]: readonly string[]): Subject[] {
  if (mode === "staged") return stagedSubjects();
  if (mode === "repository") return repositorySubjects();
  if (mode === "message" && messageFile !== undefined)
    return messageSubjects(messageFile);
  throw new Error(
    "Utilisation : main.ts staged | repository | message <fichier>",
  );
}

/** What is wrong with a subject, one sentence each. No sentence ever holds the value found. */
async function check(
  { label, path, content }: Subject,
  words: readonly string[],
): Promise<string[]> {
  const inName = path === null ? [] : personalData(path, words);
  const shownLabel = inName.length === 0 ? label : "un fichier au nom masqué";
  const problems = inName.map(
    ({ what }) => `${shownLabel} : ${what} dans le nom de fichier`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel} : fichier interdit`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  const secrets = await findSecretLines(path ?? "texte.txt", text);
  const inText = [
    ...personalData(text, words),
    ...secrets.map((line) => ({ line, what: "secret" })),
  ];
  return [
    ...problems,
    ...inText.map(
      ({ line, what }) => `${shownLabel}:${String(line)} : ${what}`,
    ),
  ];
}

function personalData(
  text: string,
  words: readonly string[],
): { line: number; what: string }[] {
  return [
    ...findPersonalData(text).map(({ line, kind }) => ({
      line,
      what: kindNames[kind],
    })),
    ...findWordLines(text, words).map((line) => ({
      line,
      what: "mot de votre liste",
    })),
  ];
}

const subjects = subjectsOf(process.argv.slice(2));
const words = readWords();
if (words === null && (process.env["CI"] ?? "") === "") {
  console.error(
    `Garde : pas de ${wordsFile} dans votre dossier de données, seuls les motifs généraux sont cherchés.`,
  );
}

const problems: string[] = [];
for (const subject of subjects)
  problems.push(...(await check(subject, words ?? [])));

if (problems.length > 0) {
  console.error(
    `Refusé : le dépôt est public.\n${problems.map((it) => `  ${it}`).join("\n")}`,
  );
  process.exitCode = 1;
}
