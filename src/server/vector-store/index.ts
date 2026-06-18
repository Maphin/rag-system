export type {
  SimilarityMetric,
  VectorBackend,
  VectorPoint,
  VectorPointPayload,
  VectorSearchFilters,
  VectorSearchHit,
  VectorSearchInput,
  VectorStore,
} from "./types";
export {
  captureStorageSnapshot,
  snapshotToSizeMb,
  type StorageSnapshot,
} from "./storage-metrics";
export { getVectorStore, getVectorStoreFor } from "./factory";
export { PgVectorStore } from "./pgvector-store";
export { QdrantVectorStore } from "./qdrant-store";
export {
  deleteDocumentFromQdrant,
  logSyncOutcome,
  syncPointsToQdrant,
  type SyncOutcome,
} from "./secondary-sync";
export {
  getVectorStoreStatus,
  reconcileQdrant,
  type SyncReport,
  type VectorStoreStatus,
} from "./status-service";
