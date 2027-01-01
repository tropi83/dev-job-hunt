/** A line of text on the page, in points, from the top left corner of the page. */
export interface TextBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** The size of its letters. */
  readonly size: number;
  /** Whether it is running text, rather than a title or a label. */
  readonly running: boolean;
}

/** A page that is open. Nothing of what it asks for leaves the machine. */
export interface Sheet {
  readonly measure: (scale: number) => Promise<readonly TextBox[]>;
  /** The bytes of a PDF. */
  readonly print: (scale: number) => Promise<Uint8Array>;
  /** Closing the browser does it too. */
  readonly close: () => Promise<void>;
}

export interface Browser {
  readonly version: string;
  readonly open: (html: string) => Promise<Sheet>;
  readonly close: () => Promise<void>;
}

/** Gives null when the browser is not installed. */
export type OpenBrowser = () => Promise<Browser | null>;
