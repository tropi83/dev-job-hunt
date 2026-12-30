import { posix } from "node:path";
import { repositorySubjects } from "../guard/subjects.ts";
import { languageMessages } from "../messages.ts";
import { findAccentedLines } from "./accents.ts";

const places = repositorySubjects().flatMap(({ label, path, content }) => {
  const nameIsRefused = path !== null && findAccentedLines(path).length > 0;
  const shownLabel = nameIsRefused
    ? languageMessages.fileName(posix.dirname(path))
    : label;
  // Binary: there is no line to read.
  const lines = content.includes(0)
    ? []
    : findAccentedLines(content.toString("utf8"), path);
  return [
    ...(nameIsRefused ? [shownLabel] : []),
    ...lines.map((line) => `${shownLabel}:${String(line)}`),
  ];
});

if (places.length > 0) {
  console.error(
    [languageMessages.refused, ...places.map((it) => `  ${it}`)].join("\n"),
  );
  process.exitCode = 1;
}
