import { randomUUID } from "node:crypto";
import { ragConfig } from "@/server/config";
import { embedTexts } from "@/server/embeddings/embedding-service";
import { answerQuestion } from "@/server/generation/answer-service";
import { retrieveSimilarChunks } from "@/server/retrieval/retrieval-service";
import type { SearchResult } from "@/server/retrieval/types";
import {
  captureStorageSnapshot,
  snapshotToSizeMb,
} from "@/server/vector-store/storage-metrics";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";
import type { Pagination } from "@/server/pagination";
import {
  attachRunStorageMetrics,
  completeEvaluationRun,
  createEvaluationCase,
  createEvaluationRun,
  failEvaluationRun,
  getEvaluationRun,
  getEvaluationRunResults,
  getEvaluationRunSummary,
  listEvaluationCases,
  listEvaluationRunIdsInComparisonGroup,
  listEvaluationRuns,
  type EvaluationResultInput,
} from "./evaluation-repository";
import type {
  ChunkingStrategyArm,
  EvaluationCase,
  EvaluationComparison,
  EvaluationConfiguration,
  EvaluationRunDetail,
  ExperimentKind,
} from "./types";

const SUPPORTED_BACKENDS = ["pgvector", "qdrant"] as const;
const BACKENDS_FOR_COMPARISON: readonly VectorBackend[] = SUPPORTED_BACKENDS;
const METRICS_FOR_COMPARISON: readonly SimilarityMetric[] = [
  "cosine",
  "ip",
  "l2",
];

export async function getEvaluationDashboard(pagination: Pagination) {
  const [cases, runs] = await Promise.all([
    listEvaluationCases(),
    listEvaluationRuns(pagination),
  ]);

  return {
    cases,
    runs,
  };
}

export async function addEvaluationCase(input: {
  question: string;
  expectedAnswer?: string | null;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  split?: string;
  notes?: string | null;
}) {
  const question = input.question.trim();
  const split = input.split?.trim() || "dev";

  if (!question) {
    throw new Error("Evaluation question is required.");
  }

  if (
    input.expectedDocumentIds.length === 0 &&
    input.expectedChunkIds.length === 0
  ) {
    throw new Error(
      "At least one expected document or expected chunk is required.",
    );
  }

  return createEvaluationCase({
    question,
    expectedAnswer: input.expectedAnswer?.trim() || null,
    expectedDocumentIds: dedupe(input.expectedDocumentIds),
    expectedChunkIds: dedupe(input.expectedChunkIds),
    split,
    notes: input.notes?.trim() || null,
  });
}

export type RunEvaluationInput = {
  name?: string;
  description?: string | null;
  topK?: number;
  minSimilarity?: number;
  mode?: "retrieval" | "rag";
  vectorBackend?: VectorBackend;
  metric?: SimilarityMetric;
  experimentKind?: ExperimentKind;
  chunkingArm?: ChunkingStrategyArm;
  compareBackends?: boolean;
  compareMetrics?: boolean;
};

export const CHUNKING_ARMS: Record<
  ChunkingStrategyArm,
  { chunkSize: number; chunkOverlap: number }
> = {
  small: { chunkSize: 200, chunkOverlap: 30 },
  medium: { chunkSize: 400, chunkOverlap: 50 },
  large: { chunkSize: 700, chunkOverlap: 80 },
  "section-based": { chunkSize: 700, chunkOverlap: 0 },
};

export async function recordChunkingStrategyRun(input: {
  arm: ChunkingStrategyArm;
  cases: EvaluationCase[];
  mode: "retrieval" | "rag";
  topK: number;
  minSimilarity?: number;
  vectorBackend: VectorBackend;
  indexingTimeMs: number;
  storageSizeMb: number | null;
  comparisonGroup: string;
  name?: string;
  description?: string | null;
}): Promise<EvaluationRunDetail> {
  return executeSingleRun({
    cases: input.cases,
    mode: input.mode,
    topK: input.topK,
    minSimilarity: input.minSimilarity,
    vectorBackend: input.vectorBackend,
    metric: "cosine",
    experimentKind: "chunking-strategy",
    chunkingArm: input.arm,
    name:
      input.name ??
      `Chunking ${input.arm} (${CHUNKING_ARMS[input.arm].chunkSize}/${CHUNKING_ARMS[input.arm].chunkOverlap})`,
    description: input.description ?? null,
    comparisonGroup: input.comparisonGroup,
    indexingTimeMs: input.indexingTimeMs,
    storageSizeMb: input.storageSizeMb,
  });
}

