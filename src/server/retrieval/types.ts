import type { SourceType } from "@/server/ingestion/types";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";

export type RetrievalMode = "vector-only" | "hybrid";

export type SearchFilters = {
  documentIds?: string[];
  sourceType?: SourceType;
  language?: string;
};

export type SearchInput = {
  query: string;
  topK: number;
  minSimilarity?: number;
  filters?: SearchFilters;
  metric?: SimilarityMetric;
};

export type SearchResult = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  sourceType: SourceType;
  language: string | null;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  pageFrom: number | null;
  pageTo: number | null;
  sectionTitle: string | null;
  distance: number;
  similarity: number;
  embeddingModel: string | null;
};

export type RetrievalResult = {
  query: string;
  topK: number;
  embeddingModel: string;
  vectorBackend: VectorBackend;
  metric: SimilarityMetric;
  retrievalMode: RetrievalMode;
  results: SearchResult[];
};

export type SearchResponse = RetrievalResult & {
  queryLogId: string;
  latencyMs: number;
};
