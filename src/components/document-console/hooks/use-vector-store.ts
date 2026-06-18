import { useCallback, useState } from "react";

import * as api from "../api";
import type { VectorStoreStatus } from "../types";
import type { StatusMessage } from "./use-status-message";

export function useVectorStore({ setMessage, showError }: StatusMessage) {
  const [status, setStatus] = useState<VectorStoreStatus | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await api.fetchVectorStoreStatus();
      if (next) {
        setStatus(next);
      }
    } catch {
      setStatus((current) => current);
    }
  }, []);

  const reconcile = useCallback(async () => {
    setIsReconciling(true);
    setMessage(null);
    try {
      const result = await api.reconcileQdrant();
      setMessage(
        `Reconciled ${result.syncedChunks ?? 0} chunk(s) to Qdrant. ${result.remainingPending ?? 0} still pending.`,
      );
      await load();
    } catch (error) {
      showError(error);
    } finally {
      setIsReconciling(false);
    }
  }, [load, setMessage, showError]);

  return { status, isReconciling, load, reconcile };
}
