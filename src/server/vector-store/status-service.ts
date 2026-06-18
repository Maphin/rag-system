import { QdrantClient } from "@qdrant/js-client-rest";
import { ragConfig } from "@/server/config";
import { query } from "@/server/db";
import {
  countChunksNeedingQdrantSync,
  getChunksNeedingQdrantSync,
  markChunksQdrantSynced,
} from "@/server/documents/repository";
import { QdrantVectorStore } from "./qdrant-store";

export type VectorStoreStatus = {
  activeBackend: "pgvector" | "qdrant";
  qdrantEnabled: boolean;
  qdrantCollection: string;
  qdrantUrl: string;
  embeddingModel: string;
  embeddingDimension: number;
  postgres: {
    embeddedChunkCount: number;
    qdrantSyncedCount: number;
    qdrantPendingCount: number;
  };
  qdrant:
    | {
        reachable: true;
        pointsCount: number;
        collectionExists: boolean;
      }
    | {
        reachable: false;
        errorMessage: string;
      };
};

export async function getVectorStoreStatus(): Promise<VectorStoreStatus> {
  const [embeddedChunks, syncedChunks, pendingChunks] = await Promise.all([
    countSql(
      "SELECT COUNT(*)::text AS count FROM document_chunks WHERE embedding IS NOT NULL",
    ),
    countSql(
      "SELECT COUNT(*)::text AS count FROM document_chunks WHERE qdrant_synced = true",
    ),
    countChunksNeedingQdrantSync(),
  ]);

  const status: VectorStoreStatus = {
    activeBackend: ragConfig.vectorBackend,
    qdrantEnabled: ragConfig.qdrantEnabled,
    qdrantCollection: ragConfig.qdrantCollection,
    qdrantUrl: ragConfig.qdrantUrl,
    embeddingModel: ragConfig.embeddingModel,
    embeddingDimension: ragConfig.embeddingDimension,
    postgres: {
      embeddedChunkCount: embeddedChunks,
      qdrantSyncedCount: syncedChunks,
      qdrantPendingCount: pendingChunks,
    },
    qdrant: { reachable: false, errorMessage: "not queried" },
  };

  if (!ragConfig.qdrantEnabled) {
    status.qdrant = {
      reachable: false,
      errorMessage: "QDRANT_ENABLED is false (and VECTOR_BACKEND != qdrant).",
    };
    return status;
  }

  try {
    const client = new QdrantClient({
      url: ragConfig.qdrantUrl,
      apiKey: ragConfig.qdrantApiKey,
    });
    const exists = await client.collectionExists(ragConfig.qdrantCollection);
    let pointsCount = 0;
    if (exists.exists) {
      const count = await client.count(ragConfig.qdrantCollection, {
        exact: true,
      });
      pointsCount = Number(count.count) || 0;
    }
    status.qdrant = {
      reachable: true,
      pointsCount,
      collectionExists: Boolean(exists.exists),
    };
  } catch (error) {
    status.qdrant = {
      reachable: false,
      errorMessage:
        error instanceof Error ? error.message : "unknown Qdrant error",
    };
  }

  return status;
}

export type SyncReport = {
  syncedChunks: number;
  failedBatches: number;
  remainingPending: number;
};

const SYNC_BATCH_SIZE = 100;

export async function reconcileQdrant(input?: {
  documentId?: string;
}): Promise<SyncReport> {
  if (!ragConfig.qdrantEnabled) {
    throw new Error(
      "Qdrant is not enabled. Set QDRANT_ENABLED=true or VECTOR_BACKEND=qdrant.",
    );
  }

  const store = new QdrantVectorStore();
  await store.ensureCollection();

  let synced = 0;
  let failedBatches = 0;

  while (true) {
    const batch = await getChunksNeedingQdrantSync({
      documentId: input?.documentId,
      limit: SYNC_BATCH_SIZE,
    });
    if (batch.length === 0) break;

    try {
      await store.upsert(
        batch.map((chunk) => ({
          id: chunk.id,
          vector: chunk.embedding,
          payload: {
            documentId: chunk.documentId,
            sourceType: chunk.sourceType,
            language: chunk.language,
            embeddingModel: chunk.embeddingModel,
          },
        })),
      );
      await markChunksQdrantSynced(batch.map((chunk) => chunk.id));
      synced += batch.length;
    } catch (error) {
      failedBatches += 1;
      throw error instanceof Error
        ? error
        : new Error("Qdrant batch upsert failed");
    } finally {
      if (batch.length < SYNC_BATCH_SIZE) break;
    }
  }

  return {
    syncedChunks: synced,
    failedBatches,
    remainingPending: await countChunksNeedingQdrantSync(),
  };
}

async function countSql(sql: string): Promise<number> {
  const result = await query<{ count: string }>(sql);
  return Number.parseInt(result.rows[0]?.count ?? "0", 10);
}
