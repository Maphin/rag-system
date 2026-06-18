import type { DiffRow, EvaluationRunDetail } from "../types";

export function buildComparisonDiff(runs: EvaluationRunDetail[]): DiffRow[] {
  if (runs.length < 2) return [];

  const caseIds = new Set<string>();
  for (const run of runs) {
    for (const result of run.results) {
      caseIds.add(result.evaluationCaseId);
    }
  }

  const rows: DiffRow[] = [];
  for (const caseId of caseIds) {
    const byBackend = runs.map((run) => {
      const result = run.results.find(
        (item) => item.evaluationCaseId === caseId,
      );
      return {
        runId: run.id,
        chunkIds: result?.retrievedChunkIds ?? [],
      };
    });
    const reference = new Set(byBackend[0].chunkIds);
    const parity = byBackend.every(
      (cell) =>
        cell.chunkIds.length === reference.size &&
        cell.chunkIds.every((id) => reference.has(id)),
    );
    const question =
      runs
        .flatMap((run) => run.results)
        .find((result) => result.evaluationCaseId === caseId)?.question ?? "";
    rows.push({ evaluationCaseId: caseId, question, byBackend, parity });
  }

  return rows;
}