export type RunEvaluationResult = {
  run: EvaluationRunDetail;
  comparison?: EvaluationComparison;
};

export async function runRetrievalEvaluation(
  input: RunEvaluationInput,
): Promise<RunEvaluationResult> {
  const cases = await listEvaluationCases();

  if (cases.length === 0) {
    throw new Error("Create at least one evaluation case before running.");
  }

  const topK = Math.max(1, Math.min(input.topK || ragConfig.searchTopK, 20));
  const mode = input.mode ?? "retrieval";

  if (input.compareBackends) {
    return executeBackendComparison({
      cases,
      mode,
      topK,
      minSimilarity: input.minSimilarity,
      name: input.name,
      description: input.description,
    });
  }

  if (input.compareMetrics) {
    return executeSimilarityMetricComparison({
      cases,
      mode,
      topK,
      minSimilarity: input.minSimilarity,
      name: input.name,
      description: input.description,
    });
  }

  const backend = resolveBackend(input.vectorBackend);
  const run = await executeSingleRun({
    cases,
    mode,
    topK,
    minSimilarity: input.minSimilarity,
    vectorBackend: backend,
    metric: input.metric ?? "cosine",
    experimentKind: input.experimentKind ?? "single",
    chunkingArm: input.chunkingArm ?? null,
    name: input.name,
    description: input.description,
  });

  return { run };
}

async function executeBackendComparison(args: {
  cases: EvaluationCase[];
  mode: "retrieval" | "rag";
  topK: number;
  minSimilarity?: number;
  name?: string;
  description?: string | null;
}): Promise<RunEvaluationResult> {
  const groupId = randomUUID();

  const storageSnapshot = await captureStorageSnapshot();

  const settled = await Promise.allSettled(
    BACKENDS_FOR_COMPARISON.map((backend) =>
      executeSingleRun({
        cases: args.cases,
        mode: args.mode,
        topK: args.topK,
        minSimilarity: args.minSimilarity,
        vectorBackend: backend,
        metric: "cosine",
        experimentKind: "vector-store",
        chunkingArm: null,
        name: args.name
          ? `${args.name} (${backend})`
          : `${formatModeLabel(args.mode)} top-${args.topK} (${backend})`,
        description: args.description,
        comparisonGroup: groupId,
        storageSizeMb: snapshotToSizeMb(storageSnapshot, backend),
      }),
    ),
  );

  return assembleComparisonResult(groupId, settled);
}

async function executeSimilarityMetricComparison(args: {
  cases: EvaluationCase[];
  mode: "retrieval" | "rag";
  topK: number;
  minSimilarity?: number;
  name?: string;
  description?: string | null;
}): Promise<RunEvaluationResult> {
  const groupId = randomUUID();

  const settled: PromiseSettledResult<EvaluationRunDetail>[] = [];
  for (const metric of METRICS_FOR_COMPARISON) {
    try {
      const detail = await executeSingleRun({
        cases: args.cases,
        mode: args.mode,
        topK: args.topK,
        minSimilarity: args.minSimilarity,
        vectorBackend: "pgvector",
        metric,
        experimentKind: "similarity-metric",
        chunkingArm: null,
        name: args.name
          ? `${args.name} (${metric})`
          : `${formatModeLabel(args.mode)} top-${args.topK} (${metric})`,
        description: args.description,
        comparisonGroup: groupId,
      });
      settled.push({ status: "fulfilled", value: detail });
    } catch (error) {
      settled.push({ status: "rejected", reason: error });
    }
  }

  return assembleComparisonResult(groupId, settled);
}

async function assembleComparisonResult(
  groupId: string,
  settled: PromiseSettledResult<EvaluationRunDetail>[],
): Promise<RunEvaluationResult> {
  const runDetails: EvaluationRunDetail[] = [];
  let firstError: unknown = null;
  for (const result of settled) {
    if (result.status === "fulfilled") {
      runDetails.push(result.value);
    } else if (firstError === null) {
      firstError = result.reason;
    }
  }

  const groupRunIds = await listEvaluationRunIdsInComparisonGroup(groupId);
  for (const id of groupRunIds) {
    if (runDetails.some((detail) => detail.id === id)) continue;
    const failedDetail = await getEvaluationRun(id);
    if (failedDetail) runDetails.push(failedDetail);
  }

  if (runDetails.length === 0) {
    throw firstError instanceof Error
      ? firstError
      : new Error("Comparison failed before any run completed.");
  }

  runDetails.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    run: runDetails[0],
    comparison: { groupId, runs: runDetails },
  };
}

