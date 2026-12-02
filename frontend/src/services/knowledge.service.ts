import { api } from "../lib/api";

/**
 * Documents that Maisy may use in her answers.
 * Endpoints: /api/v1/admin/knowledge/documents (role: OFFICER)
 */
export type KnowledgeStatus = "PENDING" | "PROCESSING" | "REVIEW" | "ACTIVE" | "FAILED";
export type KnowledgeStage = "EXTRACTING" | "CLEANING" | "ENRICHING" | "EMBEDDING";
export type KnowledgeDocType = "GUIDE" | "ADVISORY" | "RESEARCH" | "POLICY" | "OTHER";

export interface KnowledgeDocument {
  id: string;
  title: string;
  sourceAgency: string;
  docType: KnowledgeDocType;
  sourceUrl: string | null;
  /** YYYY-MM-DD */
  publishedAt: string | null;
  fileName: string;
  fileSize: number;
  status: KnowledgeStatus;
  stage: KnowledgeStage | null;
  error: string | null;
  createdAt: string;
  uploadedBy: { id: string; name: string };
  chunkCount: number;
}

export interface KnowledgeChunk {
  id: string;
  chunkIndex: number;
  title: string;
  section: string | null;
  content: string;
  metadata: {
    cropStages?: string[];
    pests?: string[];
    diseases?: string[];
    pageStart?: number | null;
    pageEnd?: number | null;
  } | null;
}

export interface NewKnowledgeDocument {
  file: File;
  title: string;
  sourceAgency: string;
  docType: KnowledgeDocType;
  publishedAt: string;
  sourceUrl: string;
}

const BASE = "/admin/knowledge/documents";
type DocumentBody = { data: { document: KnowledgeDocument } };

export const getKnowledgeDocuments = async (): Promise<KnowledgeDocument[]> => {
  const { data } = await api.get<{ data: { documents: KnowledgeDocument[] } }>(BASE);
  return data.data.documents;
};

export const uploadKnowledgeDocument = async (
  { file, ...fields }: NewKnowledgeDocument,
  onProgress?: (percent: number) => void,
): Promise<KnowledgeDocument> => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("file", file);
  const { data } = await api.post<DocumentBody>(BASE, form, {
    onUploadProgress: ({ loaded, total }) => {
      if (total) onProgress?.(Math.round((loaded / total) * 100));
    },
  });
  return data.data.document;
};

export const getKnowledgeChunks = async (
  id: string,
  page: number,
): Promise<{ chunks: KnowledgeChunk[]; total: number }> => {
  const { data } = await api.get<{ data: { chunks: KnowledgeChunk[]; total: number } }>(
    `${BASE}/${id}/chunks`,
    { params: { page, pageSize: 20 } },
  );
  return data.data;
};

export const approveKnowledgeDocument = async (id: string): Promise<void> => {
  await api.post(`${BASE}/${id}/approve`);
};

export const rejectKnowledgeDocument = async (id: string, reason: string): Promise<void> => {
  await api.post(`${BASE}/${id}/reject`, { reason });
};

export const reprocessKnowledgeDocument = async (id: string): Promise<void> => {
  await api.post(`${BASE}/${id}/reprocess`);
};

export const deleteKnowledgeDocument = async (id: string): Promise<void> => {
  await api.delete(`${BASE}/${id}`);
};
