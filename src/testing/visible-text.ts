/** What a person would read in a page, without its head, its tags, its drawings nor its spaces. */
export function visibleText(html: string): string {
  return html
    .replace(/^[\s\S]*<body>/u, "")
    .replace(/<svg[\s\S]*?<\/svg>/gu, "")
    .replace(/<[^>]*>/gu, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s/gu, "");
}
