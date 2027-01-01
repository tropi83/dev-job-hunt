import type { CvStore } from "../cv/load-cv.ts";
import { fail, succeed, type Result } from "../result.ts";

export interface SkillSource {
  /** The folder of the skills that the tool brings. */
  readonly skills: string;
  /** What a shell runs to start the tool, before the name of a command. */
  readonly toolCommand: string;
}

/**
 * Writes the skills where Claude Code looks for them when it is opened in the data folder, and gives
 * the path of their folder. They replace those of an older version.
 */
export async function installSkills(
  { skills, toolCommand }: SkillSource,
  { disk, paths }: CvStore,
): Promise<Result<string, { readonly name: "output-locked" }>> {
  const files = await disk.readFolder(skills);
  if (files === null) throw new Error("The tool has no skills.");
  for (const [file, content] of files) {
    const text = new TextDecoder()
      .decode(content)
      .replaceAll("{{tool}}", () => toolCommand);
    if (!(await disk.replaceFile(paths.skill(file), text))) {
      return fail({ name: "output-locked" });
    }
  }
  return succeed(paths.skills);
}
