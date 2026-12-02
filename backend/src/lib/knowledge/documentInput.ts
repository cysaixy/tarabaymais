import { z } from "zod";
import { ApiError } from "../../utils/ApiError";

/** Checks for an uploaded knowledge-base document: its form fields and its file. */

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

export const KNOWLEDGE_DOC_TYPES = ["GUIDE", "ADVISORY", "RESEARCH", "POLICY", "OTHER"] as const;

// ── Form fields ───────────────────────────────────────────────────────────────

/** Multipart forms send "" for optional fields that were left blank. */
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const documentFieldsSchema = z.object({
  title: z
    .string("Ilagay ang pamagat.")
    .trim()
    .min(3, "Ilagay ang pamagat (hindi bababa sa 3 letra).")
    .max(255, "Masyadong mahaba ang pamagat."),
  sourceAgency: z
    .string("Ilagay ang ahensyang pinagmulan.")
    .trim()
    .min(2, "Ilagay ang ahensyang pinagmulan.")
    .max(255, "Masyadong mahaba ang pangalan ng ahensya."),
  docType: z.enum(KNOWLEDGE_DOC_TYPES, "Pumili ng uri ng dokumento."),
  publishedAt: z.preprocess(
    blankToUndefined,
    z.iso
      .date("Mali ang petsa. Gamitin ang anyong 2026-12-31.")
      .transform((day) => new Date(`${day}T00:00:00.000Z`))
      .optional(),
  ),
  // http(s) only: this is shown as a link, so "javascript:" must never get in.
  sourceUrl: z.preprocess(
    blankToUndefined,
    z
      .url({ protocol: /^https?$/, error: "Mali ang link. Dapat itong magsimula sa https://" })
      .max(500, "Masyadong mahaba ang link.")
      .optional(),
  ),
});

// ── File ──────────────────────────────────────────────────────────────────────

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

interface FileType {
  mimeType: string;
  /** MIME types a browser may declare for this extension. */
  declared: string[];
  matches: (data: Buffer) => boolean;
}

const isUtf8Text = (data: Buffer): boolean => {
  if (data.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(data);
    return true;
  } catch {
    return false;
  }
};

// A Map, so a name like "x.constructor" can't match a built-in object property.
const FILE_TYPES = new Map<string, FileType>([
  ["pdf", {
    mimeType: "application/pdf",
    declared: ["application/pdf"],
    matches: (data) => data.subarray(0, 1024).includes("%PDF-"),
  }],
  ["docx", {
    mimeType: DOCX_MIME,
    declared: [DOCX_MIME],
    // A .docx is a zip with a "word/" folder; this also rejects .xlsx, .pptx and plain zips.
    matches: (data) =>
      data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && data.includes("word/"),
  }],
  ["txt", { mimeType: "text/plain", declared: ["text/plain"], matches: isUtf8Text }],
  ["md", {
    mimeType: "text/markdown",
    declared: ["text/markdown", "text/x-markdown", "text/plain"],
    matches: isUtf8Text,
  }],
]);

export const DOCUMENT_MIME_TYPES = [...FILE_TYPES.values()].map((t) => t.mimeType);

const unsupportedType = () =>
  new ApiError(415, "PDF, DOCX, TXT, o MD lamang ang puwedeng i-upload.", {
    code: "UNSUPPORTED_FILE_TYPE",
  });

function extensionOf(fileName: string): string {
  return /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1]?.toLowerCase() ?? "";
}

/** First check, before the file is read: the name and declared type must be allowed. */
export function assertAllowedType(fileName: string, declaredMime: string): void {
  const type = FILE_TYPES.get(extensionOf(fileName));
  // Browsers and curl send octet-stream when they don't know the type (often .md
  // and .docx); identifyDocument then decides from the content.
  if (!type || ![...type.declared, "application/octet-stream"].includes(declaredMime.toLowerCase())) {
    throw unsupportedType();
  }
}

/** Second check: the content must really be what the extension says. */
export function identifyDocument(
  fileName: string,
  data: Buffer,
): { extension: string; mimeType: string } {
  const extension = extensionOf(fileName);
  const type = FILE_TYPES.get(extension);
  if (!type) throw unsupportedType();
  if (data.length === 0) throw ApiError.badRequest("Walang laman ang dokumento.");
  if (!type.matches(data)) {
    throw new ApiError(
      415,
      extension === "txt" || extension === "md"
        ? "Hindi mabasa ang teksto. I-save ang dokumento bilang UTF-8 at subukan muli."
        : `Hindi ito tunay na ${extension.toUpperCase()}, o sira ang dokumento.`,
      { code: "FILE_CONTENT_MISMATCH" },
    );
  }
  return { extension, mimeType: type.mimeType };
}
