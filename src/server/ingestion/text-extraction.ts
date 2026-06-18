import { extname } from "node:path";
import { PDFParse } from "pdf-parse";
import { cleanExtractedText } from "./cleaning";
import type {
  ExtractedText,
  PageBoundary,
  SectionMarker,
} from "./types";

const TEXT_MIME_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "application/markdown",
]);

const TEXT_EXTENSIONS = new Set([".txt", ".md", ".markdown"]);
const MARKDOWN_MIME_TYPES = new Set([
  "text/markdown",
  "text/x-markdown",
  "application/markdown",
]);
const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown"]);
const PAGE_SEPARATOR = "\n\n";

export function inferMimeType(fileName: string, mimeType?: string) {
  const normalizedMimeType = mimeType?.trim().toLowerCase();
  if (
    normalizedMimeType &&
    normalizedMimeType !== "application/octet-stream"
  ) {
    return normalizedMimeType;
  }

  const extension = extname(fileName).toLowerCase();
  if (extension === ".pdf") {
    return "application/pdf";
  }

  if (TEXT_EXTENSIONS.has(extension)) {
    return extension === ".txt" ? "text/plain" : "text/markdown";
  }

  return normalizedMimeType || "application/octet-stream";
}

export function isSupportedDocument(fileName: string, mimeType?: string) {
  const inferredMimeType = inferMimeType(fileName, mimeType);
  return (
    inferredMimeType === "application/pdf" ||
    TEXT_MIME_TYPES.has(inferredMimeType)
  );
}

export async function extractTextFromBuffer(input: {
  fileName: string;
  mimeType?: string;
  buffer: Buffer;
}): Promise<ExtractedText> {
  const mimeType = inferMimeType(input.fileName, input.mimeType);

  if (mimeType === "application/pdf") {
    return extractPdfText(input.buffer);
  }

  if (TEXT_MIME_TYPES.has(mimeType)) {
    return extractPlainText({
      buffer: input.buffer,
      isMarkdown:
        MARKDOWN_MIME_TYPES.has(mimeType) ||
        MARKDOWN_EXTENSIONS.has(extname(input.fileName).toLowerCase()),
    });
  }

  throw new Error(
    `Unsupported file type "${mimeType}". Supported formats are PDF, TXT, and Markdown.`,
  );
}

async function extractPdfText(buffer: Buffer): Promise<ExtractedText> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });

  try {
    const result = await parser.getText();
    const pageBoundaries: PageBoundary[] = [];
    let combined = "";

    for (const page of result.pages) {
      const cleanedPage = cleanExtractedText(page.text);
      if (!cleanedPage) {
        continue;
      }
      if (combined.length > 0) {
        combined += PAGE_SEPARATOR;
      }
      const charStart = combined.length;
      combined += cleanedPage;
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
        extractor: "pdf-parse",
        pageCount: result.total,
      },
    };
  } finally {
    await parser.destroy();
  }
}

function extractPlainText(input: {
  buffer: Buffer;
  isMarkdown: boolean;
}): ExtractedText {
  const raw = input.buffer.toString("utf8");
  const cleaned = cleanExtractedText(raw);
  const sectionMarkers = input.isMarkdown
    ? extractMarkdownSections(cleaned)
    : undefined;

  return {
    text: cleaned,
    sectionMarkers: sectionMarkers && sectionMarkers.length > 0 ? sectionMarkers : undefined,
    metadata: {
      extractor: input.isMarkdown ? "markdown-utf8" : "node-buffer-utf8",
    },
  };
}

function extractMarkdownSections(text: string): SectionMarker[] {
  const markers: SectionMarker[] = [];
  const headingPattern = /^(#{1,6})\s+(.+?)\s*$/gm;
  let match: RegExpExecArray | null;

  while ((match = headingPattern.exec(text)) !== null) {
    const title = match[2].replace(/#+\s*$/, "").trim();
    if (!title) continue;
    markers.push({
      charOffset: match.index,
      level: match[1].length,
      title,
    });
  }

  return markers;
}
