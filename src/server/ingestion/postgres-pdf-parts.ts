import { createHash } from "node:crypto";
import { PDFParse } from "pdf-parse";
import { cleanExtractedText } from "./cleaning";
import { ingestPreparedDocument, partChecksum } from "./ingestion-service";
import type {
  ExtractedText,
  IngestionResult,
  PageBoundary,
} from "./types";

const PART_HEADING = /^Part\s+([IVX]{1,4})\.?\s+(.+?)\s*$/m;

export type PartBoundary = {
  partNumber: string;
  title: string;
  startPage: number;
  endPage: number;
};

export type PostgresPartIngestResult = {
  parts: PartBoundary[];
  results: IngestionResult[];
};

export async function ingestPostgresPdfByPart(input: {
  pdfPath: string;
  fileName: string;
  chunkSize?: number;
  chunkOverlap?: number;
  checksumNamespace?: string;
  onProgress?: (message: string) => void;
}): Promise<PostgresPartIngestResult> {
  const { readFile } = await import("node:fs/promises");
  const log = input.onProgress ?? (() => {});
  const buffer = await readFile(input.pdfPath);
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const results: IngestionResult[] = [];

  try {
    log("  parsing PDF text...");
    const textResult = await parser.getText();
    const parts = detectPartBoundaries(textResult.pages, textResult.total);

    if (parts.length === 0) {
      throw new Error(
        "No PostgreSQL manual Parts detected in PDF (regex `Part N. Title` failed).",
      );
    }

    log(`  detected ${parts.length} Parts`);

    for (const part of parts) {
      const partPages = textResult.pages.filter(
        (page) => page.num >= part.startPage && page.num <= part.endPage,
      );
      const extracted = buildExtractedTextForPages(partPages);
      if (extracted.text.length === 0) continue;

      const partKey = input.checksumNamespace
        ? `${input.checksumNamespace}:part-${part.partNumber}`
        : `part-${part.partNumber}`;

      const result = await ingestPreparedDocument({
        title: `PostgreSQL 18 — Part ${part.partNumber}. ${part.title}`,
        fileName: `${input.fileName}#${partKey}`,
        mimeType: "application/pdf",
        checksum: partChecksum(buffer, partKey),
        sourceType: "seeded",
        metadata: {
          importPath: input.pdfPath,
          partNumber: part.partNumber,
          partTitle: part.title,
          pageRange: { from: part.startPage, to: part.endPage },
          extractor: "postgres-pdf-by-part",
          chunkingArmKey: input.checksumNamespace ?? null,
        },
        extracted,
        chunkSize: input.chunkSize,
        chunkOverlap: input.chunkOverlap,
      });
      log(
        `  Part ${part.partNumber}: ${result.chunksCreated} chunks, ${result.charCount.toLocaleString()} chars`,
      );
      results.push(result);
    }

    return { parts, results };
  } finally {
    await parser.destroy();
  }
}

function detectPartBoundaries(
  pages: Array<{ num: number; text: string }>,
  totalPageCount: number,
): PartBoundary[] {
  const heads: Array<{ pageNumber: number; partNumber: string; title: string }> =
    [];
  const seen = new Set<string>();

  for (const page of pages) {
    const cleaned = cleanExtractedText(page.text);
    if (!cleaned) continue;

    const match = PART_HEADING.exec(cleaned);
    if (!match) continue;

    const partNumber = match[1];
    if (seen.has(partNumber)) continue;
    if ((match.index ?? 0) > 200) continue;

    seen.add(partNumber);
    heads.push({
      pageNumber: page.num,
      partNumber,
      title: collapseWhitespace(match[2]),
    });
  }

  heads.sort((a, b) => a.pageNumber - b.pageNumber);

  return heads.map((head, index) => ({
    partNumber: head.partNumber,
    title: head.title,
    startPage: head.pageNumber,
    endPage:
      index + 1 < heads.length
        ? heads[index + 1].pageNumber - 1
        : totalPageCount,
  }));
}

function buildExtractedTextForPages(
  pages: Array<{ num: number; text: string }>,
): ExtractedText {
  const PAGE_SEPARATOR = "\n\n";
  const pageBoundaries: PageBoundary[] = [];
  let combined = "";

  for (const page of pages) {
    const cleaned = cleanExtractedText(page.text);
    if (!cleaned) continue;
    if (combined.length > 0) combined += PAGE_SEPARATOR;
    const charStart = combined.length;
    combined += cleaned;
    pageBoundaries.push({
      pageNumber: page.num,
      charStart,
      charEnd: combined.length,
    });
  }

  return {
    text: combined,
    pageBoundaries: pageBoundaries.length > 0 ? pageBoundaries : undefined,
    metadata: {
      extractor: "postgres-pdf-by-part",
      pageCount: pageBoundaries.length,
    },
  };
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

void createHash;
