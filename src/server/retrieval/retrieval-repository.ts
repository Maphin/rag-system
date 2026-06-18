import type { QueryResultRow } from "pg";
import { query, withTransaction } from "@/server/db";
import type {
  SimilarityMetric,
  VectorBackend,
} from "@/server/vector-store/types";
import { appendChunkFilterSql } from "./filter-sql";
import type { RetrievalMode, SearchFilters, SearchResult } from "./types";

type SearchRow = QueryResultRow & {
  chunk_id: string;
  document_id: string;
  document_title: string;
  file_name: string;
  source_type: SearchResult["sourceType"];
  language: string | null;
  chunk_index: number;
  content: string;
  token_count: number;
  page_from: number | null;
  page_to: number | null;
  section_title: string | null;
  distance: number;
  similarity: number;
  embedding_model: string | null;
};

const FTS_CONFIG = "simple";

export async function fetchChunksByIds(
  ids: readonly string[],
): Promise<Map<string, SearchResult>> {
  const map = new Map<string, SearchResult>();

  if (ids.length === 0) {
    return map;
  }

  const result = await query<SearchRow>(
    `
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.title AS document_title,
        d.file_name,
        d.source_type,
        d.language,
        c.chunk_index,
        c.content,
        c.token_count,
        c.page_from,
        c.page_to,
        c.section_title,
        0::double precision AS distance,
        0::double precision AS similarity,
        c.embedding_model
      FROM document_chunks c
      INNER JOIN documents d ON d.id = c.document_id
      WHERE c.id = ANY($1::uuid[])
    `,
    [Array.from(ids)],
  );

  for (const row of result.rows) {
    map.set(row.chunk_id, mapSearchRow(row));
  }

  return map;
}

export async function searchKeywordChunks(input: {
  queryText: string;
  topK: number;
  filters?: SearchFilters;
}): Promise<SearchResult[]> {
  const normalizedQuery = input.queryText.trim();
  if (!normalizedQuery) {
    return [];
  }

  const params: unknown[] = [normalizedQuery];
  const whereClauses = [
    `c.content_tsv @@ websearch_to_tsquery('${FTS_CONFIG}', $1)`,
  ];

  appendChunkFilterSql(whereClauses, params, input.filters);

  params.push(input.topK);
  const limitParam = params.length;

  const result = await query<SearchRow>(
    `
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.title AS document_title,
        d.file_name,
        d.source_type,
        d.language,
        c.chunk_index,
        c.content,
        c.token_count,
        c.page_from,
        c.page_to,
        c.section_title,
        0::double precision AS distance,
        ts_rank_cd(c.content_tsv, websearch_to_tsquery('${FTS_CONFIG}', $1))::double precision AS similarity,
        c.embedding_model
      FROM document_chunks c
      INNER JOIN documents d ON d.id = c.document_id
      WHERE ${whereClauses.join(" AND ")}
      ORDER BY similarity DESC
      LIMIT $${limitParam}
    `,
    params,
  );

  return result.rows.map(mapSearchRow);
}

export async function createSearchLog(input: {
  queryType?: "search" | "qa";
  queryText: string;
  embeddingModel: string;
  similarityMetric?: SimilarityMetric;
  retrievalMode?: RetrievalMode;
  vectorBackend?: VectorBackend;
  generationModel?: string;
  topK: number;
  latencyMs: number;
  retrievalLatencyMs?: number;
  generationLatencyMs?: number;
  totalLatencyMs?: number;
  answerText?: string;
  results: SearchResult[];
  includedInPrompt?: boolean;
  citedChunkIds?: Set<string>;
}) {
  return withTransaction(async (client) => {
    const logResult = await client.query<QueryResultRow & { id: string }>(
      `
        INSERT INTO query_logs (
          query_text,
          query_type,
          embedding_model,
          generation_model,
          top_k,
          similarity_metric,
          retrieval_mode,
          latency_ms,
          retrieval_latency_ms,
          generation_latency_ms,
          total_latency_ms,
          answer_text,
          vector_backend,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'completed')
        RETURNING id
      `,
      [
        input.queryText,
        input.queryType ?? "search",
        input.embeddingModel,
        input.generationModel ?? null,
        input.topK,
        input.similarityMetric ?? "cosine",
        input.retrievalMode ?? null,
        input.latencyMs,
        input.retrievalLatencyMs ?? null,
        input.generationLatencyMs ?? null,
        input.totalLatencyMs ?? input.latencyMs,
        input.answerText ?? null,
        input.vectorBackend ?? null,
      ],
    );

    const queryLogId = logResult.rows[0].id;

    for (const [index, result] of input.results.entries()) {
      await client.query(
        `
          INSERT INTO query_sources (
            query_log_id,
            chunk_id,
            rank,
            similarity_score,
            included_in_prompt,
            cited_in_answer
          )
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          queryLogId,
          result.chunkId,
          index + 1,
          result.similarity,
          input.includedInPrompt ?? false,
          input.citedChunkIds?.has(result.chunkId) ?? false,
        ],
      );
    }

    return queryLogId;
  });
}

function mapSearchRow(row: SearchRow): SearchResult {
  return {
    chunkId: row.chunk_id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    fileName: row.file_name,
    sourceType: row.source_type,
    language: row.language,
    chunkIndex: row.chunk_index,
    content: row.content,
    tokenCount: row.token_count,
    pageFrom: row.page_from,
    pageTo: row.page_to,
    sectionTitle: row.section_title,
    distance: Number(row.distance),
    similarity: Number(row.similarity),
    embeddingModel: row.embedding_model,
  };
}
