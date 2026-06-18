import type { EvaluationComparison } from "../types";
import { buildComparisonDiff, formatMetric } from "../utils";

type ComparisonBannerProps = {
  comparison: EvaluationComparison;
};

export function ComparisonBanner({ comparison }: ComparisonBannerProps) {
  if (comparison.runs.length === 0) {
    return null;
  }

  const diffRows = buildComparisonDiff(comparison.runs);
  const parityHits = diffRows.filter((row) => row.parity).length;

  return (
    <div className="border-b border-[#ece8dc] bg-[#f3f0e6] px-5 py-4">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#315243]">
        Backend comparison · group {comparison.groupId.slice(0, 8)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {comparison.runs.map((run) => (
          <div
            key={run.id}
            className="border border-[#d8d4c6] bg-white px-4 py-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#1d2721]">
                {run.configuration.vectorBackend ?? "unknown"}
              </span>
              <span className="text-xs text-[#677064]">{run.status}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[#677064]">
              <span>Recall {formatMetric(run.averageRecallAtK)}</span>
              <span>MRR {formatMetric(run.averageMrr)}</span>
              <span>
                SAS {formatMetric(run.averageSemanticAnswerSimilarity)}
              </span>
              <span>Grounded {formatMetric(run.averageGroundedness)}</span>
              <span className="col-span-2">
                {Math.round(run.averageTotalLatencyMs ?? 0)} ms avg latency
              </span>
            </div>
          </div>
        ))}
      </div>
      {diffRows.length > 0 ? (
        <div className="mt-4 border border-[#d8d4c6] bg-white">
          <div className="flex items-center justify-between border-b border-[#ece8dc] px-4 py-2 text-xs font-medium text-[#1d2721]">
            <span>Per-case retrieval parity</span>
            <span className="text-[#677064]">
              {parityHits} / {diffRows.length} identical chunk sets
            </span>
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#fbfaf7] text-left text-[#677064]">
                <tr>
                  <th className="px-3 py-2 font-medium">Case</th>
                  {comparison.runs.map((run) => (
                    <th key={run.id} className="px-3 py-2 font-medium">
                      {run.configuration.vectorBackend ?? "unknown"} hits
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">Parity</th>
                </tr>
              </thead>
              <tbody>
                {diffRows.map((row) => (
                  <tr
                    key={row.evaluationCaseId}
                    className="border-t border-[#ece8dc] align-top"
                  >
                    <td className="px-3 py-2 text-[#1d2721]">{row.question}</td>
                    {row.byBackend.map((cell) => (
                      <td
                        key={cell.runId}
                        className="px-3 py-2 font-mono text-[10px] text-[#25251f]"
                      >
                        {cell.chunkIds.length === 0
                          ? "—"
                          : cell.chunkIds
                              .map((id) => id.slice(0, 8))
                              .join(", ")}
                      </td>
                    ))}
                    <td
                      className={`px-3 py-2 font-medium ${
                        row.parity ? "text-[#315243]" : "text-[#a35226]"
                      }`}
                    >
                      {row.parity ? "✓" : "✗"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
