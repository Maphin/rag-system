import { ragConfig } from "@/server/config";
import { QdrantVectorStore } from "./qdrant-store";
import type { VectorPoint } from "./types";

let cachedQdrant: QdrantVectorStore | null = null;

function getQdrantSyncTarget(): QdrantVectorStore | null {
  if (!ragConfig.qdrantEnabled) {
    return null;
  }
  if (!cachedQdrant) {
    cachedQdrant = new QdrantVectorStore();
  }
  return cachedQdrant;
}

export type SyncOutcome = {
  attempted: boolean;
  succeeded: boolean;
  errorMessage?: string;
};

export async function syncPointsToQdrant(
  points: VectorPoint[],
): Promise<SyncOutcome> {
  const store = getQdrantSyncTarget();
  if (!store) {
    return { attempted: false, succeeded: false };
  }
  if (points.length === 0) {
    return { attempted: true, succeeded: true };
  }

  try {
    await store.upsert(points);
    return { attempted: true, succeeded: true };
  } catch (error) {
    return {
      attempted: true,
      succeeded: false,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function deleteDocumentFromQdrant(
  documentId: string,
): Promise<SyncOutcome> {
  const store = getQdrantSyncTarget();
  if (!store) {
    return { attempted: false, succeeded: false };
  }

  try {
    await store.deleteByDocument(documentId);
    return { attempted: true, succeeded: true };
  } catch (error) {
    return {
      attempted: true,
      succeeded: false,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

export function logSyncOutcome(
  scope: string,
  outcome: SyncOutcome,
  context?: Record<string, unknown>,
) {
  if (!outcome.attempted) {
    return;
  }
  if (outcome.succeeded) {
    return;
  }
  console.warn(
    `[secondary-sync] ${scope} failed: ${outcome.errorMessage ?? "unknown error"}. Affected rows are flagged qdrant_synced=false and will be picked up by db:sync-qdrant.`,
    context ?? {},
  );
}
