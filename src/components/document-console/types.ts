export type DocumentStatus = "uploaded" | "processing" | "indexed" | "failed";
export type SourceType = "upload" | "seeded" | "external";
export type EvaluationMode = "retrieval" | "rag";
export type VectorBackend = "pgvector" | "qdrant";
export type SimilarityMetric = "cosine" | "ip" | "l2";
export type ChunkingArm = "small" | "medium" | "large" | "section-based";
export type ExperimentKind =
  | "similarity-metric"
  | "vector-store"
  | "chunking-strategy"
  | "single";
export type EvaluationStatus = "pending" | "running" | "completed" | "failed";

export type DocumentSummary = {
  id: string;
  title: string;
  sourceType: string;
  fileName: string;
  mimeType: string;
  status: DocumentStatus;
  chunkCount: number;
  embeddedChunkCount: number;
  latestJobStatus: string | null;
  updatedAt: string;
};

export type DocumentChunk = {
  id: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  charStart: number;
  charEnd: number;
  embeddingModel: string | null;
  embeddingCreatedAt: string | null;
};

export type SearchResult = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  distance: number;
  similarity: number;
  embeddingModel: string | null;
};

export type AnswerSource = SearchResult & {
  sourceId: string;
  cited: boolean;
};

export type EvaluationCaseSummary = {
  id: string;
  question: string;
  expectedAnswer: string | null;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  split: string;
  createdAt: string;
};

export type EvaluationRunConfiguration = {
  mode?: EvaluationMode;
  topK?: number;
  embeddingModel?: string;
  generationModel?: string;
  retrieval?: string;
  vectorBackend?: VectorBackend;
  metric?: SimilarityMetric;
  chunkingArm?: ChunkingArm;
};

export type EvaluationRunSummary = {
  id: string;
  name: string;
  status: EvaluationStatus;
  experimentKind: ExperimentKind | null;
  indexingTimeMs: number | null;
  storageSizeMb: number | null;
  configuration: EvaluationRunConfiguration;
  comparisonGroup: string | null;
  caseCount: number;
  averageRecallAtK: number | null;
  averageMrr: number | null;
  averageNdcgAt3: number | null;
  averageNdcgAt5: number | null;
  averageSemanticAnswerSimilarity: number | null;
  averageTokenOverlapF1: number | null;
  averageGroundedness: number | null;
  averageCitationAccuracy: number | null;
  averageRetrievalLatencyMs: number | null;
  averageGenerationLatencyMs: number | null;
  averageTotalLatencyMs: number | null;
  createdAt: string;
};

export type EvaluationRunResult = {
  id: string;
  evaluationCaseId: string;
  question: string;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  retrievedChunkIds: string[];
  generatedAnswer: string | null;
  recallAtK: number | null;
  mrr: number | null;
  ndcgAt3: number | null;
  ndcgAt5: number | null;
  semanticAnswerSimilarity: number | null;
  tokenOverlapF1: number | null;
  groundednessScore: number | null;
  citationAccuracyScore: number | null;
  retrievalLatencyMs: number | null;
  generationLatencyMs: number | null;
  totalLatencyMs: number | null;
};

export type EvaluationRunDetail = EvaluationRunSummary & {
  results: EvaluationRunResult[];
};

export type EvaluationComparison = {
  groupId: string;
  runs: EvaluationRunDetail[];
};

export type VectorStoreStatus = {
  activeBackend: VectorBackend;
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

export type RetrievalFilters = {
  documentIds?: string[];
  sourceType?: SourceType;
  language?: string;
};

export type SearchMeta = {
  queryLogId: string;
  latencyMs: number;
  embeddingModel: string;
};

export type AnswerMeta = SearchMeta & {
  generationModel: string;
};

export type ApiError = {
  error?: string;
};

export type PageRequest = {
  page: number;
  pageSize: number;
};

export type PaginatedResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type DiffRow = {
  evaluationCaseId: string;
  question: string;
  byBackend: Array<{ runId: string; chunkIds: string[] }>;
  parity: boolean;
};
