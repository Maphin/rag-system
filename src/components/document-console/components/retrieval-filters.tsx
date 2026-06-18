import { SOURCE_TYPE_OPTIONS } from "../constants";
import type { DocumentSummary } from "../types";
import { LanguageSelect } from "./language-select";

const SELECT_CLASS =
  "h-9 border border-[#c9c3b2] bg-[#fbfaf7] px-2 text-xs outline-none transition focus:border-[#315243]";

type RetrievalFiltersProps = {
  documents: DocumentSummary[];
  documentId: string;
  onDocumentIdChange: (value: string) => void;
  sourceType: string;
  onSourceTypeChange: (value: string) => void;
  language: string;
  onLanguageChange: (value: string) => void;
  hasActiveFilters: boolean;
  onClear: () => void;
};

export function RetrievalFilters({
  documents,
  documentId,
  onDocumentIdChange,
  sourceType,
  onSourceTypeChange,
  language,
  onLanguageChange,
  hasActiveFilters,
  onClear,
}: RetrievalFiltersProps) {
  return (
    <div className="flex flex-col gap-2 border-b border-[#e4e0d3] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs font-medium uppercase tracking-[0.14em] text-[#677064]">
        Retrieval filters · applied to search and ask
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={SELECT_CLASS}
          value={documentId}
          aria-label="Filter by document"
          onChange={(event) => onDocumentIdChange(event.target.value)}
        >
          <option value="">All documents</option>
          {documents.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.title}
            </option>
          ))}
        </select>
        <select
          className={SELECT_CLASS}
          value={sourceType}
          aria-label="Filter by source type"
          onChange={(event) => onSourceTypeChange(event.target.value)}
        >
          <option value="">Any source type</option>
          {SOURCE_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <LanguageSelect
          className={SELECT_CLASS}
          value={language}
          onChange={onLanguageChange}
          placeholderLabel="Any language"
          ariaLabel="Filter by language"
        />
        {hasActiveFilters ? (
          <button
            type="button"
            className="h-9 border border-[#c9c3b2] bg-white px-3 text-xs text-[#25251f] transition hover:bg-[#efede4]"
            onClick={onClear}
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}
