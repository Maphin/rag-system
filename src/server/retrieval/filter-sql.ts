import type { SourceType } from "@/server/ingestion/types";

export type ChunkFilterFields = {
  documentIds?: string[];
  sourceType?: SourceType;
  language?: string;
};

export function appendChunkFilterSql(
  whereClauses: string[],
  params: unknown[],
  filters?: ChunkFilterFields,
) {
  if (filters?.documentIds?.length) {
    params.push(filters.documentIds);
    whereClauses.push(`c.document_id = ANY($${params.length}::uuid[])`);
  }

  if (filters?.sourceType) {
    params.push(filters.sourceType);
    whereClauses.push(`d.source_type = $${params.length}`);
  }

  if (filters?.language) {
    params.push(filters.language);
    whereClauses.push(`d.language = $${params.length}`);
  }
}
