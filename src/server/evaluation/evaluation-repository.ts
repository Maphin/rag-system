import type { QueryResultRow } from "pg";
import { query, withTransaction } from "@/server/db";
import type { JsonRecord } from "@/server/ingestion/types";
import type { PageResult } from "@/server/pagination";
import type {
  EvaluationCase,
  EvaluationConfiguration,
  EvaluationResult,
  EvaluationRunDetail,
  EvaluationRunStatus,
  EvaluationRunSummary,
  ExperimentKind,
} from "./types";

type EvaluationCaseRow = QueryResultRow & {
  id: string;
  question: string;
  expected_answer: string | null;
  expected_document_ids: string[] | null;
  expected_chunk_ids: string[] | null;
  split: string;
  notes: string | null;
  created_at: Date;
};

type EvaluationRunRow = QueryResultRow & {
  id: string;
  name: string;
  description: string | null;
  configuration: JsonRecord;
  status: EvaluationRunStatus;
  experiment_kind: ExperimentKind | null;
  indexing_time_ms: number | null;
  storage_size_mb: number | null;
  started_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
  comparison_group: string | null;
  case_count: number;
  average_recall_at_k: number | null;
  average_mrr: number | null;
  average_ndcg_at_3: number | null;
  average_ndcg_at_5: number | null;
  average_semantic_answer_similarity: number | null;
  average_token_overlap_f1: number | null;
  average_groundedness: number | null;
  average_citation_accuracy: number | null;
  average_retrieval_latency_ms: number | null;
  average_generation_latency_ms: number | null;
  average_total_latency_ms: number | null;
};

type EvaluationResultRow = QueryResultRow & {
  id: string;
  evaluation_run_id: string;
  evaluation_case_id: string;
  question: string;
  expected_document_ids: string[] | null;
  expected_chunk_ids: string[] | null;
  retrieved_chunk_ids: string[] | null;
  generated_answer: string | null;
  generation_model: string | null;
  query_log_id: string | null;
  recall_at_k: number | null;
  mrr: number | null;
  ndcg_at_3: number | null;
  ndcg_at_5: number | null;
  semantic_answer_similarity: number | null;
  token_overlap_f1: number | null;
  groundedness_score: number | null;
  citation_accuracy_score: number | null;
  retrieval_latency_ms: number | null;
  generation_latency_ms: number | null;
  total_latency_ms: number | null;
  notes: JsonRecord;
  created_at: Date;
};

export async function listEvaluationCases() {
  const result = await query<EvaluationCaseRow>(`
    SELECT
      id,
      question,
      expected_answer,
      expected_document_ids,
      expected_chunk_ids,
      split,
      notes,
      created_at
    FROM evaluation_cases
    ORDER BY created_at DESC
  `);

  return result.rows.map(mapEvaluationCaseRow);
}

export async function createEvaluationCase(input: {
  question: string;
  expectedAnswer?: string | null;
  expectedDocumentIds: string[];
  expectedChunkIds: string[];
  split: string;
  notes?: string | null;
}) {
  const result = await query<EvaluationCaseRow>(
    `
      INSERT INTO evaluation_cases (
        question,
        expected_answer,
        expected_document_ids,
        expected_chunk_ids,
        split,
        notes
      )
      VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6)
      RETURNING
        id,
        question,
        expected_answer,
        expected_document_ids,
        expected_chunk_ids,
        split,
        notes,
        created_at
    `,
    [
      input.question,
      input.expectedAnswer ?? null,
      JSON.stringify(input.expectedDocumentIds),
      JSON.stringify(input.expectedChunkIds),
      input.split,
      input.notes ?? null,
    ],
  );

  return mapEvaluationCaseRow(result.rows[0]);
}

export async function listEvaluationRuns(pagination: {
  limit: number;
  offset: number;
}): Promise<PageResult<EvaluationRunSummary>> {
  const result = await query<EvaluationRunRow & { total_count: number }>(
    evaluationRunSummarySql({
      selectExtra: ",\n      COUNT(*) OVER()::int AS total_count",
      tail: "LIMIT $1 OFFSET $2",
    }),
    [pagination.limit, pagination.offset],
  );

  return {
    items: result.rows.map(mapEvaluationRunRow),
    total: result.rows[0]?.total_count ?? 0,
  };
}

