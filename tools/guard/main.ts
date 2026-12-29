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
async function check({ label, path, content }: Subject): Promise<string[]> {
  const nameFindings = path === null ? [] : findPersonalData(path);
  const shownLabel =
    nameFindings.length === 0 ? label : "un fichier au nom masqué";
  const problems = nameFindings.map(
    ({ kind }) => `${shownLabel} : ${kindNames[kind]} dans le nom de fichier`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel} : fichier interdit`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  for (const { line, kind } of findPersonalData(text)) {
    problems.push(`${shownLabel}:${String(line)} : ${kindNames[kind]}`);
  }
  for (const line of await findSecretLines(path ?? "texte.txt", text)) {
    problems.push(`${shownLabel}:${String(line)} : secret`);
  }
  return problems;
}

const problems: string[] = [];
for (const subject of subjectsOf(process.argv.slice(2)))
  problems.push(...(await check(subject)));

if (problems.length > 0) {
  console.error(
    `Refusé : le dépôt est public.\n${problems.map((it) => `  ${it}`).join("\n")}`,
  );
  process.exitCode = 1;
}
