import { Play } from "lucide-react";

import {
  EVALUATION_MODE_OPTIONS,
  SIMILARITY_METRIC_OPTIONS,
  VECTOR_BACKEND_OPTIONS,
} from "../constants";
import type { EvaluationConfigState } from "../hooks/use-evaluation";
import type { EvaluationMode, SimilarityMetric, VectorBackend } from "../types";
import { ActionButton } from "./action-button";
import { TopKInput } from "./top-k-input";

const SELECT_CLASS =
  "h-10 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]";
const LOCKABLE_SELECT_CLASS = `${SELECT_CLASS} disabled:cursor-not-allowed disabled:opacity-60`;
const CHECKBOX_CLASS =
  "inline-flex h-10 items-center gap-2 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm text-[#1d2721]";

type EvaluationConfigBarProps = {
  config: EvaluationConfigState;
  isRunning: boolean;
  canRun: boolean;
  onRun: () => void;
};

export function EvaluationConfigBar({
  config,
  isRunning,
  canRun,
  onRun,
}: EvaluationConfigBarProps) {
  const comparing = config.compareBackends || config.compareMetrics;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className={SELECT_CLASS}
        value={config.mode}
        onChange={(event) => config.setMode(event.target.value as EvaluationMode)}
      >
        {EVALUATION_MODE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        className={LOCKABLE_SELECT_CLASS}
        value={config.vectorBackend}
        disabled={comparing}
        aria-label="Vector backend"
        onChange={(event) =>
          config.setVectorBackend(event.target.value as VectorBackend)
        }
      >
        {VECTOR_BACKEND_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        className={LOCKABLE_SELECT_CLASS}
        value={config.metric}
        disabled={comparing}
        aria-label="Similarity metric"
        onChange={(event) =>
          config.setMetric(event.target.value as SimilarityMetric)
        }
      >
        {SIMILARITY_METRIC_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <label className={CHECKBOX_CLASS}>
        <input
          type="checkbox"
          checked={config.compareBackends}
          disabled={config.compareMetrics}
          onChange={(event) => {
            config.setCompareBackends(event.target.checked);
            if (event.target.checked) {
              config.setCompareMetrics(false);
            }
          }}
        />
        Compare backends
      </label>
      <label className={CHECKBOX_CLASS}>
        <input
          type="checkbox"
          checked={config.compareMetrics}
          disabled={config.compareBackends}
          onChange={(event) => {
            config.setCompareMetrics(event.target.checked);
            if (event.target.checked) {
              config.setCompareBackends(false);
            }
          }}
        />
        Compare metrics (cos/ip/l2)
      </label>
      <TopKInput
        className="h-10 w-24 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]"
        value={config.topK}
        onChange={config.setTopK}
        ariaLabel="Evaluation top K"
      />
      <ActionButton
        className="inline-flex h-10 items-center justify-center gap-2 bg-[#315243] px-4 text-sm font-semibold text-white transition hover:bg-[#263f35] disabled:cursor-not-allowed disabled:bg-[#95a397]"
        loading={isRunning}
        disabled={isRunning || !canRun}
        onClick={onRun}
        icon={<Play aria-hidden="true" className="h-4 w-4" />}
      >
        Run {config.mode === "rag" ? "RAG" : "retrieval"}{" "}
        {config.compareBackends ? "comparison" : "evaluation"}
      </ActionButton>
    </div>
  );
}
