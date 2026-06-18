import { useCallback, useRef, useState } from "react";

import * as api from "../api";
import { DEFAULT_PAGE_SIZE } from "../constants";
import type { DocumentChunk, DocumentSummary } from "../types";
import type { StatusMessage } from "./use-status-message";

export function useDocuments({ setMessage, showError }: StatusMessage) {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [chunksByDocument, setChunksByDocument] = useState<
    Record<string, DocumentChunk[]>
  >({});
  const [expandedDocumentId, setExpandedDocumentId] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [activeChunkLoadId, setActiveChunkLoadId] = useState<string | null>(
    null,
  );
  const [activeEmbeddingId, setActiveEmbeddingId] = useState<string | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageRef = useRef(1);

  const fetchPage = useCallback(
    async (targetPage: number, clearMessage = true) => {
      setIsLoading(true);
      if (clearMessage) {
        setMessage(null);
      }
      try {
        const result = await api.fetchDocuments({
          page: targetPage,
          pageSize: DEFAULT_PAGE_SIZE,
        });
        setDocuments(result.items);
        setTotal(result.total);
        setPage(result.page);
        pageRef.current = result.page;
      } catch (error) {
        showError(error);
      } finally {
        setIsLoading(false);
      }
    },
    [setMessage, showError],
  );

  const load = useCallback(
    (clearMessage = true) => fetchPage(pageRef.current, clearMessage),
    [fetchPage],
  );

  const goToPage = useCallback(
    (targetPage: number) => fetchPage(targetPage),
    [fetchPage],
  );

  const upload = useCallback(
    async (file: File | null, language: string) => {
      if (!file) {
        setMessage("Choose a PDF, TXT, or Markdown file first.");
        return false;
      }
      setIsUploading(true);
      setMessage(null);
      try {
        await api.uploadDocument(file, language);
        await fetchPage(1);
        return true;
      } catch (error) {
        showError(error);
        return false;
      } finally {
        setIsUploading(false);
      }
    },
    [fetchPage, setMessage, showError],
  );

  const embed = useCallback(
    async (documentId: string) => {
      setActiveEmbeddingId(documentId);
      setMessage(null);
      try {
        await api.embedDocument(documentId);
        await fetchPage(pageRef.current);
        setChunksByDocument((current) => {
          const next = { ...current };
          delete next[documentId];
          return next;
        });
      } catch (error) {
        showError(error);
      } finally {
        setActiveEmbeddingId(null);
      }
    },
    [fetchPage, setMessage, showError],
  );

  const toggleChunks = useCallback(
    async (documentId: string) => {
      if (expandedDocumentId === documentId) {
        setExpandedDocumentId(null);
        return;
      }

      setExpandedDocumentId(documentId);
      if (chunksByDocument[documentId]) {
        return;
      }

      setActiveChunkLoadId(documentId);
      setMessage(null);
      try {
        const chunks = await api.fetchDocumentChunks(documentId);
        setChunksByDocument((current) => ({
          ...current,
          [documentId]: chunks,
        }));
      } catch (error) {
        showError(error);
      } finally {
        setActiveChunkLoadId(null);
      }
    },
    [chunksByDocument, expandedDocumentId, setMessage, showError],
  );

  return {
    documents,
    chunksByDocument,
    expandedDocumentId,
    isLoading,
    isUploading,
    activeChunkLoadId,
    activeEmbeddingId,
    page,
    total,
    pageSize: DEFAULT_PAGE_SIZE,
    load,
    goToPage,
    upload,
    embed,
    toggleChunks,
  };
}

export type DocumentsController = ReturnType<typeof useDocuments>;
