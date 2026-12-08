import prisma from "../config/prisma";
import { EmbeddingService } from "./embedding.service";
import { getOrSet, hashKey, invalidatePrefix } from "../lib/cache";
import type { FarmContext } from "../lib/farmRecords";
import { clearAdviceCache } from "../lib/scanAdviceCache";

export interface RetrievedChunk {
  id: string;
  /** Set for a technician's advice on the farmer's own case; guides have none. */
  kind?: "TECHNICIAN";
  title: string;
  source: string;
  content: string;
  similarity: number;
  /** Known only for chunks made from an uploaded document. */
  pageStart?: number | null;
  pageEnd?: number | null;
  year?: number | null;
  url?: string | null;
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
    const cacheKey = `${CHUNK_CACHE_PREFIX}${hashKey(normalizeQuery(query) + '|' + limit)}:${limit}`;

    return getOrSet(
      cacheKey,
      3600, // 1 hour TTL
      async () => {
        // Only on a cache miss: a cached question needs no call to Gemini.
        const queryEmbedding = await EmbeddingService.generateEmbedding(query);
        const vectorString = `[${queryEmbedding.join(",")}]`;
        // Chunks of documents that are not approved yet must never be returned. The vector
        // index picks candidates before this filter runs, so without iterative_scan a large
        // unapproved document could push out every approved chunk.
        const [, results] = await prisma.$transaction([
          prisma.$executeRaw`SET LOCAL hnsw.iterative_scan = strict_order`,
          prisma.$queryRaw<RetrievedChunk[]>`
            WITH nearest AS (
              SELECT
                id,
                title,
                source,
                content,
                metadata,
                document_id,
                embedding <=> ${vectorString}::vector AS distance
              FROM knowledge_chunks
              WHERE embedding IS NOT NULL
                AND (
                  document_id IS NULL
                  OR document_id IN (SELECT id FROM knowledge_documents WHERE status = 'active')
                )
              ORDER BY embedding <=> ${vectorString}::vector ASC
              LIMIT ${limit}
            )
            SELECT
              n.id,
              n.title,
              n.source,
              n.content,
              1 - n.distance AS similarity,
              (n.metadata->>'pageStart')::int AS "pageStart",
              (n.metadata->>'pageEnd')::int AS "pageEnd",
              EXTRACT(YEAR FROM d.published_at)::int AS year,
              d.source_url AS url
            FROM nearest n
            LEFT JOIN knowledge_documents d ON d.id = n.document_id
            ORDER BY n.distance ASC
          `,
        ]);
        return results;
      },
      { jitterSec: 300 }
    );
  }

  /** Forgets cached search results. Call after the knowledge base changes. */
  static async clearChunkCache(): Promise<void> {
    clearAdviceCache(); // scan advice was written from the old knowledge base
    await invalidatePrefix(CHUNK_CACHE_PREFIX);
  }

  /**
   * Assembles farm contextual memory for prompt enrichment.
   */
  static async buildFarmContext(cropCycleId: string, farmerId: string): Promise<FarmContext | null> {
    const cropCycle = await prisma.cropCycle.findFirst({
      where: { id: cropCycleId, farm: { farmerId } },
      include: {
        farm: true,
        activities: {
          take: 8,
          orderBy: [{ performedAt: "desc" }, { createdAt: "desc" }],
        },
        observations: {
          take: 3,
          orderBy: { createdAt: "desc" },
          include: { plantScan: true },
        },
      },
    });

    if (!cropCycle) return null;

    // Looked up on their own: the advice may be about an older observation.
    const advice = await prisma.expertRequest.findMany({
      where: {
        observation: { cropCycleId },
        recommendation: { not: null },
        NOT: [{ recommendation: "" }, { status: "REJECTED" }],
      },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: {
        id: true,
        recommendation: true,
        resolvedAt: true,
        updatedAt: true,
        observation: {
          select: { title: true, plantScan: { select: { correctedDiagnosis: true } } },
        },
      },
    });

    const daysAfterPlanting = Math.floor(
      (Date.now() - new Date(cropCycle.plantingDate).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    return {
      location: `${cropCycle.farm.barangay}, ${cropCycle.farm.municipality}`,
      variety: cropCycle.variety || "Unspecified Corn Variety",
      daysAfterPlanting,
      activities: cropCycle.activities.map((a) => ({
        type: a.activityType,
        description: a.description,
        performedAt: a.performedAt,
      })),
      observations: cropCycle.observations.map((obs) => ({
        title: obs.title,
        severity: obs.severity,
        aiDiagnosis: obs.aiDiagnosis,
        date: obs.createdAt,
        review: obs.plantScan?.reviewStatus
          ? {
              status: obs.plantScan.reviewStatus,
              aiSaid: obs.plantScan.diagnosis,
              correctedDiagnosis: obs.plantScan.correctedDiagnosis,
              note: obs.plantScan.reviewNote,
            }
          : null,
      })),
      technicianAdvice: advice
        .filter((a) => a.recommendation?.trim())
        .map((a) => ({
          id: a.id,
          about: a.observation.plantScan?.correctedDiagnosis ?? a.observation.title,
          text: a.recommendation!,
          date: a.resolvedAt ?? a.updatedAt,
        })),
    };
  }
}
