import type {
  AnswerMeta,
  AnswerSource,
  ApiError,
  DocumentChunk,
  DocumentSummary,
  EvaluationCaseSummary,
  EvaluationComparison,
  EvaluationRunDetail,
  EvaluationRunResult,
  EvaluationRunSummary,
  EvaluationMode,
  PageRequest,
  PaginatedResult,
  RetrievalFilters,
  SearchMeta,
  SearchResult,
  SimilarityMetric,
  VectorBackend,
  VectorStoreStatus,
} from "./types";

function pageQuery({ page, pageSize }: PageRequest): string {
  return new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  }).toString();
}

async function requestJson<T>(
  input: RequestInfo,
  init: RequestInit | undefined,
  fallbackError: string,
): Promise<T> {
  const response = await fetch(input, init);
  const data = (await response.json()) as T & ApiError;
  if (!response.ok) {
    throw new Error(data.error ?? fallbackError);
  }
  return data;
}

function postJson<T>(
  url: string,
  body: unknown,
  fallbackError: string,
): Promise<T> {
  return requestJson<T>(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    fallbackError,
  );
}

export async function fetchVectorStoreStatus(): Promise<VectorStoreStatus | null> {
  const response = await fetch("/api/vector-store/status", {
    cache: "no-store",
  });
  if (!response.ok) return null;
  return (await response.json()) as VectorStoreStatus;
}

export async function reconcileQdrant(): Promise<{
  syncedChunks?: number;
  remainingPending?: number;
}> {
  return postJson("/api/vector-store/sync", {}, "Qdrant reconciliation failed.");
}

export async function fetchDocuments(
  page: PageRequest,
): Promise<PaginatedResult<DocumentSummary>> {
  return requestJson<PaginatedResult<DocumentSummary>>(
    `/api/documents?${pageQuery(page)}`,
    { cache: "no-store" },
    "Unable to load data.",
  );
}

export async function uploadDocument(
  file: File,
  language: string,
): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);
  if (language.trim()) {
    formData.append("language", language.trim());
  }
  await requestJson<ApiError>(
    "/api/documents",
    { method: "POST", body: formData },
    "Upload failed.",
  );
}

export async function fetchDocumentChunks(
  documentId: string,
): Promise<DocumentChunk[]> {
  const data = await requestJson<{ chunks?: DocumentChunk[] }>(
    `/api/documents/${documentId}/chunks`,
    { cache: "no-store" },
    "Unable to load chunks.",
  );
  return data.chunks ?? [];
}

export async function embedDocument(documentId: string): Promise<void> {
  await requestJson<ApiError>(
    `/api/documents/${documentId}/embeddings`,
    { method: "POST" },
    "Embedding backfill failed.",
  );
}

export async function searchDocuments(payload: {
  query: string;
  topK: number;
  filters?: RetrievalFilters;
}): Promise<{ results: SearchResult[]; meta: SearchMeta }> {
  const data = await postJson<{
    queryLogId?: string;
    latencyMs?: number;
    embeddingModel?: string;
    results?: SearchResult[];
  }>("/api/search", payload, "Search failed.");

  return {
    results: data.results ?? [],
    meta: {
      queryLogId: data.queryLogId ?? "",
      latencyMs: data.latencyMs ?? 0,
      embeddingModel: data.embeddingModel ?? "",
    },
  };
}

export async function askQuestion(payload: {
  question: string;
  topK: number;
  filters?: RetrievalFilters;
}): Promise<{ answer: string; sources: AnswerSource[]; meta: AnswerMeta }> {
  const data = await postJson<{
    queryLogId?: string;
    latencyMs?: number;
    embeddingModel?: string;
    generationModel?: string;
    answer?: string;
    sources?: AnswerSource[];
  }>("/api/ask", payload, "Answer generation failed.");

  return {
    answer: data.answer ?? "",
    sources: data.sources ?? [],
    meta: {
      queryLogId: data.queryLogId ?? "",
      latencyMs: data.latencyMs ?? 0,
      embeddingModel: data.embeddingModel ?? "",
      generationModel: data.generationModel ?? "",
    },
  };
}

export async function fetchEvaluations(runsPage: PageRequest): Promise<{
  cases: EvaluationCaseSummary[];
  runs: PaginatedResult<EvaluationRunSummary>;
}> {
  const data = await requestJson<{
    cases?: EvaluationCaseSummary[];
    runs: PaginatedResult<EvaluationRunSummary>;
  }>(
    `/api/evaluations?${pageQuery(runsPage)}`,
    { cache: "no-store" },
    "Unable to load evaluations.",
  );

  return {
    cases: data.cases ?? [],
    runs: data.runs,
  };
}

export async function createEvaluationCase(payload: {
  question: string;
  expectedAnswer: string;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  split: string;
}): Promise<void> {
  await postJson<ApiError>(
    "/api/evaluations/cases",
    payload,
    "Unable to create evaluation case.",
  );
}

export async function runEvaluation(payload: {
  mode: EvaluationMode;
  topK: number;
  vectorBackend?: VectorBackend;
  metric?: SimilarityMetric;
  compareBackends?: boolean;
  compareMetrics?: boolean;
}): Promise<{
  run: EvaluationRunDetail | null;
  comparison: EvaluationComparison | null;
}> {
  const data = await postJson<{
    run?: EvaluationRunDetail;
    comparison?: EvaluationComparison;
  }>("/api/evaluations/run", payload, "Evaluation run failed.");

  return {
    run: data.run ?? null,
    comparison: data.comparison ?? null,
  };
}

export async function fetchEvaluationRun(
  runId: string,
  resultsPage: PageRequest,
): Promise<{
  run: EvaluationRunSummary;
  results: PaginatedResult<EvaluationRunResult>;
}> {
  return requestJson<{
    run: EvaluationRunSummary;
    results: PaginatedResult<EvaluationRunResult>;
  }>(
    `/api/evaluations/${runId}?${pageQuery(resultsPage)}`,
    { cache: "no-store" },
    "Unable to load evaluation run.",
  );
}
