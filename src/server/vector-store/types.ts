import type { SourceType } from "@/server/ingestion/types";

export type VectorBackend = "pgvector" | "qdrant";

export type SimilarityMetric = "cosine" | "ip" | "l2";

export type VectorPointPayload = {
  documentId: string;
  sourceType: SourceType;
  language: string | null;
  embeddingModel: string;
};

export type VectorPoint = {
  id: string;
  vector: number[];
  payload: VectorPointPayload;
};

export type VectorSearchFilters = {
  documentIds?: string[];
  sourceType?: SourceType;
  language?: string;
};

export type VectorSearchInput = {
  embedding: number[];
  topK: number;
  filters?: VectorSearchFilters;
  metric?: SimilarityMetric;
};

export type VectorSearchHit = {
  chunkId: string;
  similarity: number;
  distance: number;
};

export interface VectorStore {
  readonly backend: VectorBackend;
  ensureCollection(): Promise<void>;
  upsert(points: VectorPoint[]): Promise<void>;
  search(input: VectorSearchInput): Promise<VectorSearchHit[]>;
  deleteByIds(ids: string[]): Promise<void>;
  deleteByDocument(documentId: string): Promise<void>;
}
