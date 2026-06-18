import type { EvaluationRunResult, EvaluationRunSummary } from "../types";
import { formatMetric } from "../utils";
import { Pagination } from "./pagination";

type EvaluationRunDetailsProps = {
  run: EvaluationRunSummary | null;
  results: EvaluationRunResult[];
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
};

export function EvaluationRunDetails({
  run,
  results,
  page,
  pageSize,
  total,
  isLoading,
  onPageChange,
}: EvaluationRunDetailsProps) {
  return (
    <div>
      <div className="border-b border-[#ece8dc] px-5 py-3 text-sm font-semibold text-[#1d2721]">
        {run ? `Run details: ${run.name}` : "Run details"}
      </div>
      {run ? (
        <>
          <div className="divide-y divide-[#ece8dc]">
            {results.map((result, index) => (
              <article key={result.id} className="px-5 py-4">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#677064]">
                  <span>#{(page - 1) * pageSize + index + 1}</span>
                  <span>Recall {formatMetric(result.recallAtK)}</span>
                  <span>MRR {formatMetric(result.mrr)}</span>
                  <span>SAS {formatMetric(result.semanticAnswerSimilarity)}</span>
                  <span>Grounded {formatMetric(result.groundednessScore)}</span>
                  <span>
                    Citations {formatMetric(result.citationAccuracyScore)}
                  </span>
                  <span>{result.totalLatencyMs ?? 0} ms</span>
                </div>
                <p className="text-sm leading-6 text-[#25251f]">
                  {result.question}
                </p>
                {result.generatedAnswer ? (
                  <div className="mt-3 border-l-2 border-[#315243] bg-[#fbfaf7] px-3 py-2">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#677064]">
                      Generated answer
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#25251f]">
                      {result.generatedAnswer}
                    </p>
                  </div>
                ) : null}
                <p className="mt-2 text-xs text-[#677064]">
                  Retrieved {result.retrievedChunkIds.length} chunks
                </p>
              </article>
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            disabled={isLoading}
            onPageChange={onPageChange}
          />
        </>
      ) : (
        <div className="px-5 py-6 text-sm text-[#677064]">
          Select a run to inspect per-question results.
        </div>
      )}
    </div>
  );
}