async function executeSingleRun(args: {
  cases: EvaluationCase[];
  mode: "retrieval" | "rag";
  topK: number;
  minSimilarity?: number;
  vectorBackend: VectorBackend;
  metric: SimilarityMetric;
  experimentKind: ExperimentKind;
  chunkingArm: ChunkingStrategyArm | null;
  name?: string;
  description?: string | null;
  comparisonGroup?: string;
  indexingTimeMs?: number | null;
  storageSizeMb?: number | null;
}): Promise<EvaluationRunDetail> {
  const configuration: EvaluationConfiguration = {
    mode: args.mode,
    topK: args.topK,
    vectorBackend: args.vectorBackend,
    metric: args.metric,
    embeddingModel: ragConfig.embeddingModel,
    generationModel:
      args.mode === "rag" ? ragConfig.generationModel : undefined,
    retrieval: "hybrid-vector-keyword",
    experimentKind: args.experimentKind,
    ...(args.chunkingArm ? { chunkingArm: args.chunkingArm } : {}),
    ...(typeof args.minSimilarity === "number"
      ? { minSimilarity: args.minSimilarity }
      : {}),
  };

  const runId = await createEvaluationRun({
    name:
      args.name?.trim() ||
      `${formatModeLabel(args.mode)} top-${args.topK} (${args.vectorBackend}, ${args.metric})`,
    description: args.description?.trim() || null,
    configuration,
    comparisonGroup: args.comparisonGroup ?? null,
    experimentKind: args.experimentKind,
    indexingTimeMs: args.indexingTimeMs ?? null,
    storageSizeMb: args.storageSizeMb ?? null,
  });

  if (args.indexingTimeMs !== undefined || args.storageSizeMb !== undefined) {
    await attachRunStorageMetrics({
      runId,
      indexingTimeMs: args.indexingTimeMs ?? null,
      storageSizeMb: args.storageSizeMb ?? null,
    });
  }

  try {
    const concurrency = Math.max(1, ragConfig.evaluationConcurrency);
    const results = await pMap(args.cases, concurrency, (testCase) =>
      args.mode === "rag"
        ? evaluateRagCase(testCase, args.topK, args.minSimilarity, args.vectorBackend, args.metric)
        : evaluateRetrievalCase(testCase, args.topK, args.minSimilarity, args.vectorBackend, args.metric),
    );

    await completeEvaluationRun({ runId, results });
  } catch (error) {
    await failEvaluationRun({
      runId,
      errorMessage:
        error instanceof Error ? error.message : "Unexpected evaluation error.",
    });
    throw error;
  }

  const detail = await getEvaluationRun(runId);
  if (!detail) {
    throw new Error("Evaluation run was created but could not be loaded.");
  }
  return detail;
}

function resolveBackend(requested?: VectorBackend): VectorBackend {
  if (!requested) {
    return ragConfig.vectorBackend;
  }
  if (!SUPPORTED_BACKENDS.includes(requested)) {
    throw new Error(`Unsupported vector backend: ${requested}`);
  }
  return requested;
}

function formatModeLabel(mode: "retrieval" | "rag") {
  return mode === "rag" ? "RAG answer" : "Retrieval";
}

async function evaluateRetrievalCase(
  testCase: EvaluationCase,
  topK: number,
  minSimilarity: number | undefined,
  vectorBackend: VectorBackend,
  metric: SimilarityMetric,
): Promise<EvaluationResultInput> {
  const startedAt = performance.now();
  const retrieval = await retrieveSimilarChunks(
    {
      query: testCase.question,
      topK,
      minSimilarity,
      metric,
    },
    { vectorBackend, metric },
  );
  const retrievalLatencyMs = Math.round(performance.now() - startedAt);
  const metrics = scoreRetrieval(testCase, retrieval.results);

  return {
    evaluationCaseId: testCase.id,
    retrievedChunkIds: retrieval.results.map((result) => result.chunkId),
    recallAtK: metrics.recallAtK,
    mrr: metrics.mrr,
    ndcgAt3: metrics.ndcgAt3,
    ndcgAt5: metrics.ndcgAt5,
    semanticAnswerSimilarity: null,
    tokenOverlapF1: null,
    groundednessScore: null,
    citationAccuracyScore: null,
    retrievalLatencyMs,
    generationLatencyMs: null,
    totalLatencyMs: retrievalLatencyMs,
    notes: buildRetrievalNotes(testCase, retrieval, metrics.expectedMatchType),
  };
}

