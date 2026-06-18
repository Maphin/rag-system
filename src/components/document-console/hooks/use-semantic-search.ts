import { useCallback, useState } from "react";

import * as api from "../api";
import { DEFAULT_TOP_K } from "../constants";
import type { RetrievalFilters, SearchMeta, SearchResult } from "../types";
import type { StatusMessage } from "./use-status-message";

export function useSemanticSearch({ setMessage, showError }: StatusMessage) {
  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(DEFAULT_TOP_K);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [meta, setMeta] = useState<SearchMeta | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const search = useCallback(
    async (filters: RetrievalFilters | undefined) => {
      if (!query.trim()) {
        setMessage("Enter a semantic search query first.");
        return;
      }
      setIsSearching(true);
      setMessage(null);
      try {
        const response = await api.searchDocuments({ query, topK, filters });
        setResults(response.results);
        setMeta(response.meta);
      } catch (error) {
        showError(error);
      } finally {
        setIsSearching(false);
      }
    },
    [query, topK, setMessage, showError],
  );

  return {
    query,
    setQuery,
    topK,
    setTopK,
    results,
    meta,
    isSearching,
    search,
  };
}
