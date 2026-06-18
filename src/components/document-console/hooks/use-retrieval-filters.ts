import { useCallback, useState } from "react";

import { SOURCE_TYPE_OPTIONS } from "../constants";
import type { RetrievalFilters, SourceType } from "../types";

function isSourceType(value: string): value is SourceType {
  return SOURCE_TYPE_OPTIONS.some((option) => option.value === value);
}

export function useRetrievalFilters() {
  const [documentId, setDocumentId] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [language, setLanguage] = useState("");

  const hasActiveFilters = Boolean(documentId || sourceType || language);

  const reset = useCallback(() => {
    setDocumentId("");
    setSourceType("");
    setLanguage("");
  }, []);

  const buildPayload = useCallback((): RetrievalFilters | undefined => {
    const filters: RetrievalFilters = {};
    if (documentId) {
      filters.documentIds = [documentId];
    }
    if (isSourceType(sourceType)) {
      filters.sourceType = sourceType;
    }
    const trimmedLanguage = language.trim();
    if (trimmedLanguage) {
      filters.language = trimmedLanguage;
    }
    return Object.keys(filters).length > 0 ? filters : undefined;
  }, [documentId, sourceType, language]);

  return {
    documentId,
    setDocumentId,
    sourceType,
    setSourceType,
    language,
    setLanguage,
    hasActiveFilters,
    reset,
    buildPayload,
  };
}

export type RetrievalFiltersController = ReturnType<typeof useRetrievalFilters>;
