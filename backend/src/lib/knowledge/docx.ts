import mammoth from "mammoth";
import { KnowledgeProcessingError } from "./queue";

const decode = (text: string) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/**
 * Converts mammoth's simple HTML to text that keeps the structure: "# " headings,
 * "- " list items, " | " between table cells, blank lines between paragraphs.
 */
export function htmlToText(html: string): string {
  let out = "";
  let cellDepth = 0;
  let firstCell = true;
  const breakTo = (end: string) => {
    // Inside a table cell everything stays on the row's line.
    if (cellDepth > 0) {
      if (!/(\s|^)$/.test(out)) out += " ";
    } else if (out && !out.endsWith("\n\n")) out = out.trimEnd() + end;
  };

  for (const [, closing, tag = "", text] of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>|([^<]+)/gi)) {
    if (text !== undefined) {
      out += decode(text).replace(/\s+/g, " ");
      continue;
    }
    const open = !closing;
    const heading = /^h([1-6])$/.exec(tag);
    if (heading) {
      breakTo("\n\n");
      if (open && cellDepth === 0) out += `${"#".repeat(Number(heading[1]))} `;
    } else if (tag === "p" || tag === "table") {
      // A paragraph inside a list item stays next to its dash.
      if (!(open && out.endsWith("- "))) breakTo("\n\n");
    } else if (tag === "br") {
      breakTo("\n");
    } else if (tag === "li") {
      breakTo("\n");
      if (open && cellDepth === 0) out += "- ";
    } else if (tag === "ul" || tag === "ol") {
      breakTo(open ? "\n" : "\n\n");
    } else if (tag === "tr" && cellDepth === 0) {
      breakTo("\n");
      firstCell = true;
    } else if (tag === "td" || tag === "th") {
      if (open && cellDepth === 0) {
        if (!firstCell) out = `${out.trimEnd()} | `;
        firstCell = false;
      }
      cellDepth += open ? 1 : -1;
    }
  }
  return out;
}

export async function readDocx(data: Buffer): Promise<string> {
  const { value } = await mammoth
    .convertToHtml(
      { buffer: data },
      { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) }, // text only
    )
    .catch(() => {
      throw new KnowledgeProcessingError("Sira ang DOCX kaya hindi ito mabuksan.");
    });
  return htmlToText(value);
}
