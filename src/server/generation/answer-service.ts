import { createSearchLog } from "@/server/retrieval/retrieval-repository";
import {
  retrieveSimilarChunks,
  type RetrievalOptions,
} from "@/server/retrieval/retrieval-service";
import type {
  RetrievalMode,
  SearchFilters,
  SearchResult,
} from "@/server/retrieval/types";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";
import { generateGroundedAnswer } from "./generation-service";

export type AnswerSource = SearchResult & {
  sourceId: string;
  cited: boolean;
};

export type AnswerResponse = {
  queryLogId: string;
  question: string;
  answer: string;
  topK: number;
  embeddingModel: string;
  generationModel: string;
  vectorBackend: VectorBackend;
  metric: SimilarityMetric;
  retrievalMode: RetrievalMode;
  retrievalLatencyMs: number;
  generationLatencyMs: number;
  totalLatencyMs: number;
  latencyMs: number;
  sources: AnswerSource[];
};

export async function answerQuestion(
  input: {
    question: string;
    topK: number;
    minSimilarity?: number;
    filters?: SearchFilters;
    metric?: SimilarityMetric;
  },
  options?: RetrievalOptions,
): Promise<AnswerResponse> {
  const retrievalStartedAt = performance.now();
  const retrieval = await retrieveSimilarChunks(
    {
      query: input.question,
      topK: input.topK,
      minSimilarity: input.minSimilarity,
      filters: input.filters,
      metric: input.metric,
    },
    options,
  );
  const retrievalLatencyMs = Math.round(
    performance.now() - retrievalStartedAt,
  );

  const generationStartedAt = performance.now();
  const generation = await generateGroundedAnswer({
    question: retrieval.query,
    sources: retrieval.results,
  });
  const generationLatencyMs = Math.round(
    performance.now() - generationStartedAt,
  );

  const sources = mapAnswerSources(retrieval.results, generation.citedSourceIds);
  const citedChunkIds = new Set(
    sources.filter((source) => source.cited).map((source) => source.chunkId),
  );
  const totalLatencyMs = retrievalLatencyMs + generationLatencyMs;

  const queryLogId = await createSearchLog({
    queryType: "qa",
    queryText: retrieval.query,
    embeddingModel: retrieval.embeddingModel,
    similarityMetric: retrieval.metric,
    retrievalMode: retrieval.retrievalMode,
    vectorBackend: retrieval.vectorBackend,
    generationModel: generation.model,
    topK: retrieval.topK,
    latencyMs: totalLatencyMs,
    retrievalLatencyMs,
    generationLatencyMs,
    totalLatencyMs,
    answerText: generation.answer,
    results: retrieval.results,
    includedInPrompt: true,
    citedChunkIds,
  });

  return {
    queryLogId,
    question: retrieval.query,
    answer: generation.answer,
    topK: retrieval.topK,
    embeddingModel: retrieval.embeddingModel,
    generationModel: generation.model,
    vectorBackend: retrieval.vectorBackend,
    metric: retrieval.metric,
    retrievalMode: retrieval.retrievalMode,
    retrievalLatencyMs,
    generationLatencyMs,
    totalLatencyMs,
    latencyMs: totalLatencyMs,
    sources,
  };
}

function mapAnswerSources(
  results: SearchResult[],
  citedSourceIds: Set<string>,
): AnswerSource[] {
  return results.map((result, index) => {
    const sourceId = `S${index + 1}`;

    return {
      ...result,
      sourceId,
      cited: citedSourceIds.has(sourceId),
    };
  });
}
