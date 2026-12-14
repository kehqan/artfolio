// Reads <meta> tags and <title> from a page's HTML in one pass, without
// regular expressions that can backtrack on hostile input (the HTML comes
// from any site someone links). Each tag is cut at 4 KB.

const MAX_TAG = 4096;
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

export type PageMeta = Map<string, string>;

/** All meta tags as name/property (lower case) → content. The first one wins. */
export function readMeta(html: string): { meta: PageMeta; title: string } {
  const meta: PageMeta = new Map();
  const lower = html.toLowerCase();
  let i = 0;
  while ((i = lower.indexOf("<meta", i)) !== -1) {
    const end = lower.indexOf(">", i);
    const tag = html.slice(i + 5, end === -1 ? Math.min(html.length, i + MAX_TAG) : Math.min(end, i + MAX_TAG));
    i = end === -1 ? html.length : end + 1;
    const attrs: Record<string, string> = {};
    ATTR.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = ATTR.exec(tag))) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
    const key = (attrs.property || attrs.name || "").toLowerCase().trim();
    const content = (attrs.content || "").trim();
    if (key && content && !meta.has(key)) meta.set(key, decode(content));
  }
  let title = "";
  const t = lower.indexOf("<title");
  if (t !== -1) {
    const open = lower.indexOf(">", t);
    const close = open === -1 ? -1 : lower.indexOf("</title", open);
    if (open !== -1 && close !== -1) title = decode(html.slice(open + 1, Math.min(close, open + 1 + MAX_TAG)).trim());
  }
  return { meta, title };
}

function decode(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'", apos: "'" } as Record<string, string>)[e]);
}
