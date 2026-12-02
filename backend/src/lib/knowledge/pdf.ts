import path from "path";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { KnowledgeProcessingError } from "./queue";

/** One piece of text on a page, as reported by pdf.js. y grows upwards. */
export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Rebuilds readable text from positioned pieces: wide gaps on a line become
 * " | " (table columns), larger gaps between lines become a blank line.
 */
export function layoutText(items: PdfTextItem[]): string {
  interface Line {
    text: string;
    y: number;
    height: number;
    endX: number;
  }
  const lines: Line[] = [];

  for (const item of items) {
    if (!item.str.trim()) continue; // gaps are measured from positions instead
    const line = lines.at(-1);
    const height = item.height || line?.height || 10;
    const sameLine =
      line &&
      Math.abs(line.y - item.y) < Math.max(line.height, height) * 0.5 &&
      item.x > line.endX - height;
    if (!sameLine) {
      lines.push({ text: item.str, y: item.y, height, endX: item.x + item.width });
      continue;
    }
    const gap = item.x - line.endX;
    const spaced = /\s$/.test(line.text) || /^\s/.test(item.str);
    if (gap > line.height * 1.5) line.text = `${line.text.trimEnd()} | ${item.str.trimStart()}`;
    else line.text += gap > line.height * 0.15 && !spaced ? ` ${item.str}` : item.str;
    line.endX = item.x + item.width;
    line.height = Math.max(line.height, height);
  }

  const gaps = lines
    .slice(1)
    .map((line, i) => lines[i]!.y - line.y)
    .filter((gap) => gap > 0)
    .sort((a, b) => a - b);
  const usualGap = gaps[Math.floor((gaps.length - 1) / 2)] ?? Infinity;

  return lines
    .map((line, i) => {
      const gap = i > 0 ? lines[i - 1]!.y - line.y : 0;
      return (gap > usualGap * 1.4 ? "\n" : "") + line.text.replace(/\s+/g, " ").trim();
    })
    .join("\n");
}

/** Long side of a rendered page. Enough for small print without huge requests. */
const RENDER_SIZE_PX = 2000;

const letServerBreathe = () => new Promise((resolve) => setImmediate(resolve));

export class PdfFile {
  private constructor(private readonly document: PDFDocumentProxy) {}

  static async open(data: Buffer): Promise<PdfFile> {
    const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const assets = path.dirname(require.resolve("pdfjs-dist/package.json")).replace(/\\/g, "/");
    try {
      const document = await getDocument({
        data: new Uint8Array(data), // a copy: pdf.js takes over the memory
        verbosity: VerbosityLevel.ERRORS,
        useSystemFonts: false,
        standardFontDataUrl: `${assets}/standard_fonts/`,
        cMapUrl: `${assets}/cmaps/`,
        wasmUrl: `${assets}/wasm/`, // decoders for compressed scans
      }).promise;
      return new PdfFile(document);
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "PasswordException") {
        throw new KnowledgeProcessingError("May password ang PDF. Alisin muna ang password at i-upload muli.");
      }
      if (name === "InvalidPDFException") {
        throw new KnowledgeProcessingError("Sira ang PDF kaya hindi ito mabuksan.");
      }
      throw error;
    }
  }

  get pageCount(): number {
    return this.document.numPages;
  }

  async pageText(pageNumber: number): Promise<string> {
    await letServerBreathe();
    const page = await this.document.getPage(pageNumber);
    const { items } = await page.getTextContent();
    page.cleanup();
    return layoutText(
      items.flatMap((item) =>
        "str" in item
          ? [{ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }]
          : [],
      ),
    );
  }

  /** Page as a JPEG, for pages whose text is only a picture. */
  async pageImage(pageNumber: number): Promise<Buffer> {
    await letServerBreathe();
    const { createCanvas } = await import("@napi-rs/canvas");
    const page = await this.document.getPage(pageNumber);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: RENDER_SIZE_PX / Math.max(size.width, size.height) });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({
      // pdf.js is typed for browsers; @napi-rs/canvas is the canvas it uses in Node.
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
      background: "white",
    }).promise;
    page.cleanup();
    return canvas.encode("jpeg", 85);
  }

  async close(): Promise<void> {
    await this.document.loadingTask.destroy();
  }
}