async function evaluateRagCase(
  testCase: EvaluationCase,
  topK: number,
  minSimilarity: number | undefined,
  vectorBackend: VectorBackend,
  metric: SimilarityMetric,
): Promise<EvaluationResultInput> {
  const response = await answerQuestion(
    {
      question: testCase.question,
      topK,
      minSimilarity,
      metric,
    },
    { vectorBackend, metric },
  );
  const metrics = scoreRetrieval(testCase, response.sources);
  const answerScores = await scoreAnswerQuality(
    testCase,
    response.answer,
    response.sources,
  );

  return {
    evaluationCaseId: testCase.id,
    retrievedChunkIds: response.sources.map((source) => source.chunkId),
    generatedAnswer: response.answer,
    generationModel: response.generationModel,
    queryLogId: response.queryLogId,
    recallAtK: metrics.recallAtK,
    mrr: metrics.mrr,
    ndcgAt3: metrics.ndcgAt3,
    ndcgAt5: metrics.ndcgAt5,
    semanticAnswerSimilarity: answerScores.semanticAnswerSimilarity,
    tokenOverlapF1: answerScores.tokenOverlapF1,
    groundednessScore: answerScores.groundednessScore,
    citationAccuracyScore: answerScores.citationAccuracyScore,
    retrievalLatencyMs: response.retrievalLatencyMs,
    generationLatencyMs: response.generationLatencyMs,
    totalLatencyMs: response.totalLatencyMs,
    notes: {
      query: response.question,
      topK: response.topK,
      embeddingModel: response.embeddingModel,
      vectorBackend: response.vectorBackend,
      metric: response.metric,
      retrievalMode: response.retrievalMode,
      generationModel: response.generationModel,
      expectedAnswerPresent: Boolean(testCase.expectedAnswer),
      expectedMatchType: metrics.expectedMatchType,
      groundedSentences: answerScores.diagnostics.groundedSentences,
      totalSentences: answerScores.diagnostics.totalSentences,
      citedSourceCount: answerScores.diagnostics.citedSourceCount,
      citedSources: response.sources
        .filter((source) => source.cited)
        .map((source) => ({
          sourceId: source.sourceId,
          chunkId: source.chunkId,
          documentId: source.documentId,
          documentTitle: source.documentTitle,
        })),
      retrievedSources: response.sources.map((source, index) => ({
        rank: index + 1,
        sourceId: source.sourceId,
        chunkId: source.chunkId,
        documentId: source.documentId,
        documentTitle: source.documentTitle,
        similarity: source.similarity,
        cited: source.cited,
      })),
    },
  };
}

function buildRetrievalNotes(
  testCase: EvaluationCase,
  retrieval: Awaited<ReturnType<typeof retrieveSimilarChunks>>,
  expectedMatchType: string,
) {
  return {
    query: retrieval.query,
    topK: retrieval.topK,
    embeddingModel: retrieval.embeddingModel,
    vectorBackend: retrieval.vectorBackend,
    metric: retrieval.metric,
    retrievalMode: retrieval.retrievalMode,
    expectedAnswerPresent: Boolean(testCase.expectedAnswer),
    expectedMatchType,
    retrievedSources: retrieval.results.map((result, index) => ({
      rank: index + 1,
      chunkId: result.chunkId,
      documentId: result.documentId,
      documentTitle: result.documentTitle,
      similarity: result.similarity,
    })),
  };
}

export async function getEvaluationRunDetail(
  runId: string,
  pagination: Pagination,
) {
  const [run, results] = await Promise.all([
    getEvaluationRunSummary(runId),
    getEvaluationRunResults(runId, pagination),
  ]);

  if (!run) {
    throw new Error("Evaluation run was not found.");
  }

  return { run, results };
}

