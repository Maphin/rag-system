import type {
  EvaluationMode,
  SimilarityMetric,
  SourceType,
  VectorBackend,
} from "./types";

export const DEFAULT_TOP_K = 5;
export const TOP_K_MIN = 1;
export const TOP_K_MAX = 20;

export const DEFAULT_PAGE_SIZE = 10;

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "uk", label: "Ukrainian" },
  { value: "cs", label: "Czech" },
  { value: "de", label: "German" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "pl", label: "Polish" },
] as const;

export const SOURCE_TYPE_OPTIONS: ReadonlyArray<{
  value: SourceType;
  label: string;
}> = [
  { value: "upload", label: "Upload" },
  { value: "seeded", label: "Seeded" },
  { value: "external", label: "External" },
];

export const EVALUATION_MODE_OPTIONS: ReadonlyArray<{
  value: EvaluationMode;
  label: string;
}> = [
  { value: "retrieval", label: "Retrieval only" },
  { value: "rag", label: "Full RAG answers" },
];

export const VECTOR_BACKEND_OPTIONS: ReadonlyArray<{
  value: VectorBackend;
  label: string;
}> = [
  { value: "pgvector", label: "pgvector" },
  { value: "qdrant", label: "Qdrant" },
];

export const SIMILARITY_METRIC_OPTIONS: ReadonlyArray<{
  value: SimilarityMetric;
  label: string;
}> = [
  { value: "cosine", label: "cosine" },
  { value: "ip", label: "inner product" },
  { value: "l2", label: "L2 / Euclid" },
];
