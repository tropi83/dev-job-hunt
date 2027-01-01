import type {
  EditorWords,
  Opening,
  ShownProblem,
  View,
} from "../../cv/edit/view.ts";
import type { Changing } from "./change-application.ts";
import type { ShownSkills } from "./skills.ts";

/** What the page of an application shows after each call. `cv` is the one that the sheet shows. */
export interface ApplicationView extends View {
  readonly skills: ShownSkills;
  /** What is not the same in the CV. */
  readonly differs: readonly Changing[];
  /** What is wrong with the file of the CV, whose last right version is shown. */
  readonly cvProblem: string | null;
  /** Whether it was exported, and not sent yet. */
  readonly canSend: boolean;
  /** The date when it was sent, if it is its last step. */
  readonly sentOn: string | null;
}

/** What the page receives once, when it opens. */
export interface ApplicationOpening
  extends ApplicationView, Pick<Opening, "html" | "plainKeys" | "scales"> {
  /** The fields of the sheet that can be written. */
  readonly writable: readonly string[];
  readonly offer: {
    readonly company: string;
    readonly title: string;
    readonly url: string | null;
    /** Null without the file of the offer. It comes from a site: it is only ever shown as text. */
    readonly text: string | null;
  };
  readonly words: ApplicationWords;
}

export interface LetterView extends Pick<
  View,
  "accepted" | "revision" | "canUndo" | "canRedo"
> {
  readonly text: string;
  /** Null when all is in the file. */
  readonly problem: ShownProblem | null;
  readonly length: { readonly isRight: boolean; readonly message: string };
}

/** The texts of the page of an application, with those that it shares with the one of a CV. */
export interface ApplicationWords extends EditorWords {
  /** The tabs. */
  readonly cvTab: string;
  readonly letterTab: string;
  readonly offerTab: string;
  readonly yourCv: string;
  readonly openCv: string;
  /** Said of a text that the application cannot change. */
  readonly ofCv: string;
  readonly differs: string;
  readonly restore: string;
  readonly changing: Readonly<Record<Changing, string>>;
  readonly skills: string;
  readonly unknownSkills: string;
  readonly leftSkills: string;
  readonly leaveGroup: string;
  readonly send: string;
  readonly sendNote: string;
  readonly sentOn: string;
  readonly copy: string;
  readonly copied: string;
  readonly notCopied: string;
  readonly openOffer: string;
  readonly noOffer: string;
}
