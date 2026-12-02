import prisma from "../config/prisma";
import { EmbeddingService } from "./embedding.service";
import { getOrSet, hashKey, invalidatePrefix } from "../lib/cache";

export interface RetrievedChunk {
  id: string;
  title: string;
  source: string;
  content: string;
  similarity: number;
}

const CHUNK_CACHE_PREFIX = "rag:chunks:";

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, ' ');
}

export class RagService {
  /**
   * Searches the Knowledge Base using vector cosine distance.
   * Cached for 1 hour since knowledge base is static.
   */
  static async retrieveRelevantChunks(
    query: string,
    limit = 4,
  ): Promise<RetrievedChunk[]> {
    const queryEmbedding = await EmbeddingService.generateEmbedding(query);
    const vectorString = `[${queryEmbedding.join(",")}]`;
    const cacheKey = `${CHUNK_CACHE_PREFIX}${hashKey(normalizeQuery(query) + '|' + limit)}:${limit}`;

    return getOrSet(
      cacheKey,
      3600, // 1 hour TTL
      async () => {
        // Chunks of documents that are not approved yet must never be returned. The vector
        // index picks candidates before this filter runs, so without iterative_scan a large
        // unapproved document could push out every approved chunk.
        const [, results] = await prisma.$transaction([
          prisma.$executeRaw`SET LOCAL hnsw.iterative_scan = strict_order`,
          prisma.$queryRaw<RetrievedChunk[]>`
            SELECT
              id,
              title,
              source,
              content,
              1 - (embedding <=> ${vectorString}::vector) AS similarity
            FROM knowledge_chunks
            WHERE embedding IS NOT NULL
              AND (
                document_id IS NULL
                OR document_id IN (SELECT id FROM knowledge_documents WHERE status = 'active')
              )
            ORDER BY embedding <=> ${vectorString}::vector ASC
            LIMIT ${limit}
          `,
        ]);
        return results;
      },
      { jitterSec: 300 }
    );
  }

  /** Forgets cached search results. Call after the knowledge base changes. */
  static async clearChunkCache(): Promise<void> {
    await invalidatePrefix(CHUNK_CACHE_PREFIX);
  }

  /**
   * Assembles farm contextual memory for prompt enrichment.
   */
  static async buildFarmContext(cropCycleId: string, farmerId: string) {
    const cropCycle = await prisma.cropCycle.findFirst({
      where: { id: cropCycleId, farm: { farmerId } },
      include: {
        farm: true,
        observations: {
          take: 3,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!cropCycle) return null;

    const daysAfterPlanting = Math.floor(
      (Date.now() - new Date(cropCycle.plantingDate).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    return {
      farmName: cropCycle.farm.name,
      location: `${cropCycle.farm.barangay}, ${cropCycle.farm.municipality}`,
      cropType: cropCycle.cropType,
      variety: cropCycle.variety || "Unspecified Corn Variety",
      plantingDate: cropCycle.plantingDate,
      daysAfterPlanting,
      recentObservations: cropCycle.observations.map((obs) => ({
        title: obs.title,
        severity: obs.severity,
        aiDiagnosis: obs.aiDiagnosis,
        date: obs.createdAt,
      })),
    };
  }
}
