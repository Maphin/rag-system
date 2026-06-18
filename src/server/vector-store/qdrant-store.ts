import { QdrantClient } from "@qdrant/js-client-rest";
import { ragConfig } from "@/server/config";
import type {
  VectorBackend,
  VectorPoint,
  VectorSearchFilters,
  VectorSearchHit,
  VectorSearchInput,
  VectorStore,
} from "./types";

type QdrantFilterClause =
  | { key: string; match: { value: string } }
  | { key: string; match: { any: string[] } };

type QdrantFilter = {
  must: QdrantFilterClause[];
};

const PAYLOAD_INDEXES: ReadonlyArray<{
  field_name: string;
  field_schema: "keyword";
}> = [
  { field_name: "document_id", field_schema: "keyword" },
  { field_name: "source_type", field_schema: "keyword" },
  { field_name: "language", field_schema: "keyword" },
  { field_name: "embedding_model", field_schema: "keyword" },
];

export class QdrantVectorStore implements VectorStore {
  readonly backend: VectorBackend = "qdrant";

  private readonly client: QdrantClient;
  private readonly collectionName: string;
  private readonly dimension: number;

  constructor(options?: {
    url?: string;
    apiKey?: string;
    collectionName?: string;
    dimension?: number;
  }) {
    this.client = new QdrantClient({
      url: options?.url ?? ragConfig.qdrantUrl,
      apiKey: options?.apiKey ?? ragConfig.qdrantApiKey,
    });
    this.collectionName = options?.collectionName ?? ragConfig.qdrantCollection;
    this.dimension = options?.dimension ?? ragConfig.embeddingDimension;
  }

  async ensureCollection(): Promise<void> {
    const { exists } = await this.client.collectionExists(this.collectionName);

    if (!exists) {
      await this.client.createCollection(this.collectionName, {
        vectors: {
          size: this.dimension,
          distance: "Cosine",
        },
        on_disk_payload: true,
      });
    }

    for (const index of PAYLOAD_INDEXES) {
      try {
        await this.client.createPayloadIndex(this.collectionName, {
          field_name: index.field_name,
          field_schema: index.field_schema,
          wait: true,
        });
      } catch (error) {
        if (!isAlreadyExistsError(error)) {
          throw error;
        }
      }
    }
  }

  async upsert(points: VectorPoint[]): Promise<void> {
    if (points.length === 0) {
      return;
    }

    await this.client.upsert(this.collectionName, {
      wait: true,
      points: points.map((point) => ({
        id: point.id,
        vector: point.vector,
        payload: {
          document_id: point.payload.documentId,
          source_type: point.payload.sourceType,
          language: point.payload.language,
          embedding_model: point.payload.embeddingModel,
        },
      })),
    });
  }

  async search(input: VectorSearchInput): Promise<VectorSearchHit[]> {
    if (input.metric && input.metric !== "cosine") {
      throw new Error(
        `QdrantVectorStore is pinned to cosine distance; received metric '${input.metric}'. ` +
          `Run the similarity-metric experiment against the pgvector backend.`,
      );
    }
    const filter = buildFilter(input.filters);
    const result = await this.client.search(this.collectionName, {
      vector: input.embedding,
      limit: input.topK,
      filter,
      with_payload: false,
      with_vector: false,
    });

    return result.map((point) => {
      const similarity = Number(point.score);
      return {
        chunkId: String(point.id),
        similarity,
        distance: 1 - similarity,
      };
    });
  }

  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await this.client.delete(this.collectionName, {
      wait: true,
      points: ids,
    });
  }

  async deleteByDocument(documentId: string): Promise<void> {
    await this.client.delete(this.collectionName, {
      wait: true,
      filter: {
        must: [
          {
            key: "document_id",
            match: { value: documentId },
          },
        ],
      },
    });
  }
}

function buildFilter(filters?: VectorSearchFilters): QdrantFilter | undefined {
  if (!filters) {
    return undefined;
  }

  const must: QdrantFilterClause[] = [];

  if (filters.documentIds && filters.documentIds.length > 0) {
    must.push({
      key: "document_id",
      match: { any: filters.documentIds },
    });
  }

  if (filters.sourceType) {
    must.push({
      key: "source_type",
      match: { value: filters.sourceType },
    });
  }

  if (filters.language) {
    must.push({
      key: "language",
      match: { value: filters.language },
    });
  }

  return must.length > 0 ? { must } : undefined;
}

function isAlreadyExistsError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes("already exists") ||
    message.includes("already indexed") ||
    message.includes("index already exists")
  );
}
