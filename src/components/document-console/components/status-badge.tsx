import { AlertCircle, CheckCircle2 } from "lucide-react";

import type { DocumentStatus } from "../types";

type StatusBadgeProps = {
  status: DocumentStatus;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const isIndexed = status === "indexed";

  return (
    <span
      className={`inline-flex h-8 items-center gap-1 px-3 text-xs font-semibold ${
        isIndexed
          ? "bg-[#dce8df] text-[#315243]"
          : "bg-[#f6e7d1] text-[#7b4b18]"
      }`}
    >
      {isIndexed ? (
        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
      )}
      {status}
    </span>
  );
}
