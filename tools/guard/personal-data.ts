export type Kind = "email" | "phone" | "machine-path";

/** Where personal data was found. The value itself is left out: a log is public in CI. */
export interface Finding {
  readonly line: number;
  readonly kind: Kind;
}

// Each pattern starts with a look-behind, so that a very long word is only read once.
const patterns: readonly {
  kind: Kind;
  pattern: RegExp;
  isAllowed?: (match: string) => boolean;
}[] = [
  {
    kind: "email",
    pattern:
      /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu,
    isAllowed: isInventedOrRobotEmail,
  },
  {
    kind: "phone",
    pattern:
      /(?<![\p{L}\p{N}+/=.-])0[1-9](?:[ .\u00a0\u202f-]?\d{2}){4}(?![\p{L}\p{N}])/gu,
  },
  {
    kind: "phone",
    pattern:
      /(?<![\p{L}\p{N}+/=.-])\+[1-9](?:[ .\u00a0\u202f-]?\d){7,14}(?![\p{L}\p{N}])/gu,
  },
  {
    kind: "machine-path",
    pattern:
      /(?:[A-Za-z]:[\\/]+[Uu]sers|\/Users|(?<![\p{L}\p{N}.])\/home)[\\/]+(?<name>[\p{L}\p{N}][\p{L}\p{N}._-]*)/gu,
    isAllowed: isInventedOrRobotHome,
  },
];

export function findPersonalData(text: string): Finding[] {
  return text
    .split("\n")
    .flatMap((content, index) =>
      kindsIn(content).map((kind): Finding => ({ line: index + 1, kind })),
    );
}

function kindsIn(text: string): Kind[] {
  const kinds = patterns
    .filter(({ pattern, isAllowed }) =>
      [...text.matchAll(pattern)].some(
        ([match]) => isAllowed?.(match) !== true,
      ),
    )
    .map(({ kind }) => kind);
  return [...new Set(kinds)];
}

/** RFC 2606 keeps these domains for examples: nobody receives an email there. */
function isInventedOrRobotEmail(email: string): boolean {
  return (
    /[@.](?:example\.(?:com|net|org)|example|invalid|test)$/iu.test(email) ||
    /@users\.noreply\.github\.com$/iu.test(email) ||
    ["git@github.com", "noreply@github.com", "noreply@anthropic.com"].includes(
      email.toLowerCase(),
    )
  );
}

function isInventedOrRobotHome(path: string): boolean {
  return /[\\/](?:exemple|example|runner|runneradmin)$/iu.test(path);
}

/** Files that hold secrets, somebody's documents or somebody's design by nature, whatever is written in them. */
export function isForbiddenFile(path: string): boolean {
  const name = path.split("/").at(-1) ?? path;
  return (
    (/^\.env(?:\.|$)/iu.test(name) && name !== ".env.example") ||
    /\.(?:pdf|docx?|odt|rtf|ai|eps|psd|pem|key|p12|pfx|sqlite|db)$/iu.test(name)
  );
}