function scoreRetrieval(testCase: EvaluationCase, results: SearchResult[]) {
  const expectedChunkIds = new Set(testCase.expectedChunkIds);
  const expectedDocumentIds = new Set(testCase.expectedDocumentIds);
  const expectedMatchType =
    expectedChunkIds.size > 0 ? "chunk" : "document";
  const expectedIds =
    expectedMatchType === "chunk" ? expectedChunkIds : expectedDocumentIds;

  if (expectedIds.size === 0) {
    return {
      recallAtK: null,
      mrr: null,
      ndcgAt3: null,
      ndcgAt5: null,
      expectedMatchType,
    };
  }

  const rawRetrievedIds =
    expectedMatchType === "chunk"
      ? results.map((result) => result.chunkId)
      : results.map((result) => result.documentId);
  const retrievedIds =
    expectedMatchType === "document" ? dedupePreservingOrder(rawRetrievedIds) : rawRetrievedIds;
  const retrievedUniqueIds = new Set(retrievedIds);
  const hits = Array.from(expectedIds).filter((id) => retrievedUniqueIds.has(id));
  const firstHitIndex = retrievedIds.findIndex((id) => expectedIds.has(id));

  return {
    recallAtK: hits.length / expectedIds.size,
    mrr: firstHitIndex >= 0 ? 1 / (firstHitIndex + 1) : 0,
    ndcgAt3: computeNdcg(retrievedIds, expectedIds, 3),
    ndcgAt5: computeNdcg(retrievedIds, expectedIds, 5),
    expectedMatchType,
  };
}

