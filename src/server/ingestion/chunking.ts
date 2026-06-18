import { countTokensPerText } from "@/server/embeddings/tokenizer-service";
import type { PageBoundary, PreparedChunk, SectionMarker } from "./types";

type TokenSpan = {
  start: number;
  end: number;
};

export type ChunkContext = {
  pageBoundaries?: PageBoundary[];
  sectionMarkers?: SectionMarker[];
};

export async function chunkText(
  text: string,
  options: { chunkSize: number; overlap: number },
  context: ChunkContext = {},
): Promise<PreparedChunk[]> {
  const spans = getWordSpans(text);
  if (spans.length === 0) {
    return [];
  }

  const chunkSize = Math.max(1, options.chunkSize);
  const overlap = Math.max(0, Math.min(options.overlap, chunkSize - 1));

  const wordTexts = spans.map((span) => text.slice(span.start, span.end));
  const wordTokenCounts = await countTokensPerText(wordTexts);

  const chunks: PreparedChunk[] = [];
  let wordStart = 0;

  while (wordStart < spans.length) {
    let wordEnd = wordStart;
    let runningTokens = 0;

    while (wordEnd < spans.length) {
      const wordTokens = wordTokenCounts[wordEnd] || 1;
      if (wordEnd > wordStart && runningTokens + wordTokens > chunkSize) {
        break;
      }
      runningTokens += wordTokens;
      wordEnd += 1;
    }

    const firstToken = spans[wordStart];
    const lastToken = spans[wordEnd - 1];
    const content = text.slice(firstToken.start, lastToken.end).trim();

    if (content.length > 0) {
      const pageRange = computePageRange(
        firstToken.start,
        lastToken.end,
        context.pageBoundaries,
      );
      const sectionTitle = findSectionAt(
        firstToken.start,
        context.sectionMarkers,
      );

      chunks.push({
        chunkIndex: chunks.length,
        content,
        tokenCount: runningTokens,
        charStart: firstToken.start,
        charEnd: lastToken.end,
        pageFrom: pageRange?.pageFrom ?? null,
        pageTo: pageRange?.pageTo ?? null,
        sectionTitle,
        metadata: {
          chunkSize,
          overlap,
        },
      });
    }

    if (wordEnd === spans.length) {
      break;
    }

    let overlapTokens = 0;
    let newStart = wordEnd;
    while (newStart > wordStart + 1) {
      const candidateTokens = wordTokenCounts[newStart - 1] || 1;
      if (overlapTokens + candidateTokens > overlap) break;
      overlapTokens += candidateTokens;
      newStart -= 1;
    }
    wordStart = newStart;
  }

  return chunks;
}

function getWordSpans(text: string): TokenSpan[] {
  const matches = text.matchAll(/\S+/g);
  return Array.from(matches, (match) => {
    const start = match.index ?? 0;
    return {
      start,
      end: start + match[0].length,
    };
  });
}

function computePageRange(
  chunkStart: number,
  chunkEnd: number,
  boundaries?: PageBoundary[],
): { pageFrom: number; pageTo: number } | null {
  if (!boundaries || boundaries.length === 0) {
    return null;
  }

  let pageFrom: number | null = null;
  let pageTo: number | null = null;

  for (const boundary of boundaries) {
    if (boundary.charEnd <= chunkStart) continue;
    if (boundary.charStart >= chunkEnd) break;
    if (pageFrom === null) pageFrom = boundary.pageNumber;
    pageTo = boundary.pageNumber;
  }

  if (pageFrom === null || pageTo === null) {
    return null;
  }

  return { pageFrom, pageTo };
}

function findSectionAt(
  chunkStart: number,
  markers?: SectionMarker[],
): string | null {
  if (!markers || markers.length === 0) {
    return null;
  }

  let current: SectionMarker | null = null;
  for (const marker of markers) {
    if (marker.charOffset > chunkStart) break;
    current = marker;
  }
  return current?.title ?? null;
}
