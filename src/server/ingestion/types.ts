export type SourceType = "upload" | "seeded" | "external";

export type JsonRecord = Record<string, unknown>;

export type IngestDocumentInput = {
  fileName: string;
  mimeType?: string;
  buffer: Buffer;
  sourceType: SourceType;
  title?: string;
  language?: string;
  metadata?: JsonRecord;
};

export type PageBoundary = {
  pageNumber: number;
  charStart: number;
  charEnd: number;
};

export type SectionMarker = {
  charOffset: number;
  title: string;
  level: number;
};

export type ExtractedText = {
  text: string;
  metadata: JsonRecord;
  pageBoundaries?: PageBoundary[];
  sectionMarkers?: SectionMarker[];
};

export type PreparedChunk = {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  charStart: number;
  charEnd: number;
  pageFrom: number | null;
  pageTo: number | null;
  sectionTitle: string | null;
  metadata: JsonRecord;
  embedding?: number[];
  embeddingModel?: string;
};

export type IngestionResult = {
  documentId: string;
  jobId: string;
  title: string;
  fileName: string;
  status: "indexed";
  chunksCreated: number;
  embeddingsCreated: number;
  tokenCount: number;
  charCount: number;
};
