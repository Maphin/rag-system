import type { EvaluationRunSummary } from "../types";
import { formatMetric } from "../utils";
import { MetricCard } from "./metric-card";

type EvaluationSummaryProps = {
  caseCount: number;
  latestRun: EvaluationRunSummary | null;
};

export function EvaluationSummary({
  caseCount,
  latestRun,
}: EvaluationSummaryProps) {
  return (
    <div className="grid gap-3 border-b border-[#ece8dc] px-5 py-4 sm:grid-cols-3 xl:grid-cols-5">
      <MetricCard label="Benchmark cases" value={caseCount.toString()} />
      <MetricCard
        label="Latest Recall@k"
        value={formatMetric(latestRun?.averageRecallAtK)}
      />
      <MetricCard label="Latest MRR" value={formatMetric(latestRun?.averageMrr)} />
      <MetricCard
        label="Answer correctness"
        value={formatMetric(latestRun?.averageSemanticAnswerSimilarity)}
      />
      <MetricCard
        label="Citation accuracy"
        value={formatMetric(latestRun?.averageCitationAccuracy)}
      />
    </div>
  );
}
