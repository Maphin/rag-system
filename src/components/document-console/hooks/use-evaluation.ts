import { useCallback, useRef, useState } from "react";

import * as api from "../api";
import { DEFAULT_PAGE_SIZE, DEFAULT_TOP_K } from "../constants";
import type {
  EvaluationCaseSummary,
  EvaluationComparison,
  EvaluationMode,
  EvaluationRunResult,
  EvaluationRunSummary,
  SimilarityMetric,
  VectorBackend,
} from "../types";
import { splitIds } from "../utils";
import type { StatusMessage } from "./use-status-message";

export function useEvaluation({ setMessage, showError }: StatusMessage) {
  const [cases, setCases] = useState<EvaluationCaseSummary[]>([]);
  const [runs, setRuns] = useState<EvaluationRunSummary[]>([]);
  const [runsPage, setRunsPage] = useState(1);
  const [runsTotal, setRunsTotal] = useState(0);
  const [latestRun, setLatestRun] = useState<EvaluationRunSummary | null>(null);
  const [selectedRun, setSelectedRun] = useState<EvaluationRunSummary | null>(
    null,
  );
  const [selectedRunResults, setSelectedRunResults] = useState<
    EvaluationRunResult[]
  >([]);
  const [resultsPage, setResultsPage] = useState(1);
  const [resultsTotal, setResultsTotal] = useState(0);
  const [comparison, setComparison] = useState<EvaluationComparison | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingCase, setIsCreatingCase] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const runsPageRef = useRef(1);
  const resultsPageRef = useRef(1);
  const selectedRunIdRef = useRef<string | null>(null);

  const [question, setQuestion] = useState("");
  const [expectedAnswer, setExpectedAnswer] = useState("");
  const [expectedDocumentId, setExpectedDocumentId] = useState("");
  const [expectedChunkIds, setExpectedChunkIds] = useState("");

  const [topK, setTopK] = useState(DEFAULT_TOP_K);
  const [mode, setMode] = useState<EvaluationMode>("retrieval");
  const [vectorBackend, setVectorBackend] = useState<VectorBackend>("pgvector");
  const [metric, setMetric] = useState<SimilarityMetric>("cosine");
  const [compareBackends, setCompareBackends] = useState(false);
  const [compareMetrics, setCompareMetrics] = useState(false);

  const fetchRunDetail = useCallback(
    async (runId: string, targetPage: number) => {
      setIsLoadingRun(true);
      try {
        const { run, results } = await api.fetchEvaluationRun(runId, {
          page: targetPage,
          pageSize: DEFAULT_PAGE_SIZE,
        });
        setSelectedRun(run);
        setSelectedRunResults(results.items);
        setResultsTotal(results.total);
        setResultsPage(results.page);
        resultsPageRef.current = results.page;
        selectedRunIdRef.current = run.id;
      } finally {
        setIsLoadingRun(false);
      }
    },
    [],
  );

  const load = useCallback(
    async (clearMessage = true) => {
      setIsLoading(true);
      if (clearMessage) {
        setMessage(null);
      }
      try {
        const { cases: nextCases, runs: nextRuns } = await api.fetchEvaluations({
          page: runsPageRef.current,
          pageSize: DEFAULT_PAGE_SIZE,
        });
        setCases(nextCases);
        setRuns(nextRuns.items);
        setRunsTotal(nextRuns.total);
        setRunsPage(nextRuns.page);
        runsPageRef.current = nextRuns.page;
        if (nextRuns.page === 1) {
          setLatestRun(nextRuns.items[0] ?? null);
        }
      } catch (error) {
        showError(error);
      } finally {
        setIsLoading(false);
      }
    },
    [setMessage, showError],
  );

  const goToRunsPage = useCallback(
    (targetPage: number) => {
      runsPageRef.current = targetPage;
      return load();
    },
    [load],
  );

  const viewRun = useCallback(
    async (runId: string) => {
      setActiveRunId(runId);
      setMessage(null);
      try {
        await fetchRunDetail(runId, 1);
      } catch (error) {
        showError(error);
      } finally {
        setActiveRunId(null);
      }
    },
    [fetchRunDetail, setMessage, showError],
  );

  const goToResultsPage = useCallback(
    async (targetPage: number) => {
      const runId = selectedRunIdRef.current;
      if (!runId) {
        return;
      }
      setMessage(null);
      try {
        await fetchRunDetail(runId, targetPage);
      } catch (error) {
        showError(error);
      }
    },
    [fetchRunDetail, setMessage, showError],
  );

  const reloadSelectedRun = useCallback(async () => {
    const runId = selectedRunIdRef.current;
    if (!runId) {
      return;
    }
    try {
      await fetchRunDetail(runId, resultsPageRef.current);
    } catch (error) {
      showError(error);
    }
  }, [fetchRunDetail, showError]);

  const createCase = useCallback(async () => {
    if (!question.trim()) {
      setMessage("Enter an evaluation question first.");
      return;
    }

    const chunkIds = splitIds(expectedChunkIds);
    if (!expectedDocumentId && chunkIds.length === 0) {
      setMessage(
        "Choose an expected document or provide an expected chunk ID.",
      );
      return;
    }

    setIsCreatingCase(true);
    setMessage(null);
    try {
      await api.createEvaluationCase({
        question,
        expectedAnswer,
        expectedDocumentIds: expectedDocumentId ? [expectedDocumentId] : [],
        expectedChunkIds: chunkIds,
        split: "dev",
      });
      setQuestion("");
      setExpectedAnswer("");
      setExpectedDocumentId("");
      setExpectedChunkIds("");
      await load();
    } catch (error) {
      showError(error);
    } finally {
      setIsCreatingCase(false);
    }
  }, [
    question,
    expectedAnswer,
    expectedDocumentId,
    expectedChunkIds,
    load,
    setMessage,
    showError,
  ]);

  const run = useCallback(async () => {
    setIsRunning(true);
    setMessage(null);
    try {
      const comparing = compareBackends || compareMetrics;
      const response = await api.runEvaluation({
        mode,
        topK,
        vectorBackend: comparing ? undefined : vectorBackend,
        metric: comparing ? undefined : metric,
        compareBackends: compareBackends || undefined,
        compareMetrics: compareMetrics || undefined,
      });
      setComparison(response.comparison);
      runsPageRef.current = 1;
      await load();
      if (response.run) {
        await fetchRunDetail(response.run.id, 1);
      }
    } catch (error) {
      showError(error);
    } finally {
      setIsRunning(false);
    }
  }, [
    mode,
    topK,
    vectorBackend,
    metric,
    compareBackends,
    compareMetrics,
    fetchRunDetail,
    load,
    setMessage,
    showError,
  ]);

  return {
    cases,
    runs,
    runsPage,
    runsTotal,
    latestRun,
    selectedRun,
    selectedRunResults,
    resultsPage,
    resultsTotal,
    comparison,
    isLoading,
    isLoadingRun,
    isCreatingCase,
    isRunning,
    activeRunId,
    pageSize: DEFAULT_PAGE_SIZE,
    form: {
      question,
      setQuestion,
      expectedAnswer,
      setExpectedAnswer,
      expectedDocumentId,
      setExpectedDocumentId,
      expectedChunkIds,
      setExpectedChunkIds,
    },
    config: {
      topK,
      setTopK,
      mode,
      setMode,
      vectorBackend,
      setVectorBackend,
      metric,
      setMetric,
      compareBackends,
      setCompareBackends,
      compareMetrics,
      setCompareMetrics,
    },
    load,
    goToRunsPage,
    viewRun,
    goToResultsPage,
    reloadSelectedRun,
    createCase,
    run,
  };
}

export type EvaluationController = ReturnType<typeof useEvaluation>;
export type EvaluationFormState = EvaluationController["form"];
export type EvaluationConfigState = EvaluationController["config"];
