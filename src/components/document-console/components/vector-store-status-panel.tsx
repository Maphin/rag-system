import { ActionButton } from "./action-button";
import type { VectorStoreStatus } from "../types";

type VectorStoreStatusPanelProps = {
  status: VectorStoreStatus;
  isReconciling: boolean;
  onReconcile: () => void;
};

export function VectorStoreStatusPanel({
  status,
  isReconciling,
  onReconcile,
}: VectorStoreStatusPanelProps) {
  const showQdrant = status.qdrantEnabled || status.activeBackend === "qdrant";
  const pending = status.postgres.qdrantPendingCount;
  const qdrantReachable = status.qdrant.reachable;
  const diff = qdrantReachable
    ? status.qdrant.pointsCount - status.postgres.qdrantSyncedCount
    : null;

  return (
    <div className="border border-[#d8d4c6] bg-white">
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="border border-[#c9c3b2] bg-[#fbfaf7] px-2 py-1 font-medium text-[#1d2721]">
            Active backend: {status.activeBackend}
          </span>
          <span className="text-[#677064]">
            {status.embeddingModel} · {status.embeddingDimension}d
          </span>
          <span className="text-[#677064]">
            PG: {status.postgres.embeddedChunkCount} embedded
          </span>
          {showQdrant ? (
            <>
              <span className="text-[#677064]">
                synced {status.postgres.qdrantSyncedCount}
                {pending > 0 ? ` · ${pending} pending` : ""}
              </span>
              <span className="text-[#677064]">
                Qdrant:{" "}
                {qdrantReachable
                  ? `${status.qdrant.pointsCount} points`
                  : `unreachable (${status.qdrant.errorMessage})`}
              </span>
              {diff !== null && diff !== 0 ? (
                <span className="border border-[#d4a373] bg-[#fff7ed] px-2 py-1 text-[#6b3d13]">
                  PG/Qdrant diff: {diff > 0 ? "+" : ""}
                  {diff}
                </span>
              ) : null}
            </>
          ) : (
            <span className="text-[#677064]">Qdrant disabled</span>
          )}
        </div>
        {showQdrant ? (
          <ActionButton
            className="inline-flex h-9 items-center gap-2 border border-[#c9c3b2] bg-white px-3 text-sm font-medium text-[#25251f] transition hover:bg-[#efede4] disabled:cursor-not-allowed disabled:opacity-60"
            loading={isReconciling}
            disabled={isReconciling || pending === 0}
            onClick={onReconcile}
            title={
              pending === 0
                ? "Nothing pending — Qdrant is already in sync."
                : `Push ${pending} unsynced chunk(s) to Qdrant.`
            }
          >
            Reconcile Qdrant
          </ActionButton>
        ) : null}
      </div>
    </div>
  );
}