export async function createEvaluationRun(input: {
  name: string;
  description?: string | null;
  configuration: EvaluationConfiguration;
  comparisonGroup?: string | null;
  experimentKind?: ExperimentKind | null;
  indexingTimeMs?: number | null;
  storageSizeMb?: number | null;
}) {
  const result = await query<QueryResultRow & { id: string }>(
    `
      INSERT INTO evaluation_runs (
        name,
        description,
        configuration,
        status,
        started_at,
        comparison_group,
        experiment_kind,
        indexing_time_ms,
        storage_size_mb
      )
      VALUES ($1, $2, $3::jsonb, 'running', now(), $4, $5, $6, $7)
      RETURNING id
    `,
    [
      input.name,
      input.description ?? null,
      JSON.stringify(input.configuration),
      input.comparisonGroup ?? null,
      input.experimentKind ?? null,
      input.indexingTimeMs ?? null,
      input.storageSizeMb ?? null,
    ],
  );

  return result.rows[0].id;
}

export async function attachRunStorageMetrics(input: {
  runId: string;
  indexingTimeMs?: number | null;
  storageSizeMb?: number | null;
}) {
  await query(
    `
      UPDATE evaluation_runs
      SET indexing_time_ms = COALESCE($2, indexing_time_ms),
          storage_size_mb  = COALESCE($3, storage_size_mb)
      WHERE id = $1
    `,
    [input.runId, input.indexingTimeMs ?? null, input.storageSizeMb ?? null],
  );
}

export type EvaluationResultInput = {
  evaluationCaseId: string;
  retrievedChunkIds: string[];
  generatedAnswer?: string | null;
  generationModel?: string | null;
  queryLogId?: string | null;
  recallAtK: number | null;
  mrr: number | null;
  ndcgAt3: number | null;
  ndcgAt5: number | null;
  semanticAnswerSimilarity?: number | null;
  tokenOverlapF1?: number | null;
  groundednessScore?: number | null;
  citationAccuracyScore?: number | null;
  retrievalLatencyMs: number;
  generationLatencyMs?: number | null;
  totalLatencyMs: number;
  notes: JsonRecord;
};

export async function completeEvaluationRun(input: {
  runId: string;
  results: EvaluationResultInput[];
}) {
  await withTransaction(async (client) => {
    for (const result of input.results) {
      await client.query(
        `
          INSERT INTO evaluation_results (
            evaluation_run_id,
            evaluation_case_id,
            retrieved_chunk_ids,
            generated_answer,
            generation_model,
            query_log_id,
            recall_at_k,
            mrr,
            ndcg_at_3,
            ndcg_at_5,
            semantic_answer_similarity,
            token_overlap_f1,
            groundedness_score,
            citation_accuracy_score,
            retrieval_latency_ms,
            generation_latency_ms,
            total_latency_ms,
            notes
          )
          VALUES (
            $1, $2, $3::jsonb, $4, $5, $6,
            $7, $8, $9, $10,
            $11, $12, $13, $14,
            $15, $16, $17, $18::jsonb
          )
        `,
        [
          input.runId,
          result.evaluationCaseId,
          JSON.stringify(result.retrievedChunkIds),
          result.generatedAnswer ?? null,
          result.generationModel ?? null,
          result.queryLogId ?? null,
          result.recallAtK,
          result.mrr,
          result.ndcgAt3,
          result.ndcgAt5,
          result.semanticAnswerSimilarity ?? null,
          result.tokenOverlapF1 ?? null,
          result.groundednessScore ?? null,
          result.citationAccuracyScore ?? null,
          result.retrievalLatencyMs,
          result.generationLatencyMs ?? null,
          result.totalLatencyMs,
          JSON.stringify(result.notes),
        ],
      );
    }

    await client.query(
      `
        UPDATE evaluation_runs
        SET status = 'completed',
            finished_at = now()
        WHERE id = $1
      `,
      [input.runId],
    );
  });
}

