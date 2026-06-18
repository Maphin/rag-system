import type { QueryResultRow } from "pg";
import { query, withTransaction } from "@/server/db";
import { toPgVector } from "@/server/embeddings/embedding-service";
import { appendChunkFilterSql } from "@/server/retrieval/filter-sql";
import type {
  SimilarityMetric,
  VectorBackend,
  VectorPoint,
  VectorSearchHit,
  VectorSearchInput,
  VectorStore,
} from "./types";

type SearchRow = QueryResultRow & {
  chunk_id: string;
  similarity: number;
  distance: number;
};

type MetricSql = {
  operator: string;
  distanceExpr: (vectorParam: string) => string;
  similarityExpr: (vectorParam: string) => string;
};

const METRIC_SQL: Record<SimilarityMetric, MetricSql> = {
  cosine: {
    operator: "<=>",
    distanceExpr: (p) => `c.embedding <=> ${p}::vector`,
    similarityExpr: (p) => `1 - (c.embedding <=> ${p}::vector)`,
  },
  ip: {
    operator: "<#>",
    distanceExpr: (p) => `c.embedding <#> ${p}::vector`,
    similarityExpr: (p) => `-(c.embedding <#> ${p}::vector)`,
  },
  l2: {
    operator: "<->",
    distanceExpr: (p) => `c.embedding <-> ${p}::vector`,
    similarityExpr: (p) => `1.0 / (1.0 + (c.embedding <-> ${p}::vector))`,
  },
};

export class PgVectorStore implements VectorStore {
  readonly backend: VectorBackend = "pgvector";

  async ensureCollection(): Promise<void> {
  }

  async upsert(points: VectorPoint[]): Promise<void> {
    if (points.length === 0) {
      return;
    }

    await withTransaction(async (client) => {
      for (const point of points) {
        await client.query(
          `
            UPDATE document_chunks
            SET embedding = $2::vector,
                embedding_model = $3,
                embedding_created_at = now()
            WHERE id = $1
          `,
          [point.id, toPgVector(point.vector), point.payload.embeddingModel],
        );
      }
    });
  }

  async search(input: VectorSearchInput): Promise<VectorSearchHit[]> {
    const metric = input.metric ?? "cosine";
    const sql = METRIC_SQL[metric];
    const params: unknown[] = [toPgVector(input.embedding)];
    const whereClauses = ["c.embedding IS NOT NULL"];

    appendChunkFilterSql(whereClauses, params, input.filters);

    params.push(input.topK);
    const limitParam = params.length;

    const result = await query<SearchRow>(
      `
        SELECT
          c.id AS chunk_id,
          ${sql.distanceExpr("$1")} AS distance,
          ${sql.similarityExpr("$1")} AS similarity
        FROM document_chunks c
        INNER JOIN documents d ON d.id = c.document_id
        WHERE ${whereClauses.join(" AND ")}
        ORDER BY ${sql.distanceExpr("$1")}
        LIMIT $${limitParam}
      `,
      params,
    );

    return result.rows.map((row) => ({
      chunkId: row.chunk_id,
      similarity: Number(row.similarity),
      distance: Number(row.distance),
    }));
  }

  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await query(
      `
        UPDATE document_chunks
        SET embedding = NULL,
            embedding_model = NULL,
            embedding_created_at = NULL
        WHERE id = ANY($1::uuid[])
      `,
      [ids],
    );
  }

  async deleteByDocument(documentId: string): Promise<void> {
    await query(
      `
        UPDATE document_chunks
        SET embedding = NULL,
            embedding_model = NULL,
            embedding_created_at = NULL
        WHERE document_id = $1
      `,
      [documentId],
    );
  }
}

