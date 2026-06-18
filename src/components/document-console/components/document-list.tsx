import { Database, Loader2 } from "lucide-react";

import type { DocumentsController } from "../hooks/use-documents";
import { DocumentRow } from "./document-row";
import { Pagination } from "./pagination";

type DocumentListProps = {
  documents: DocumentsController;
};

export function DocumentList({ documents }: DocumentListProps) {
  const {
    documents: items,
    chunksByDocument,
    expandedDocumentId,
    isLoading,
    activeChunkLoadId,
    activeEmbeddingId,
    page,
    total,
    pageSize,
    goToPage,
    embed,
    toggleChunks,
  } = documents;

  return (
    <section className="border border-[#d8d4c6] bg-white">
      <div className="flex items-center justify-between border-b border-[#e4e0d3] px-5 py-4">
        <div className="flex items-center gap-3">
          <Database aria-hidden="true" className="h-5 w-5 text-[#315243]" />
          <h2 className="text-base font-semibold text-[#1d2721]">Documents</h2>
        </div>
        <span className="text-sm text-[#677064]">
          {total} indexed source{total === 1 ? "" : "s"}
        </span>
      </div>

      {isLoading ? (
        <div className="flex h-44 items-center justify-center text-sm text-[#677064]">
          <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
          Loading
        </div>
      ) : items.length === 0 ? (
        <div className="flex h-44 items-center justify-center px-6 text-center text-sm text-[#677064]">
          No documents indexed yet.
        </div>
      ) : (
        <>
          <div className="divide-y divide-[#ece8dc]">
            {items.map((document) => (
              <DocumentRow
                key={document.id}
                document={document}
                isExpanded={expandedDocumentId === document.id}
                chunks={chunksByDocument[document.id] ?? []}
                isLoadingChunks={activeChunkLoadId === document.id}
                isEmbedding={activeEmbeddingId === document.id}
                onEmbed={(id) => void embed(id)}
                onToggleChunks={(id) => void toggleChunks(id)}
              />
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            disabled={isLoading}
            onPageChange={(target) => void goToPage(target)}
          />
        </>
      )}
    </section>
  );
}