export async function failEvaluationRun(input: {
  runId: string;
  errorMessage: string;
}) {
  await query(
    `
      UPDATE evaluation_runs
      SET status = 'failed',
          finished_at = now(),
          configuration = configuration || $2::jsonb
      WHERE id = $1
    `,
    [input.runId, JSON.stringify({ error: input.errorMessage })],
  );
}

export async function getEvaluationRun(runId: string) {
  const runResult = await query<EvaluationRunRow>(
    evaluationRunSummarySql({ whereClause: "WHERE r.id = $1" }),
    [runId],
  );

  if (!runResult.rows[0]) {
    return null;
  }

  const results = await query<EvaluationResultRow>(
    `
      ${evaluationResultsSql()}
      WHERE er.evaluation_run_id = $1
      ORDER BY er.created_at ASC
    `,
    [runId],
  );

  return {
    ...mapEvaluationRunRow(runResult.rows[0]),
    results: results.rows.map(mapEvaluationResultRow),
  } satisfies EvaluationRunDetail;
}

export async function getEvaluationRunSummary(
  runId: string,
): Promise<EvaluationRunSummary | null> {
  const result = await query<EvaluationRunRow>(
    evaluationRunSummarySql({ whereClause: "WHERE r.id = $1" }),
    [runId],
  );

  return result.rows[0] ? mapEvaluationRunRow(result.rows[0]) : null;
}

export async function getEvaluationRunResults(
  runId: string,
  pagination: { limit: number; offset: number },
): Promise<PageResult<EvaluationResult>> {
  const result = await query<EvaluationResultRow & { total_count: number }>(
    `
      ${evaluationResultsSql(",\n        COUNT(*) OVER()::int AS total_count")}
      WHERE er.evaluation_run_id = $1
      ORDER BY er.created_at ASC
      LIMIT $2 OFFSET $3
    `,
    [runId, pagination.limit, pagination.offset],
  );

  return {
    items: result.rows.map(mapEvaluationResultRow),
    total: result.rows[0]?.total_count ?? 0,
  };
}

function evaluationResultsSql(selectExtra = "") {
  return `
    SELECT
      er.id,
      er.evaluation_run_id,
      er.evaluation_case_id,
      ec.question,
      ec.expected_document_ids,
      ec.expected_chunk_ids,
      er.retrieved_chunk_ids,
      er.generated_answer,
      er.generation_model,
      er.query_log_id,
      er.recall_at_k,
      er.mrr,
      er.ndcg_at_3,
      er.ndcg_at_5,
      er.semantic_answer_similarity,
      er.token_overlap_f1,
      er.groundedness_score,
      er.citation_accuracy_score,
      er.retrieval_latency_ms,
      er.generation_latency_ms,
      er.total_latency_ms,
      er.notes,
      er.created_at${selectExtra}
    FROM evaluation_results er
    INNER JOIN evaluation_cases ec ON ec.id = er.evaluation_case_id
  `;
}

function evaluationRunSummarySql(
  options: { whereClause?: string; selectExtra?: string; tail?: string } = {},
) {
  const { whereClause = "", selectExtra = "", tail = "" } = options;

  return `
    SELECT
      r.id,
      r.name,
      r.description,
      r.configuration,
      r.status,
      r.started_at,
      r.finished_at,
      r.created_at,
      r.comparison_group,
      r.experiment_kind,
      r.indexing_time_ms,
      r.storage_size_mb,
      COUNT(er.id)::int AS case_count,
      AVG(er.recall_at_k)::double precision AS average_recall_at_k,
      AVG(er.mrr)::double precision AS average_mrr,
      AVG(er.ndcg_at_3)::double precision AS average_ndcg_at_3,
      AVG(er.ndcg_at_5)::double precision AS average_ndcg_at_5,
      AVG(er.semantic_answer_similarity)::double precision AS average_semantic_answer_similarity,
      AVG(er.token_overlap_f1)::double precision AS average_token_overlap_f1,
      AVG(er.groundedness_score)::double precision AS average_groundedness,
      AVG(er.citation_accuracy_score)::double precision AS average_citation_accuracy,
      AVG(er.retrieval_latency_ms)::double precision AS average_retrieval_latency_ms,
      AVG(er.generation_latency_ms)::double precision AS average_generation_latency_ms,
      AVG(er.total_latency_ms)::double precision AS average_total_latency_ms${selectExtra}
    FROM evaluation_runs r
    LEFT JOIN evaluation_results er ON er.evaluation_run_id = r.id
    ${whereClause}
    GROUP BY r.id
    ORDER BY r.created_at DESC
    ${tail}
  `;
}

