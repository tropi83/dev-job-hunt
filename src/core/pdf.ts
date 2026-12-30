/** What a PDF holds, as a program reads it. The lengths are in points, from the top left corner. */
export interface PdfContent {
  readonly pages: readonly {
    readonly width: number;
    readonly height: number;
  }[];
  /** The text in the order of the file, which is the one that recruiting software follows. */
  readonly text: string;
  readonly boxes: readonly {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
  }[];
  readonly fonts: readonly {
    readonly name: string | null;
    readonly isEmbedded: boolean;
    readonly isType3: boolean;
  }[];
  /** The tags, in their order. None when the PDF has no tags. */
  readonly roles: readonly string[];
  readonly hasFields: boolean;
  /** The address of each zone that can be clicked. A link on two lines has two zones. */
  readonly links: readonly string[];
}

export type ReadPdf = (bytes: Uint8Array) => Promise<PdfContent>;
