import { useCallback, useState } from "react";

import { getErrorMessage } from "../utils";

export function useStatusMessage() {
  const [message, setMessage] = useState<string | null>(null);

  const showError = useCallback((error: unknown) => {
    setMessage(getErrorMessage(error));
  }, []);

  const showTransient = useCallback((text: string, durationMs = 1800) => {
    setMessage(text);
    window.setTimeout(() => {
      setMessage((current) => (current === text ? null : current));
    }, durationMs);
  }, []);

  const clear = useCallback(() => setMessage(null), []);

  return { message, setMessage, showError, showTransient, clear };
}

export type StatusMessage = ReturnType<typeof useStatusMessage>;
