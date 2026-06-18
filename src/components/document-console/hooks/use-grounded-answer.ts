import { useCallback, useState } from "react";

import * as api from "../api";
import { DEFAULT_TOP_K } from "../constants";
import type { AnswerMeta, AnswerSource, RetrievalFilters } from "../types";
import type { StatusMessage } from "./use-status-message";

export function useGroundedAnswer({ setMessage, showError }: StatusMessage) {
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(DEFAULT_TOP_K);
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState<AnswerSource[]>([]);
  const [meta, setMeta] = useState<AnswerMeta | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  const ask = useCallback(
    async (filters: RetrievalFilters | undefined) => {
      if (!question.trim()) {
        setMessage("Enter a question first.");
        return;
      }
      setIsAsking(true);
      setMessage(null);
      try {
        const response = await api.askQuestion({ question, topK, filters });
        setAnswer(response.answer);
        setSources(response.sources);
        setMeta(response.meta);
      } catch (error) {
        showError(error);
      } finally {
        setIsAsking(false);
      }
    },
    [question, topK, setMessage, showError],
  );

  return {
    question,
    setQuestion,
    topK,
    setTopK,
    answer,
    sources,
    meta,
    isAsking,
    ask,
  };
}
