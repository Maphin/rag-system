import type { JsonRecord } from "@/server/ingestion/types";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";

export type EvaluationCase = {
  id: string;
  question: string;
  expectedAnswer: string | null;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  split: string;
  notes: string | null;
  createdAt: string;
};

export type EvaluationRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed";

export type ExperimentKind =
  | "similarity-metric"
  | "vector-store"
  | "chunking-strategy"
  | "single";

export type ChunkingStrategyArm =
  | "small"
  | "medium"
  | "large"
  | "section-based";

export type EvaluationRunSummary = {
  id: string;
  name: string;
  description: string | null;
  configuration: JsonRecord;
  status: EvaluationRunStatus;
  experimentKind: ExperimentKind | null;
  indexingTimeMs: number | null;
  storageSizeMb: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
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
};

export type EvaluationResult = {
  id: string;
  evaluationRunId: string;
  evaluationCaseId: string;
  question: string;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  retrievedChunkIds: string[];
  generatedAnswer: string | null;
  generationModel: string | null;
  queryLogId: string | null;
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
  notes: JsonRecord;
  createdAt: string;
};

export type EvaluationRunDetail = EvaluationRunSummary & {
  results: EvaluationResult[];
};

export type EvaluationConfiguration = JsonRecord & {
  topK: number;
  minSimilarity?: number;
  mode: "retrieval" | "rag";
  vectorBackend: VectorBackend;
  metric?: SimilarityMetric;
  experimentKind?: ExperimentKind;
  chunkingArm?: ChunkingStrategyArm;
  chunkSize?: number;
  chunkOverlap?: number;
};

export type EvaluationComparison = {
  groupId: string;
  runs: EvaluationRunDetail[];
};
