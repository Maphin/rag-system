import type { VectorBackend } from "@/server/vector-store/types";

export const ragConfig = {
  databaseUrl:
    process.env.DATABASE_URL ??
    "",
  chunkSize: readNumber("RAG_CHUNK_SIZE", 400),
  chunkOverlap: readNumber("RAG_CHUNK_OVERLAP", 50),
  uploadMaxBytes: readNumber("UPLOAD_MAX_BYTES", 10 * 1024 * 1024),
  embeddingModel:
    process.env.EMBEDDING_MODEL ?? "Xenova/multilingual-e5-small",
  embeddingDimension: readNumber("EMBEDDING_DIMENSION", 384),
  embeddingBatchSize: readNumber("EMBEDDING_BATCH_SIZE", 8),
  embeddingNormalize: readBoolean("EMBEDDING_NORMALIZE", true),
  searchTopK: readNumber("SEARCH_TOP_K", 5),
  generationBaseUrl:
    process.env.GENERATION_BASE_URL ?? "http://localhost:11434/v1",
  generationApiKey: process.env.GENERATION_API_KEY ?? "ollama",
  generationModel: process.env.GENERATION_MODEL ?? "qwen2.5:7b-instruct",
  generationMaxOutputTokens: readNumber("GENERATION_MAX_OUTPUT_TOKENS", 700),
  generationTemperature: readFloat("GENERATION_TEMPERATURE", 0.2),
  generationTimeoutMs: readNumber("GENERATION_TIMEOUT_MS", 180_000),
  vectorBackend: readVectorBackend(),
  qdrantUrl: process.env.QDRANT_URL ?? "http://localhost:6333",
  qdrantApiKey: process.env.QDRANT_API_KEY,
  qdrantCollection:
    process.env.QDRANT_COLLECTION ?? "rag_chunks_e5_small_384",
  qdrantEnabled: readQdrantEnabled(),
  evaluationConcurrency: readNumber("RAG_EVAL_CONCURRENCY", 4),
};

function readNumber(name: string, fallback: number) {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readFloat(name: string, fallback: number) {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number.parseFloat(rawValue);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readBoolean(name: string, fallback: boolean) {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === "") return fallback;
  if (raw === "true" || raw === "1" || raw === "yes") return true;
  if (raw === "false" || raw === "0" || raw === "no") return false;
  return fallback;
}

function readVectorBackend(): VectorBackend {
  const raw = process.env.VECTOR_BACKEND?.trim().toLowerCase();
  if (raw === "pgvector" || raw === "qdrant") {
    return raw;
  }
  return "pgvector";
}

function readQdrantEnabled(): boolean {
  if (readVectorBackend() === "qdrant") {
    return true;
  }
  const raw = process.env.QDRANT_ENABLED?.trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}
