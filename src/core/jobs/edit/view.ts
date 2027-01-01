import type {
  EditorWords,
  Opening,
  ShownProblem,
  View,
} from "../../cv/edit/view.ts";
import type { Text } from "../../cv/format.ts";
import type { Part } from "./compare.ts";
import type { ShownSkills } from "./skills.ts";

/** What the page of an application shows after each call. `cv` is the one that the sheet shows. */
export interface ApplicationView extends View {
  readonly skills: ShownSkills;
  /** The parts that are not the same in the CV. In one that is moved, only the order changed. */
  readonly differs: readonly {
    readonly what: Part;
    readonly isMoved: boolean;
  }[];
  /** Each text of the sheet that is not the one of the CV, or null when the CV has none. */
  readonly changed: readonly {
    readonly field: string;
    readonly before: Text | null;
  }[];
  /** What the CV holds and not the sheet, by its field in the CV. */
  readonly left: readonly { readonly field: string; readonly text: string }[];
  /** The field in the CV of each text of the sheet that has another one there. */
  readonly places: Readonly<Record<string, string>>;
  /** What is wrong with the file of the CV, whose last right version is shown. */
  readonly cvProblem: string | null;
  /** Whether it was exported, and not sent yet. */
  readonly canSend: boolean;
  /** The date when it was sent, if it is its last step. */
  readonly sentOn: string | null;
}

/** What the page receives once, when it opens. */
export interface ApplicationOpening
  extends
    ApplicationView,
    Pick<
      Opening,
      | "html"
      | "plainKeys"
      | "scales"
      | "itemFields"
      | "panelFields"
      | "contactTypes"
      | "sectionTypes"
    > {
  /** The name of its CV. */
  readonly cvName: string;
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
  /** Says that a change is not one of the CV. */
  readonly ofApplication: string;
  readonly differs: string;
  readonly restore: string;
  readonly changing: Readonly<Record<Part, string>>;
  /** Said before the text of the CV. */
  readonly inYourCv: string;
  readonly showMarks: string;
  readonly nextChange: string;
  /** Said of a part that holds the same things in another order. */
  readonly onlyMoved: string;
  readonly leftOut: string;
  readonly putBack: string;
  readonly skills: string;
  readonly unknownSkills: string;
  readonly keepSkill: string;
  readonly shareSkill: string;
  /** Said of what the CV does not hold. */
  readonly notInCv: string;
  readonly leaveGroup: string;
  readonly addSkill: string;
  readonly addGroup: string;
  readonly groupName: string;
  readonly firstSkill: string;
  readonly send: string;
  readonly sendNote: string;
  readonly sentOn: string;
  readonly copy: string;
  readonly copied: string;
  readonly notCopied: string;
  readonly openOffer: string;
  readonly noOffer: string;
}
