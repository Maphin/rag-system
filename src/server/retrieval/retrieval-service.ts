import { ragConfig } from "@/server/config";
import { embedText } from "@/server/embeddings/embedding-service";
import { getVectorStore, getVectorStoreFor } from "@/server/vector-store";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";
import {
  createSearchLog,
  fetchChunksByIds,
  searchKeywordChunks,
} from "./retrieval-repository";
import type {
  RetrievalResult,
  SearchInput,
  SearchResponse,
  SearchResult,
} from "./types";

const RRF_K = 60;

export type RetrievalOptions = {
  vectorBackend?: VectorBackend;
  metric?: SimilarityMetric;
};

export async function semanticSearch(
  input: SearchInput,
  options?: RetrievalOptions,
): Promise<SearchResponse> {
  const startedAt = performance.now();
  const retrieval = await retrieveSimilarChunks(input, options);
  const latencyMs = Math.round(performance.now() - startedAt);
  const queryLogId = await createSearchLog({
    queryText: retrieval.query,
    embeddingModel: retrieval.embeddingModel,
    similarityMetric: retrieval.metric,
    retrievalMode: retrieval.retrievalMode,
    vectorBackend: retrieval.vectorBackend,
    topK: retrieval.topK,
    latencyMs,
    retrievalLatencyMs: latencyMs,
    totalLatencyMs: latencyMs,
    results: retrieval.results,
  });

  return {
    queryLogId,
    ...retrieval,
    latencyMs,
  };
}

export async function retrieveSimilarChunks(
  input: SearchInput,
  options?: RetrievalOptions,
): Promise<RetrievalResult> {
  const normalizedQuery = input.query.trim();

  if (!normalizedQuery) {
    throw new Error("Search query is required.");
  }

  const topK = Math.max(1, Math.min(input.topK || ragConfig.searchTopK, 20));
  const metric: SimilarityMetric = input.metric ?? options?.metric ?? "cosine";
  const queryEmbedding = await embedText(normalizedQuery, "query");
  const vectorStore = options?.vectorBackend
    ? getVectorStoreFor(options.vectorBackend)
    : getVectorStore();
  const [hits, keywordResults] = await Promise.all([
    vectorStore.search({
      embedding: queryEmbedding.embedding,
      topK,
      filters: input.filters,
      metric,
    }),
    searchKeywordChunks({
      queryText: normalizedQuery,
      topK,
      filters: input.filters,
    }),
  ]);
  const chunkMap = await fetchChunksByIds(hits.map((hit) => hit.chunkId));
  const vectorResults: SearchResult[] = hits.flatMap((hit) => {
    const chunk = chunkMap.get(hit.chunkId);
    if (!chunk) {
      return [];
    }

    return [
      {
        ...chunk,
        similarity: hit.similarity,
        distance: hit.distance,
      },
    ];
  });
  const mergedResults = fuseWithReciprocalRank(
    vectorResults,
    keywordResults,
    topK,
  );
  const results =
    typeof input.minSimilarity === "number"
      ? mergedResults.filter(
          (result) => result.similarity >= input.minSimilarity!,
        )
      : mergedResults;

  return {
    query: normalizedQuery,
    topK,
    embeddingModel: queryEmbedding.model,
    vectorBackend: vectorStore.backend,
    metric,
    retrievalMode: keywordResults.length > 0 ? "hybrid" : "vector-only",
    results,
  };
}

function fuseWithReciprocalRank(
  vectorResults: SearchResult[],
  keywordResults: SearchResult[],
  topK: number,
): SearchResult[] {
  if (keywordResults.length === 0) {
    return vectorResults.slice(0, topK);
  }

  type Candidate = {
    result: SearchResult;
    rrfScore: number;
  };

  const candidates = new Map<string, Candidate>();

  vectorResults.forEach((result, index) => {
    candidates.set(result.chunkId, {
      result,
      rrfScore: 1 / (RRF_K + index + 1),
    });
  });

  keywordResults.forEach((result, index) => {
    const contribution = 1 / (RRF_K + index + 1);
    const existing = candidates.get(result.chunkId);
    if (existing) {
      existing.rrfScore += contribution;
    } else {
      candidates.set(result.chunkId, {
        result,
        rrfScore: contribution,
      });
    }
  });

  return Array.from(candidates.values())
    .sort((left, right) => right.rrfScore - left.rrfScore)
    .slice(0, topK)
    .map((candidate) => candidate.result);
}
