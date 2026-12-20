import { getSupabase } from "../../config/supabase";
import { DOCUMENT_MIME_TYPES, MAX_DOCUMENT_BYTES } from "./documentInput";

/**
 * Original knowledge-base files. Kept in their own private bucket, unlike the
 * public photo bucket used by uploadToSupabase.
 */
const BUCKET = process.env.SUPABASE_KNOWLEDGE_BUCKET || "knowledge-documents";

const isBucketMissing = (error: { message: string }) => /bucket not found/i.test(error.message);

async function createBucket(): Promise<void> {
  const { error } = await getSupabase().storage.createBucket(BUCKET, {
    public: false,
    fileSizeLimit: MAX_DOCUMENT_BYTES,
    allowedMimeTypes: DOCUMENT_MIME_TYPES,
  });
  // Another upload may have created it a moment ago.
  if (error && !/already exists/i.test(error.message)) {
    throw new Error(`Could not create bucket "${BUCKET}": ${error.message}`);
  }
}

/** Saves the file, creating the private bucket the first time. */
export async function saveDocumentFile(
  path: string,
  data: Buffer,
  mimeType: string,
): Promise<void> {
  // The path is the content hash, so overwriting always writes identical bytes.
  const upload = () =>
    getSupabase().storage.from(BUCKET).upload(path, data, { contentType: mimeType, upsert: true });

  let { error } = await upload();
  if (error && isBucketMissing(error)) {
    await createBucket();
    ({ error } = await upload());
  }
  if (error) throw new Error(`Knowledge file upload failed: ${error.message}`);
}

export async function readDocumentFile(path: string): Promise<Buffer> {
  const { data, error } = await getSupabase().storage.from(BUCKET).download(path);
  if (error) throw new Error(`Knowledge file download failed: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}

/** Succeeds when the file is already gone, so a failed delete can be retried. */
export async function deleteDocumentFile(path: string): Promise<void> {
  const { error } = await getSupabase().storage.from(BUCKET).remove([path]);
  if (error && !isBucketMissing(error)) {
    throw new Error(`Knowledge file delete failed: ${error.message}`);
  }
}