function dedupePreservingOrder(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

function computeNdcg(
  retrievedIds: string[],
  expectedIds: Set<string>,
  k: number,
): number {
  const limit = Math.min(retrievedIds.length, k);
  let dcg = 0;
  for (let i = 0; i < limit; i += 1) {
    const rel = expectedIds.has(retrievedIds[i]) ? 1 : 0;
    if (rel === 0) continue;
    dcg += rel / Math.log2(i + 2);
  }

  const idealLimit = Math.min(expectedIds.size, k);
  let idcg = 0;
  for (let i = 0; i < idealLimit; i += 1) {
    idcg += 1 / Math.log2(i + 2);
  }

  return idcg === 0 ? 0 : dcg / idcg;
}

type AnswerQualityScores = {
  semanticAnswerSimilarity: number | null;
  tokenOverlapF1: number | null;
  groundednessScore: number | null;
  citationAccuracyScore: number | null;
  diagnostics: {
    groundedSentences: number;
    totalSentences: number;
    citedSourceCount: number;
  };
};

const GROUNDING_THRESHOLD = 0.6;

async function scoreAnswerQuality(
  testCase: EvaluationCase,
  answer: string,
  sources: Array<SearchResult & { cited: boolean }>,
): Promise<AnswerQualityScores> {
  const citedSources = sources.filter((source) => source.cited);

  let semanticAnswerSimilarity: number | null = null;
  let tokenOverlapF1: number | null = null;
  if (testCase.expectedAnswer && answer.trim().length > 0) {
    semanticAnswerSimilarity = await scoreCosineSimilarity(
      testCase.expectedAnswer,
      answer,
    );
    tokenOverlapF1 = scoreTokenOverlap(testCase.expectedAnswer, answer);
  }

  const grounding = computeSentenceGrounding(
    answer,
    sources.map((source) => source.content),
  );
  const groundednessScore =
    grounding.totalSentences > 0
      ? grounding.groundedSentences / grounding.totalSentences
      : null;

  const citationAccuracyScore = scoreCitationAccuracy(testCase, citedSources);

  return {
    semanticAnswerSimilarity,
    tokenOverlapF1,
    groundednessScore,
    citationAccuracyScore,
    diagnostics: {
      groundedSentences: grounding.groundedSentences,
      totalSentences: grounding.totalSentences,
      citedSourceCount: citedSources.length,
    },
  };
}

async function scoreCosineSimilarity(
  expected: string,
  generated: string,
): Promise<number> {
  const [expectedEmbedding, generatedEmbedding] = await embedTexts(
    [expected, generated],
    "passage",
  );
  let dot = 0;
  const a = expectedEmbedding.embedding;
  const b = generatedEmbedding.embedding;
  const dim = Math.min(a.length, b.length);
  for (let i = 0; i < dim; i += 1) {
    dot += a[i] * b[i];
  }
  if (!Number.isFinite(dot)) return 0;
  return Math.max(0, Math.min(1, dot));
}

function computeSentenceGrounding(
  answer: string,
  sourceContents: string[],
): { groundedSentences: number; totalSentences: number } {
  const sentences = splitIntoSentences(answer);
  if (sentences.length === 0 || sourceContents.length === 0) {
    return { groundedSentences: 0, totalSentences: 0 };
  }

  const sourceTokenUnion = new Set<string>();
  for (const content of sourceContents) {
    for (const token of tokenizeForAnswerScoring(content)) {
      sourceTokenUnion.add(token);
    }
  }

  let grounded = 0;
  let counted = 0;
  for (const sentence of sentences) {
    const tokens = tokenizeForAnswerScoring(sentence);
    if (tokens.length === 0) continue;
    counted += 1;
    const overlap =
      tokens.filter((token) => sourceTokenUnion.has(token)).length /
      tokens.length;
    if (overlap >= GROUNDING_THRESHOLD) {
      grounded += 1;
    }
  }

  return { groundedSentences: grounded, totalSentences: counted };
}

function splitIntoSentences(text: string): string[] {
  const trimmed = text
    .replace(/^\s*Sources?\s*:.*$/gim, "")
    .replace(/\[S\d+(?:\s*,\s*S\d+)*\]/g, " ")
    .trim();

  return trimmed
    .split(/(?<=[.!?…])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function scoreCitationAccuracy(
  testCase: EvaluationCase,
  citedSources: SearchResult[],
) {
  const expectedChunkIds = new Set(testCase.expectedChunkIds);
  const expectedDocumentIds = new Set(testCase.expectedDocumentIds);

  if (expectedChunkIds.size > 0) {
    const citedChunkIds = new Set(citedSources.map((source) => source.chunkId));
    return scoreSetRecall(expectedChunkIds, citedChunkIds);
  }

  if (expectedDocumentIds.size > 0) {
    const citedDocumentIds = new Set(
      citedSources.map((source) => source.documentId),
    );
    return scoreSetRecall(expectedDocumentIds, citedDocumentIds);
  }

  return null;
}

function scoreSetRecall(expected: Set<string>, actual: Set<string>) {
  if (expected.size === 0) {
    return null;
  }

  const hits = Array.from(expected).filter((id) => actual.has(id));
  return hits.length / expected.size;
}

function scoreTokenOverlap(expectedAnswer: string, generatedAnswer: string) {
  const expectedTokens = new Set(tokenizeForAnswerScoring(expectedAnswer));
  const generatedTokens = new Set(tokenizeForAnswerScoring(generatedAnswer));

  if (expectedTokens.size === 0 || generatedTokens.size === 0) {
    return 0;
  }

  const hits = Array.from(expectedTokens).filter((token) =>
    generatedTokens.has(token),
  );
  const precision = hits.length / generatedTokens.size;
  const recall = hits.length / expectedTokens.size;

  if (precision + recall === 0) {
    return 0;
  }

  return (2 * precision * recall) / (precision + recall);
}

function tokenizeForAnswerScoring(value: string) {
  return Array.from(value.toLocaleLowerCase("uk-UA").matchAll(/[\p{L}\p{N}]+/gu))
    .map((match) => match[0])
    .filter((token) => token.length > 2 && !ANSWER_SCORE_STOP_WORDS.has(token));
}

const ANSWER_SCORE_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "що",
  "треба",
  "потрібно",
  "зробити",
  "виконати",
  "та",
  "або",
  "для",
  "на",
  "у",
  "в",
]);

function dedupe(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

async function pMap<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  let failure: unknown = null;

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  const workers: Promise<void>[] = [];

  for (let w = 0; w < workerCount; w += 1) {
    workers.push(
      (async () => {
        while (failure === null) {
          const index = cursor;
          cursor += 1;
          if (index >= items.length) return;
          try {
            results[index] = await fn(items[index], index);
          } catch (error) {
            if (failure === null) failure = error;
            return;
          }
        }
      })(),
    );
  }

  await Promise.all(workers);
  if (failure !== null) {
    throw failure;
  }
  return results;
}
