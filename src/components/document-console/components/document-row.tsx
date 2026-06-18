import {
  ChevronDown,
  ChevronRight,
  FileText,
  Layers3,
  Loader2,
} from "lucide-react";

import type { DocumentChunk, DocumentSummary } from "../types";
import { ActionButton } from "./action-button";
import { StatusBadge } from "./status-badge";

type DocumentRowProps = {
  document: DocumentSummary;
  isExpanded: boolean;
  chunks: DocumentChunk[];
  isLoadingChunks: boolean;
  isEmbedding: boolean;
  onEmbed: (documentId: string) => void;
  onToggleChunks: (documentId: string) => void;
};

export function DocumentRow({
  document,
  isExpanded,
  chunks,
  isLoadingChunks,
  isEmbedding,
  onEmbed,
  onToggleChunks,
}: DocumentRowProps) {
  const needsEmbeddings = document.embeddedChunkCount < document.chunkCount;

  return (
    <article className="px-5 py-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileText
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#315243]"
            />
            <h3 className="truncate text-sm font-semibold text-[#20211d]">
              {document.title}
            </h3>
          </div>
          <p className="mt-1 truncate text-sm text-[#677064]">
            {document.fileName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={document.status} />
          <span className="inline-flex h-8 items-center gap-1 border border-[#d8d4c6] px-3 text-xs font-medium text-[#4f574f]">
            <Layers3 aria-hidden="true" className="h-3.5 w-3.5" />
            {document.embeddedChunkCount}/{document.chunkCount}
          </span>
          {needsEmbeddings ? (
            <ActionButton
              className="inline-flex h-8 items-center gap-1 border border-[#b8b2a0] px-3 text-xs font-semibold text-[#25251f] transition hover:bg-[#efede4]"
              loading={isEmbedding}
              disabled={isEmbedding}
              spinnerClassName="h-3.5 w-3.5"
              icon={<Layers3 aria-hidden="true" className="h-3.5 w-3.5" />}
              onClick={() => onEmbed(document.id)}
            >
              Embed
            </ActionButton>
          ) : null}
          <button
            className="inline-flex h-8 items-center gap-1 border border-[#b8b2a0] px-3 text-xs font-semibold text-[#25251f] transition hover:bg-[#efede4]"
            type="button"
            onClick={() => onToggleChunks(document.id)}
          >
            {isExpanded ? (
              <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            Chunks
          </button>
        </div>
      </div>

      {isExpanded ? (
        <div className="mt-4 border-l-2 border-[#315243] pl-4">
          {isLoadingChunks ? (
            <div className="flex items-center py-4 text-sm text-[#677064]">
              <Loader2
                aria-hidden="true"
                className="mr-2 h-4 w-4 animate-spin"
              />
              Loading chunks
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {chunks.map((chunk) => (
                <div key={chunk.id} className="bg-[#f8f7f2] px-4 py-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#677064]">
                    <span>#{chunk.chunkIndex + 1}</span>
                    <span>{chunk.tokenCount} tokens</span>
                    <span>
                      chars {chunk.charStart}-{chunk.charEnd}
                    </span>
                    <span>
                      {chunk.embeddingModel ? "embedded" : "not embedded"}
                    </span>
                  </div>
                  <p className="line-clamp-4 text-sm leading-6 text-[#25251f]">
                    {chunk.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
}
