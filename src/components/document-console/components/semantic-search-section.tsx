import { Search } from "lucide-react";
import type { FormEvent } from "react";

import type { SearchMeta, SearchResult } from "../types";
import { formatPercent } from "../utils";
import { ActionButton } from "./action-button";
import { TopKInput } from "./top-k-input";

type SemanticSearchSectionProps = {
  query: string;
  onQueryChange: (value: string) => void;
  topK: number;
  onTopKChange: (value: number) => void;
  isSearching: boolean;
  onSubmit: () => void;
  results: SearchResult[];
  meta: SearchMeta | null;
};

export function SemanticSearchSection({
  query,
  onQueryChange,
  topK,
  onTopKChange,
  isSearching,
  onSubmit,
  results,
  meta,
}: SemanticSearchSectionProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <section className="border border-[#d8d4c6] bg-white">
      <div className="flex items-center gap-3 border-b border-[#e4e0d3] px-5 py-4">
        <Search aria-hidden="true" className="h-5 w-5 text-[#315243]" />
        <h2 className="text-base font-semibold text-[#1d2721]">
          Semantic search
        </h2>
      </div>

      <form
        className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_110px_auto]"
        onSubmit={handleSubmit}
      >
        <input
          className="h-11 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Ask for meaning, not exact keywords"
        />
        <TopKInput
          className="h-11 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]"
          value={topK}
          onChange={onTopKChange}
          ariaLabel="Search top K"
        />
        <ActionButton
          type="submit"
          className="inline-flex h-11 items-center justify-center gap-2 bg-[#315243] px-4 text-sm font-semibold text-white transition hover:bg-[#263f35] disabled:cursor-not-allowed disabled:bg-[#95a397]"
          loading={isSearching}
          disabled={isSearching}
          icon={<Search aria-hidden="true" className="h-4 w-4" />}
        >
          Search
        </ActionButton>
      </form>

      {meta ? (
        <div className="border-t border-[#ece8dc] px-5 py-3 text-xs text-[#677064]">
          {results.length} results in {meta.latencyMs} ms with{" "}
          {meta.embeddingModel}
        </div>
      ) : null}

      {results.length > 0 ? (
        <div className="divide-y divide-[#ece8dc] border-t border-[#ece8dc]">
          {results.map((result, index) => (
            <article key={result.chunkId} className="px-5 py-4">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#677064]">
                <span>#{index + 1}</span>
                <span>{result.documentTitle}</span>
                <span>chunk {result.chunkIndex + 1}</span>
                <span>{formatPercent(result.similarity)}</span>
              </div>
              <p className="text-sm leading-6 text-[#25251f]">
                {result.content}
              </p>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
