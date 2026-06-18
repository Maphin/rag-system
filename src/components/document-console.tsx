"use client";

import { useCallback, useEffect, useState } from "react";

import {
  AddDocumentForm,
  ConsoleHeader,
  DocumentList,
  EvaluationDashboard,
  GroundedAnswerSection,
  RetrievalFilters,
  SemanticSearchSection,
  StatusMessageBanner,
  VectorStoreStatusPanel,
} from "./document-console/components";
import {
  useDocuments,
  useEvaluation,
  useGroundedAnswer,
  useRetrievalFilters,
  useSemanticSearch,
  useStatusMessage,
  useVectorStore,
} from "./document-console/hooks";

export function DocumentConsole() {
  const notify = useStatusMessage();
  const documents = useDocuments(notify);
  const filters = useRetrievalFilters();
  const vectorStore = useVectorStore(notify);
  const search = useSemanticSearch(notify);
  const groundedAnswer = useGroundedAnswer(notify);
  const evaluation = useEvaluation(notify);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { setMessage, showError, showTransient } = notify;
  const { load: loadDocuments } = documents;
  const { load: loadEvaluations, reloadSelectedRun } = evaluation;
  const { load: loadVectorStore } = vectorStore;

  useEffect(() => {
    void loadDocuments();
    void loadEvaluations();
    void loadVectorStore();
  }, [loadDocuments, loadEvaluations, loadVectorStore]);

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    setMessage(null);
    try {
      const results = await Promise.allSettled([
        loadDocuments(false),
        loadEvaluations(false),
        loadVectorStore(),
      ]);
      const failed = results.find((result) => result.status === "rejected");
      if (failed && failed.status === "rejected") {
        showError(failed.reason);
      } else {
        showTransient("Dashboard data refreshed.");
      }
      await reloadSelectedRun();
    } finally {
      setIsRefreshing(false);
    }
  }, [
    loadDocuments,
    loadEvaluations,
    loadVectorStore,
    reloadSelectedRun,
    setMessage,
    showError,
    showTransient,
  ]);

  return (
    <main className="min-h-screen bg-[#f7f6f1] text-[#20211d]">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-5 py-6 sm:px-8 lg:px-10">
        <ConsoleHeader
          refreshing={isRefreshing}
          spinning={
            isRefreshing || documents.isLoading || evaluation.isLoading
          }
          onRefresh={() => void refreshAll()}
        />

        <StatusMessageBanner message={notify.message} />

        {vectorStore.status ? (
          <VectorStoreStatusPanel
            status={vectorStore.status}
            isReconciling={vectorStore.isReconciling}
            onReconcile={() => void vectorStore.reconcile()}
          />
        ) : null}

        <GroundedAnswerSection
          filtersSlot={
            <RetrievalFilters
              documents={documents.documents}
              documentId={filters.documentId}
              onDocumentIdChange={filters.setDocumentId}
              sourceType={filters.sourceType}
              onSourceTypeChange={filters.setSourceType}
              language={filters.language}
              onLanguageChange={filters.setLanguage}
              hasActiveFilters={filters.hasActiveFilters}
              onClear={filters.reset}
            />
          }
          question={groundedAnswer.question}
          onQuestionChange={groundedAnswer.setQuestion}
          topK={groundedAnswer.topK}
          onTopKChange={groundedAnswer.setTopK}
          isAsking={groundedAnswer.isAsking}
          onSubmit={() => void groundedAnswer.ask(filters.buildPayload())}
          answer={groundedAnswer.answer}
          sources={groundedAnswer.sources}
          meta={groundedAnswer.meta}
        />

        <SemanticSearchSection
          query={search.query}
          onQueryChange={search.setQuery}
          topK={search.topK}
          onTopKChange={search.setTopK}
          isSearching={search.isSearching}
          onSubmit={() => void search.search(filters.buildPayload())}
          results={search.results}
          meta={search.meta}
        />

        <EvaluationDashboard
          evaluation={evaluation}
          documents={documents.documents}
        />

        <section className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <AddDocumentForm
            isUploading={documents.isUploading}
            onUpload={documents.upload}
          />
          <DocumentList documents={documents} />
        </section>
      </div>
    </main>
  );
}
