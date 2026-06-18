import { QdrantClient } from "@qdrant/js-client-rest";
import { ragConfig } from "@/server/config";
import { query } from "@/server/db";

export type StorageSnapshot = {
  pgvector: {
    tableBytes: number;
    indexBytes: number;
    totalBytes: number;
    embeddedChunks: number;
  };
  qdrant: {
    reachable: boolean;
    diskBytes: number | null;
    pointsCount: number | null;
    error?: string;
  };
};

export async function captureStorageSnapshot(
  collectionName: string = ragConfig.qdrantCollection,
): Promise<StorageSnapshot> {
  const pgSnapshot = await readPgvectorSizes();
  const qdrantSnapshot = await readQdrantSize(collectionName);
  return { pgvector: pgSnapshot, qdrant: qdrantSnapshot };
}

export function snapshotToSizeMb(
  snapshot: StorageSnapshot,
  backend: "pgvector" | "qdrant",
): number | null {
  if (backend === "pgvector") {
    return bytesToMb(snapshot.pgvector.totalBytes);
  }
  if (snapshot.qdrant.reachable && snapshot.qdrant.diskBytes !== null) {
    return bytesToMb(snapshot.qdrant.diskBytes);
  }
  return null;
}

async function readPgvectorSizes() {
  const result = await query<{
    table_bytes: string | number;
    index_bytes: string | number;
    total_bytes: string | number;
    embedded_chunks: string | number;
  }>(
    `
      SELECT
        pg_relation_size('document_chunks') AS table_bytes,
        pg_indexes_size('document_chunks') AS index_bytes,
        pg_total_relation_size('document_chunks') AS total_bytes,
        COUNT(*) FILTER (WHERE embedding IS NOT NULL) AS embedded_chunks
      FROM document_chunks
    `,
  );
  const row = result.rows[0];
  return {
    tableBytes: Number(row.table_bytes),
    indexBytes: Number(row.index_bytes),
    totalBytes: Number(row.total_bytes),
    embeddedChunks: Number(row.embedded_chunks),
  };
}

async function readQdrantSize(collectionName: string) {
  if (!ragConfig.qdrantEnabled) {
    return {
      reachable: false,
      diskBytes: null,
      pointsCount: null,
      error: "Qdrant disabled (QDRANT_ENABLED=false)",
    };
  }

  try {
    const client = new QdrantClient({
      url: ragConfig.qdrantUrl,
      apiKey: ragConfig.qdrantApiKey,
    });
    const info = await client.getCollection(collectionName);
    const pointsCount =
      typeof info.points_count === "number" ? info.points_count : null;
    const segments = info as unknown as {
      segments_count?: number;
      vectors_count?: number;
      indexed_vectors_count?: number;
      payload_storage_size?: number;
      vector_storage_size?: number;
    };

    const diskBytes =
      (segments.payload_storage_size ?? 0) + (segments.vector_storage_size ?? 0);

    return {
      reachable: true,
      diskBytes: diskBytes > 0 ? diskBytes : null,
      pointsCount,
    };
  } catch (error) {
    return {
      reachable: false,
      diskBytes: null,
      pointsCount: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function bytesToMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 100) / 100;
}
