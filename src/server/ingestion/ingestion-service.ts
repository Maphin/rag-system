import { createHash, randomUUID } from "node:crypto";
import { basename, extname } from "node:path";
import { ragConfig } from "@/server/config";
import {
  completeIngestion,
  failIngestion,
  markChunksQdrantSynced,
  startIngestionRecord,
} from "@/server/documents/repository";
import { embedTexts } from "@/server/embeddings/embedding-service";
import {
  deleteDocumentFromQdrant,
  logSyncOutcome,
  syncPointsToQdrant,
} from "@/server/vector-store";
import type { VectorPoint } from "@/server/vector-store";
import { chunkText } from "./chunking";
import {
  extractTextFromBuffer,
  inferMimeType,
  isSupportedDocument,
} from "./text-extraction";
import type {
  ExtractedText,
  IngestDocumentInput,
  IngestionResult,
  JsonRecord,
  SourceType,
} from "./types";

export async function ingestDocument(
  input: IngestDocumentInput,
): Promise<IngestionResult> {
  const mimeType = inferMimeType(input.fileName, input.mimeType);

  if (!isSupportedDocument(input.fileName, mimeType)) {
    throw new Error(
      `Unsupported file type "${mimeType}". Supported formats are PDF, TXT, and Markdown.`,
    );
  }

  if (input.buffer.byteLength > ragConfig.uploadMaxBytes) {
    throw new Error(
      `File is too large. Maximum size is ${formatBytes(ragConfig.uploadMaxBytes)}.`,
    );
  }

  const checksum = createHash("sha256").update(input.buffer).digest("hex");
  const title = input.title?.trim() || titleFromFileName(input.fileName);
  const baseMetadata = {
    ...input.metadata,
    originalSizeBytes: input.buffer.byteLength,
  };

  const extracted = await extractTextFromBuffer({
    fileName: input.fileName,
    mimeType,
    buffer: input.buffer,
  });

  return ingestPreparedDocument({
    title,
    fileName: input.fileName,
    mimeType,
    checksum,
    sourceType: input.sourceType,
    language: input.language,
    metadata: baseMetadata,
    extracted,
  });
}

export async function ingestPreparedDocument(input: {
  title: string;
  fileName: string;
  mimeType: string;
  checksum: string;
  sourceType: SourceType;
  language?: string;
  metadata: JsonRecord;
  extracted: ExtractedText;
  chunkSize?: number;
  chunkOverlap?: number;
}): Promise<IngestionResult> {
  const chunkSize = input.chunkSize ?? ragConfig.chunkSize;
  const chunkOverlap = input.chunkOverlap ?? ragConfig.chunkOverlap;

  const { documentId, jobId } = await startIngestionRecord({
    title: input.title,
    sourceType: input.sourceType,
    fileName: input.fileName,
    mimeType: input.mimeType,
    checksum: input.checksum,
    language: input.language,
    metadata: input.metadata,
    configuration: {
      chunkSize,
      chunkOverlap,
      embeddingDimension: ragConfig.embeddingDimension,
      embeddingModel: ragConfig.embeddingModel,
    },
  });

  const previousQdrantCleanup = await deleteDocumentFromQdrant(documentId);
  logSyncOutcome("ingest pre-clean (re-ingest)", previousQdrantCleanup, {
    documentId,
  });

  try {
    const chunks = await chunkText(
      input.extracted.text,
      {
        chunkSize,
        overlap: chunkOverlap,
      },
      {
        pageBoundaries: input.extracted.pageBoundaries,
        sectionMarkers: input.extracted.sectionMarkers,
      },
    );

    if (chunks.length === 0) {
      throw new Error("No indexable text was found in the document.");
    }

    const embeddings = await embedTexts(
      chunks.map((chunk) => chunk.content),
      "passage",
    );
    const chunksWithEmbeddings = chunks.map((chunk, index) => ({
      ...chunk,
      embedding: embeddings[index].embedding,
      embeddingModel: embeddings[index].model,
    }));

    const { chunkIds } = await completeIngestion({
      documentId,
      jobId,
      chunks: chunksWithEmbeddings,
      metadata: {
        ...input.extracted.metadata,
        cleanedCharCount: input.extracted.text.length,
        chunkCount: chunks.length,
        embeddedChunkCount: chunksWithEmbeddings.length,
        embeddingModel: ragConfig.embeddingModel,
        embeddingDimension: ragConfig.embeddingDimension,
        totalTokenEstimate: chunks.reduce(
          (total, chunk) => total + chunk.tokenCount,
          0,
        ),
      },
    });

    const points: VectorPoint[] = chunkIds.map((id, index) => ({
      id,
      vector: embeddings[index].embedding,
      payload: {
        documentId,
        sourceType: input.sourceType,
        language: input.language ?? null,
        embeddingModel: embeddings[index].model,
      },
    }));

    const syncOutcome = await syncPointsToQdrant(points);
    logSyncOutcome("ingest dual-write", syncOutcome, {
      documentId,
      chunkCount: points.length,
    });
    if (syncOutcome.succeeded) {
      await markChunksQdrantSynced(chunkIds);
    }

    return {
      documentId,
      jobId,
      title: input.title,
      fileName: input.fileName,
      status: "indexed",
      chunksCreated: chunks.length,
      embeddingsCreated: chunksWithEmbeddings.length,
      tokenCount: chunks.reduce((total, chunk) => total + chunk.tokenCount, 0),
      charCount: input.extracted.text.length,
    };
  } catch (error) {
    await failIngestion({
      documentId,
      jobId,
      errorMessage: getErrorMessage(error),
    });
    throw error;
  }
}

function titleFromFileName(fileName: string) {
  const parsed = basename(fileName, extname(fileName));
  return parsed.replace(/[-_]+/g, " ").trim() || fileName;
}

function formatBytes(bytes: number) {
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes.toFixed(1)} MB`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unknown ingestion failure";
}

export function partChecksum(buffer: Buffer, partKey: string): string {
  const hasher = createHash("sha256");
  hasher.update(buffer);
  hasher.update("\0");
  hasher.update(partKey);
  return hasher.digest("hex");
}

export const newDocumentId = () => randomUUID();
