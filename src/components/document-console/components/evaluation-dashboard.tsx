import { BarChart3 } from "lucide-react";

import type { EvaluationController } from "../hooks/use-evaluation";
import type { DocumentSummary } from "../types";
import { ComparisonBanner } from "./comparison-banner";
import { EvaluationCaseForm } from "./evaluation-case-form";
import { EvaluationConfigBar } from "./evaluation-config-bar";
import { EvaluationRunDetails } from "./evaluation-run-details";
import { EvaluationRunsList } from "./evaluation-runs-list";
import { EvaluationSummary } from "./evaluation-summary";

type EvaluationDashboardProps = {
  evaluation: EvaluationController;
  documents: DocumentSummary[];
};

export function EvaluationDashboard({
  evaluation,
  documents,
}: EvaluationDashboardProps) {
  return (
    <section className="border border-[#d8d4c6] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#e4e0d3] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 aria-hidden="true" className="h-5 w-5 text-[#315243]" />
          <div>
            <h2 className="text-base font-semibold text-[#1d2721]">
              Evaluation dashboard
            </h2>
            <p className="text-sm text-[#677064]">
              Benchmark retrieval quality with Recall@k and MRR.
            </p>
          </div>
        </div>
        <EvaluationConfigBar
          config={evaluation.config}
          isRunning={evaluation.isRunning}
          canRun={evaluation.cases.length > 0}
          onRun={() => void evaluation.run()}
        />
      </div>

      <div className="grid gap-0 lg:grid-cols-[380px_1fr]">
        <EvaluationCaseForm
          form={evaluation.form}
          documents={documents}
          isCreating={evaluation.isCreatingCase}
          onSubmit={() => void evaluation.createCase()}
        />

        <div>
          <EvaluationSummary
            caseCount={evaluation.cases.length}
            latestRun={evaluation.latestRun}
          />
          {evaluation.comparison ? (
            <ComparisonBanner comparison={evaluation.comparison} />
          ) : null}

          <div className="grid gap-0 xl:grid-cols-[1fr_1fr]">
            <EvaluationRunsList
              runs={evaluation.runs}
              activeRunId={evaluation.activeRunId}
              page={evaluation.runsPage}
              pageSize={evaluation.pageSize}
              total={evaluation.runsTotal}
              isLoading={evaluation.isLoading}
              onView={(runId) => void evaluation.viewRun(runId)}
              onPageChange={(target) => void evaluation.goToRunsPage(target)}
            />
            <EvaluationRunDetails
              run={evaluation.selectedRun}
              results={evaluation.selectedRunResults}
              page={evaluation.resultsPage}
              pageSize={evaluation.pageSize}
              total={evaluation.resultsTotal}
              isLoading={evaluation.isLoadingRun}
              onPageChange={(target) => void evaluation.goToResultsPage(target)}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
