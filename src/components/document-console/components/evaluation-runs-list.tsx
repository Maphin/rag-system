import type { EvaluationRunSummary } from "../types";
import { formatMetric } from "../utils";
import { ActionButton } from "./action-button";
import { Pagination } from "./pagination";

type EvaluationRunsListProps = {
  runs: EvaluationRunSummary[];
  activeRunId: string | null;
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onView: (runId: string) => void;
  onPageChange: (page: number) => void;
};

export function EvaluationRunsList({
  runs,
  activeRunId,
  page,
  pageSize,
  total,
  isLoading,
  onView,
  onPageChange,
}: EvaluationRunsListProps) {
  return (
    <div className="border-b border-[#ece8dc] xl:border-b-0 xl:border-r">
      <div className="border-b border-[#ece8dc] px-5 py-3 text-sm font-semibold text-[#1d2721]">
        Recent runs
      </div>
      {runs.length === 0 ? (
        <div className="px-5 py-6 text-sm text-[#677064]">
          No evaluation runs yet.
        </div>
      ) : (
        <div className="divide-y divide-[#ece8dc]">
          {runs.map((run) => (
            <article key={run.id} className="px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#20211d]">
                    {run.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#677064]">
                    {run.caseCount} cases · top-
                    {run.configuration.topK ?? "?"} ·{" "}
                    {run.configuration.mode === "rag" ? "RAG" : "retrieval"} ·{" "}
                    {run.configuration.vectorBackend ?? "pgvector"}
                    {run.comparisonGroup ? " · paired" : ""} ·{" "}
                    {Math.round(run.averageTotalLatencyMs ?? 0)} ms avg
                  </p>
                </div>
                <ActionButton
                  className="inline-flex h-8 items-center gap-1 border border-[#b8b2a0] px-3 text-xs font-semibold text-[#25251f] transition hover:bg-[#efede4] disabled:cursor-not-allowed disabled:opacity-60"
                  loading={activeRunId === run.id}
                  disabled={activeRunId === run.id}
                  spinnerClassName="h-3.5 w-3.5"
                  onClick={() => onView(run.id)}
                >
                  View
                </ActionButton>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-[#677064]">
                <span>Recall {formatMetric(run.averageRecallAtK)}</span>
                <span>MRR {formatMetric(run.averageMrr)}</span>
                <span>SAS {formatMetric(run.averageSemanticAnswerSimilarity)}</span>
                <span>Citations {formatMetric(run.averageCitationAccuracy)}</span>
                <span>{run.status}</span>
              </div>
            </article>
          ))}
        </div>
      )}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        disabled={isLoading}
        onPageChange={onPageChange}
      />
    </div>
  );
}
