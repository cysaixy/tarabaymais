import { GoogleGenAI } from "@google/genai";
import prisma from "../config/prisma";
import dotenv from "dotenv";
dotenv.config();

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY_RAG || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured");
  }
  return new GoogleGenAI({ apiKey });
}

/** Stored chunks and search queries must use the same model and size (vector(768) column). */
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

export class EmbeddingService {
  static async generateEmbedding(text: string): Promise<number[]> {
    const ai = getAiClient();
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const embedding = response.embeddings?.[0];

    if (!embedding?.values) {
      throw new Error("Failed to generate embedding values from Google GenAI");
    }

    return embedding.values;
  }

  /** Embeds several texts (up to 100) in one request. Returns one vector per text, in order. */
  static async generateEmbeddings(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    const response = await getAiClient().models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        ...(signal && { abortSignal: signal }),
      },
    });
    const vectors = (response.embeddings ?? []).map((e) => e.values ?? []);
    if (vectors.length !== texts.length || vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error("Gemini returned an incomplete set of embeddings");
    }
    return vectors;
  }

  /**
   * Embeds and ingests official agricultural guidance chunks into the database.
   */
  static async ingestDocumentChunk(data: {
    title: string;
    source: string;
    category: string;
    content: string;
  }): Promise<void> {
    const { title, source, category, content } = data;
    const embedding = await this.generateEmbedding(`${title}:${content}`);
    const vectorString = `[${embedding.join(",")}]`;

    await prisma.$executeRaw`
    INSERT INTO knowledge_chunks (id, title, source, category, content, embedding, created_at)
    VALUES (
        gen_random_uuid()::varchar(64),
        ${title},
        ${source},
        ${category},
        ${content},
        ${vectorString}::vector,
        NOW()
    );
    `;
  }
}
