/** A text of the CV, with the path of the field it comes from. */
export interface Leaf {
  readonly text: string;
  readonly field: string;
}

export interface Box {
  readonly tag: string;
  readonly className: string;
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

export function toHtml(node: Node): string {
  if ("text" in node) return escapeHtml(node.text);
  if ("svg" in node) return node.svg;
  if ("mark" in node) return node.mark === "break" ? "<br>" : " ";
  const { tag, className, children } = node;
  return `<${tag} class="${className}">${children.map(toHtml).join("")}</${tag}>`;
}

export function leavesOf(node: Node): Leaf[] {
  if ("text" in node) return [node];
  return "children" in node ? node.children.flatMap(leavesOf) : [];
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
