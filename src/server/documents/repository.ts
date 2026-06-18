import type { PoolClient, QueryResultRow } from "pg";
import { ragConfig } from "@/server/config";
import { query, withTransaction } from "@/server/db";
import type {
  JsonRecord,
  PreparedChunk,
  SourceType,
} from "@/server/ingestion/types";
import type { PageResult } from "@/server/pagination";

export type DocumentSummary = {
  id: string;
  title: string;
  sourceType: SourceType;
  fileName: string;
  mimeType: string;
  checksum: string;
  language: string | null;
  status: "uploaded" | "processing" | "indexed" | "failed";
  metadata: JsonRecord;
  chunkCount: number;
  embeddedChunkCount: number;
  latestJobStatus: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DocumentChunkView = {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  charStart: number;
  charEnd: number;
  pageFrom: number | null;
  pageTo: number | null;
  sectionTitle: string | null;
  metadata: JsonRecord;
  embeddingModel: string | null;
  embeddingCreatedAt: string | null;
  createdAt: string;
};

export type EmbeddableChunk = {
  id: string;
  content: string;
  documentId: string;
  sourceType: SourceType;
  language: string | null;
};

export type QdrantSyncChunk = {
  id: string;
  documentId: string;
  sourceType: SourceType;
  language: string | null;
  embeddingModel: string;
  embedding: number[];
};

type DocumentRow = QueryResultRow & {
  id: string;
  title: string;
  source_type: SourceType;
  file_name: string;
  mime_type: string;
  checksum: string;
  language: string | null;
  status: DocumentSummary["status"];
  metadata: JsonRecord;
  chunk_count: number;
  embedded_chunk_count: number;
  latest_job_status: string | null;
  created_at: Date;
  updated_at: Date;
};

type ChunkRow = QueryResultRow & {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  token_count: number;
  char_start: number;
  char_end: number;
  page_from: number | null;
  page_to: number | null;
  section_title: string | null;
  metadata: JsonRecord;
  embedding_model: string | null;
  embedding_created_at: Date | null;
  created_at: Date;
};

type EmbeddableChunkRow = QueryResultRow & {
  id: string;
  content: string;
  document_id: string;
  source_type: SourceType;
  language: string | null;
};

type QdrantSyncRow = QueryResultRow & {
  id: string;
  document_id: string;
  source_type: SourceType;
  language: string | null;
  embedding_model: string;
  embedding: string;
};

export async function listDocuments(pagination: {
  limit: number;
  offset: number;
}): Promise<PageResult<DocumentSummary>> {
  const result = await query<DocumentRow & { total_count: number }>(
    `
    SELECT
      d.id,
      d.title,
      d.source_type,
      d.file_name,
      d.mime_type,
      d.checksum,
      d.language,
      d.status,
      d.metadata,
      COUNT(c.id)::int AS chunk_count,
      COUNT(c.embedding)::int AS embedded_chunk_count,
      (
        SELECT j.status
        FROM ingestion_jobs j
        WHERE j.document_id = d.id
        ORDER BY j.created_at DESC
        LIMIT 1
      ) AS latest_job_status,
      d.created_at,
      d.updated_at,
      COUNT(*) OVER()::int AS total_count
    FROM documents d
    LEFT JOIN document_chunks c ON c.document_id = d.id
    GROUP BY d.id
    ORDER BY d.updated_at DESC
    LIMIT $1 OFFSET $2
  `,
    [pagination.limit, pagination.offset],
  );

  return {
    items: result.rows.map(mapDocumentRow),
    total: result.rows[0]?.total_count ?? 0,
  };
}

export async function getDocument(documentId: string) {
  const result = await query<DocumentRow>(
    `
      SELECT
        d.id,
        d.title,
        d.source_type,
        d.file_name,
        d.mime_type,
        d.checksum,
        d.language,
        d.status,
        d.metadata,
        COUNT(c.id)::int AS chunk_count,
        COUNT(c.embedding)::int AS embedded_chunk_count,
        (
          SELECT j.status
          FROM ingestion_jobs j
          WHERE j.document_id = d.id
          ORDER BY j.created_at DESC
          LIMIT 1
        ) AS latest_job_status,
        d.created_at,
        d.updated_at
      FROM documents d
      LEFT JOIN document_chunks c ON c.document_id = d.id
      WHERE d.id = $1
      GROUP BY d.id
    `,
    [documentId],
  );

  return result.rows[0] ? mapDocumentRow(result.rows[0]) : null;
}

export async function getDocumentChunks(documentId: string) {
  const result = await query<ChunkRow>(
    `
      SELECT
        id,
        document_id,
        chunk_index,
        content,
        token_count,
        char_start,
        char_end,
        page_from,
        page_to,
        section_title,
        metadata,
        embedding_model,
        embedding_created_at,
        created_at
      FROM document_chunks
      WHERE document_id = $1
      ORDER BY chunk_index ASC
    `,
    [documentId],
  );

  return result.rows.map(mapChunkRow);
}

export async function getChunksMissingEmbeddings(documentId?: string) {
  const params: unknown[] = [ragConfig.embeddingModel];
  const documentFilter = documentId ? "AND c.document_id = $2" : "";

  if (documentId) {
    params.push(documentId);
  }

  const result = await query<EmbeddableChunkRow>(
    `
      SELECT
        c.id,
        c.content,
        c.document_id,
        d.source_type,
        d.language
      FROM document_chunks c
      INNER JOIN documents d ON d.id = c.document_id
      WHERE (
        c.embedding IS NULL
        OR c.embedding_model IS DISTINCT FROM $1
      )
      ${documentFilter}
      ORDER BY c.document_id, c.chunk_index
    `,
    params,
  );

  return result.rows.map<EmbeddableChunk>((row) => ({
    id: row.id,
    content: row.content,
    documentId: row.document_id,
    sourceType: row.source_type,
    language: row.language,
  }));
}

export async function updateChunkEmbeddings(
  chunks: Array<{ id: string; embedding: number[]; embeddingModel: string }>,
) {
  if (chunks.length === 0) {
    return;
  }

  await withTransaction(async (client) => {
    for (const chunk of chunks) {
      await client.query(
        `
          UPDATE document_chunks
          SET embedding = $2::vector,
              embedding_model = $3,
              embedding_created_at = now(),
              qdrant_synced = false,
              qdrant_synced_at = NULL
          WHERE id = $1
        `,
        [chunk.id, toPgVector(chunk.embedding), chunk.embeddingModel],
      );
    }
  });
}

export async function markChunksQdrantSynced(chunkIds: readonly string[]) {
  if (chunkIds.length === 0) {
    return;
  }

  await query(
    `
      UPDATE document_chunks
      SET qdrant_synced = true,
          qdrant_synced_at = now()
      WHERE id = ANY($1::uuid[])
    `,
    [Array.from(chunkIds)],
  );
}

export async function getChunksNeedingQdrantSync(input?: {
  documentId?: string;
  limit?: number;
}): Promise<QdrantSyncChunk[]> {
  const params: unknown[] = [];
  const filters = [
    "c.qdrant_synced = false",
    "c.embedding IS NOT NULL",
    "c.embedding_model IS NOT NULL",
  ];

  if (input?.documentId) {
    params.push(input.documentId);
    filters.push(`c.document_id = $${params.length}`);
  }

  let limitClause = "";
  if (typeof input?.limit === "number" && input.limit > 0) {
    params.push(input.limit);
    limitClause = `LIMIT $${params.length}`;
  }

  const result = await query<QdrantSyncRow>(
    `
      SELECT
        c.id,
        c.document_id,
        d.source_type,
        d.language,
        c.embedding_model,
        c.embedding::text AS embedding
      FROM document_chunks c
      INNER JOIN documents d ON d.id = c.document_id
      WHERE ${filters.join(" AND ")}
      ORDER BY c.document_id, c.chunk_index
      ${limitClause}
    `,
    params,
  );

  return result.rows.map<QdrantSyncChunk>((row) => ({
    id: row.id,
    documentId: row.document_id,
    sourceType: row.source_type,
    language: row.language,
    embeddingModel: row.embedding_model,
    embedding: parsePgVector(row.embedding),
  }));
}

export async function countChunksNeedingQdrantSync() {
  const result = await query<{ count: string }>(`
    SELECT COUNT(*)::text AS count
    FROM document_chunks
    WHERE qdrant_synced = false
      AND embedding IS NOT NULL
      AND embedding_model IS NOT NULL
  `);
  return Number.parseInt(result.rows[0]?.count ?? "0", 10);
}

export async function deleteDocument(documentId: string): Promise<boolean> {
  const result = await query<{ id: string }>(
    `DELETE FROM documents WHERE id = $1 RETURNING id`,
    [documentId],
  );
  return result.rows.length > 0;
}

export async function startIngestionRecord(input: {
  title: string;
  sourceType: SourceType;
  fileName: string;
  mimeType: string;
  checksum: string;
  language?: string;
  metadata: JsonRecord;
  configuration: JsonRecord;
}) {
  return withTransaction(async (client) => {
    const documentResult = await client.query<QueryResultRow & { id: string }>(
      `
        INSERT INTO documents (
          title,
          source_type,
          file_name,
          mime_type,
          checksum,
          language,
          status,
          metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'processing', $7::jsonb)
        ON CONFLICT (checksum)
        DO UPDATE SET
          title = EXCLUDED.title,
          source_type = EXCLUDED.source_type,
          file_name = EXCLUDED.file_name,
          mime_type = EXCLUDED.mime_type,
          language = EXCLUDED.language,
          status = 'processing',
          metadata = EXCLUDED.metadata
        RETURNING id
      `,
      [
        input.title,
        input.sourceType,
        input.fileName,
        input.mimeType,
        input.checksum,
        input.language ?? null,
        JSON.stringify(input.metadata),
      ],
    );

    const documentId = documentResult.rows[0].id;
    await client.query("DELETE FROM document_chunks WHERE document_id = $1", [
      documentId,
    ]);

    const jobResult = await client.query<QueryResultRow & { id: string }>(
      `
        INSERT INTO ingestion_jobs (
          document_id,
          status,
          started_at,
          configuration
        )
        VALUES ($1, 'running', now(), $2::jsonb)
        RETURNING id
      `,
      [documentId, JSON.stringify(input.configuration)],
    );

    return {
      documentId,
      jobId: jobResult.rows[0].id,
    };
  });
}

export async function completeIngestion(input: {
  documentId: string;
  jobId: string;
  chunks: PreparedChunk[];
  metadata: JsonRecord;
}): Promise<{ chunkIds: string[] }> {
  return withTransaction(async (client) => {
    const chunkIds: string[] = [];

    for (const chunk of input.chunks) {
      const id = await insertChunk(client, input.documentId, chunk);
      chunkIds.push(id);
    }

    await client.query(
      `
        UPDATE documents
        SET status = 'indexed',
            metadata = metadata || $2::jsonb
        WHERE id = $1
      `,
      [input.documentId, JSON.stringify(input.metadata)],
    );

    await client.query(
      `
        UPDATE ingestion_jobs
        SET status = 'completed',
            finished_at = now()
        WHERE id = $1
      `,
      [input.jobId],
    );

    return { chunkIds };
  });
}

export async function failIngestion(input: {
  documentId: string;
  jobId: string;
  errorMessage: string;
}) {
  await withTransaction(async (client) => {
    await client.query(
      `
        UPDATE documents
        SET status = 'failed'
        WHERE id = $1
      `,
      [input.documentId],
    );

    await client.query(
      `
        UPDATE ingestion_jobs
        SET status = 'failed',
            finished_at = now(),
            error_message = $2
        WHERE id = $1
      `,
      [input.jobId, input.errorMessage],
    );
  });
}

async function insertChunk(
  client: PoolClient,
  documentId: string,
  chunk: PreparedChunk,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `
      INSERT INTO document_chunks (
        document_id,
        chunk_index,
        content,
        token_count,
        char_start,
        char_end,
        page_from,
        page_to,
        section_title,
        metadata,
        embedding,
        embedding_model,
        embedding_created_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::vector, $12,
        CASE WHEN $11::vector IS NULL THEN NULL ELSE now() END
      )
      RETURNING id
    `,
    [
      documentId,
      chunk.chunkIndex,
      chunk.content,
      chunk.tokenCount,
      chunk.charStart,
      chunk.charEnd,
      chunk.pageFrom,
      chunk.pageTo,
      chunk.sectionTitle,
      JSON.stringify(chunk.metadata),
      chunk.embedding ? toPgVector(chunk.embedding) : null,
      chunk.embeddingModel ?? null,
    ],
  );

  return result.rows[0].id;
}

function parsePgVector(value: string): number[] {
  return JSON.parse(value) as number[];
}

function mapDocumentRow(row: DocumentRow): DocumentSummary {
  return {
    id: row.id,
    title: row.title,
    sourceType: row.source_type,
    fileName: row.file_name,
    mimeType: row.mime_type,
    checksum: row.checksum,
    language: row.language,
    status: row.status,
    metadata: row.metadata,
    chunkCount: row.chunk_count,
    embeddedChunkCount: row.embedded_chunk_count,
    latestJobStatus: row.latest_job_status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapChunkRow(row: ChunkRow): DocumentChunkView {
  return {
    id: row.id,
    documentId: row.document_id,
    chunkIndex: row.chunk_index,
    content: row.content,
    tokenCount: row.token_count,
    charStart: row.char_start,
    charEnd: row.char_end,
    pageFrom: row.page_from,
    pageTo: row.page_to,
    sectionTitle: row.section_title,
    metadata: row.metadata,
    embeddingModel: row.embedding_model,
    embeddingCreatedAt: row.embedding_created_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}

function toPgVector(embedding: number[]) {
  return `[${embedding.map((value) => Number(value).toFixed(8)).join(",")}]`;
}
