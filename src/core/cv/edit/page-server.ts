/** What the page may ask, by name. Each one receives what was sent, and gives null to refuse it. */
export type Calls = Readonly<
  Record<string, (body: unknown) => Promise<object | null>>
>;

export interface PageServer {
  /** With a secret after `#`, without which nothing is answered. */
  readonly address: string;
  readonly close: () => Promise<void>;
}

/** Shows the page of a folder to this machine only, and answers its calls. */
export type ServePage = (page: {
  readonly folder: string;
  readonly calls: Calls;
  /** The file that the address opens, `index.html` without it. */
  readonly first?: string;
}) => Promise<PageServer>;