export async function listEvaluationRunIdsInComparisonGroup(
  groupId: string,
): Promise<string[]> {
  const result = await query<{ id: string }>(
    `
      SELECT id
      FROM evaluation_runs
      WHERE comparison_group = $1
      ORDER BY created_at ASC
    `,
    [groupId],
  );
  return result.rows.map((row) => row.id);
}

function mapEvaluationCaseRow(row: EvaluationCaseRow): EvaluationCase {
  return {
    id: row.id,
    question: row.question,
    expectedAnswer: row.expected_answer,
    expectedDocumentIds: row.expected_document_ids ?? [],
    expectedChunkIds: row.expected_chunk_ids ?? [],
    split: row.split,
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
  };
}

function asNumber(value: number | null): number | null {
  return value === null ? null : Number(value);
}

function mapEvaluationRunRow(row: EvaluationRunRow): EvaluationRunSummary {
  const configuration = {
    ...row.configuration,
    vectorBackend: row.configuration.vectorBackend ?? "pgvector",
  };

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    configuration,
    status: row.status,
    experimentKind: row.experiment_kind,
    indexingTimeMs: row.indexing_time_ms,
    storageSizeMb: asNumber(row.storage_size_mb),
    startedAt: row.started_at?.toISOString() ?? null,
    finishedAt: row.finished_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    comparisonGroup: row.comparison_group,
    caseCount: row.case_count,
    averageRecallAtK: asNumber(row.average_recall_at_k),
    averageMrr: asNumber(row.average_mrr),
    averageNdcgAt3: asNumber(row.average_ndcg_at_3),
    averageNdcgAt5: asNumber(row.average_ndcg_at_5),
    averageSemanticAnswerSimilarity: asNumber(row.average_semantic_answer_similarity),
    averageTokenOverlapF1: asNumber(row.average_token_overlap_f1),
    averageGroundedness: asNumber(row.average_groundedness),
    averageCitationAccuracy: asNumber(row.average_citation_accuracy),
    averageRetrievalLatencyMs: asNumber(row.average_retrieval_latency_ms),
    averageGenerationLatencyMs: asNumber(row.average_generation_latency_ms),
    averageTotalLatencyMs: asNumber(row.average_total_latency_ms),
  };
}

function mapEvaluationResultRow(row: EvaluationResultRow): EvaluationResult {
  return {
    id: row.id,
    evaluationRunId: row.evaluation_run_id,
    evaluationCaseId: row.evaluation_case_id,
    question: row.question,
    expectedDocumentIds: row.expected_document_ids ?? [],
    expectedChunkIds: row.expected_chunk_ids ?? [],
    retrievedChunkIds: row.retrieved_chunk_ids ?? [],
    generatedAnswer: row.generated_answer,
    generationModel: row.generation_model,
    queryLogId: row.query_log_id,
    recallAtK: asNumber(row.recall_at_k),
    mrr: asNumber(row.mrr),
    ndcgAt3: asNumber(row.ndcg_at_3),
    ndcgAt5: asNumber(row.ndcg_at_5),
    semanticAnswerSimilarity: asNumber(row.semantic_answer_similarity),
    tokenOverlapF1: asNumber(row.token_overlap_f1),
    groundednessScore: asNumber(row.groundedness_score),
    citationAccuracyScore: asNumber(row.citation_accuracy_score),
    retrievalLatencyMs: row.retrieval_latency_ms,
    generationLatencyMs: row.generation_latency_ms,
    totalLatencyMs: row.total_latency_ms,
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
  };
}
