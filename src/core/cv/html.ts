/** A text of the CV, with the path of the field it comes from. */
export interface Leaf {
  readonly text: string;
  readonly field: string;
}

export interface Box {
  readonly tag: string;
  readonly className: string;
  /** Where it leads, for a link. */
  readonly href?: string;
  readonly children: readonly Node[];
}

/** A page is a tree: its HTML and its text are two readings of it, so they cannot differ. */
export type Node =
  Box | Leaf | { readonly svg: string } | { readonly mark: "break" | "space" };

export function box(
  tag: string,
  className: string,
  children: readonly Node[],
): Box {
  return { tag, className, children };
}

export function link(href: string, children: readonly Node[]): Box {
  return { ...box("a", "cv-link", children), href };
}

export function toHtml(node: Node): string {
  if ("text" in node) return escapeHtml(node.text);
  if ("svg" in node) return node.svg;
  if ("mark" in node) return node.mark === "break" ? "<br>" : " ";
  const { tag, className, href, children } = node;
  const target = href === undefined ? "" : ` href="${escapeHtml(href)}"`;
  return `<${tag} class="${className}"${target}>${children.map(toHtml).join("")}</${tag}>`;
}

export function leavesOf(node: Node): Leaf[] {
  if ("text" in node) return [node];
  return "children" in node ? node.children.flatMap(leavesOf) : [];
}

export function addressesOf(node: Node): string[] {
  if (!("children" in node)) return [];
  const own = node.href === undefined ? [] : [node.href];
  return [...own, ...node.children.flatMap(addressesOf)];
}

export function countTags(node: Node, tag: string): number {
  if (!("children" in node)) return 0;
  return node.children.reduce(
    (count, child) => count + countTags(child, tag),
    node.tag === tag ? 1 : 0,
  );
}

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/gu, (it) => entities[it] ?? it);
}
