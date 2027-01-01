import { guardWordsFile } from "../../src/core/guard-words.ts";
import { guardMessages } from "../messages.ts";
import { findPersonalData, isForbiddenFile } from "./personal-data.ts";
import { findSecretLines } from "./secrets.ts";
import {
  messageSubjects,
  repositorySubjects,
  stagedSubjects,
  type Subject,
} from "./subjects.ts";
import { findWordLines, readWordList } from "./words.ts";

function subjectsOf([mode, messageFile]: readonly string[]): Subject[] {
  if (mode === "staged") return stagedSubjects();
  if (mode === "repository") return repositorySubjects();
  if (mode === "message" && messageFile !== undefined)
    return messageSubjects(messageFile);
  throw new Error(guardMessages.usage);
}

/** What is wrong with a subject, one sentence each. No sentence ever holds the value found. */
async function check(
  { label, path, content }: Subject,
  words: readonly string[],
): Promise<string[]> {
  const inName = path === null ? [] : personalData(path, words);
  const shownLabel = inName.length === 0 ? label : guardMessages.hiddenName;
  const problems = inName.map(
    ({ what }) => `${shownLabel}: ${guardMessages.inFileName(what)}`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel}: ${guardMessages.forbiddenFile}`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  const secrets = await findSecretLines(path ?? "text.txt", text);
  const inText = [
    ...personalData(text, words),
    ...secrets.map((line) => ({ line, what: guardMessages.secret })),
  ];
  return [
    ...problems,
    ...inText.map(({ line, what }) => `${shownLabel}:${String(line)}: ${what}`),
  ];
}

function personalData(
  text: string,
  words: readonly string[],
): { line: number; what: string }[] {
  return [
    ...findPersonalData(text).map(({ line, kind }) => ({
      line,
      what: guardMessages.kinds[kind],
    })),
    ...findWordLines(text, words).map((line) => ({
      line,
      what: guardMessages.word,
    })),
  ];
}

const subjects = subjectsOf(process.argv.slice(2));
const { path: listPath, words } = await readWordList();
const problems: string[] = [];
// Nobody has a list in CI, where the logs are public.
if ((process.env["CI"] ?? "") === "") {
  if (words === null) problems.push(guardMessages.noList(listPath));
  else if (words.length === 0)
    console.error(guardMessages.emptyList(guardWordsFile));
}
for (const subject of subjects)
  problems.push(...(await check(subject, words ?? [])));

if (problems.length > 0) {
  console.error(
    [guardMessages.refused, ...problems.map((it) => `  ${it}`)].join("\n"),
  );
  process.exitCode = 1;
}
