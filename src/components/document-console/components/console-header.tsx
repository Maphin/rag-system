import { RefreshCw } from "lucide-react";

type ConsoleHeaderProps = {
  refreshing: boolean;
  spinning: boolean;
  onRefresh: () => void;
};

export function ConsoleHeader({
  refreshing,
  spinning,
  onRefresh,
}: ConsoleHeaderProps) {
  return (
    <header className="flex flex-col justify-between gap-4 border-b border-[#d8d4c6] pb-5 md:flex-row md:items-end">
      <div>
        <h1 className="text-3xl font-semibold tracking-normal text-[#1d2721]">
          RAG System
        </h1>
      </div>
      <button
        className="inline-flex h-10 items-center justify-center gap-2 border border-[#b8b2a0] bg-white px-4 text-sm font-medium text-[#25251f] transition hover:bg-[#efede4]"
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
      >
        <RefreshCw
          aria-hidden="true"
          className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`}
        />
        Refresh
      </button>
    </header>
  );
}
