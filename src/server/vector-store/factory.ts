import { ragConfig } from "@/server/config";
import { PgVectorStore } from "./pgvector-store";
import { QdrantVectorStore } from "./qdrant-store";
import type { VectorBackend, VectorStore } from "./types";

const instances = new Map<VectorBackend, VectorStore>();

export function getVectorStore(): VectorStore {
  return getVectorStoreFor(ragConfig.vectorBackend);
}

export function getVectorStoreFor(backend: VectorBackend): VectorStore {
  const cached = instances.get(backend);
  if (cached) {
    return cached;
  }

  const store = createStore(backend);
  instances.set(backend, store);
  return store;
}

function createStore(backend: VectorBackend): VectorStore {
  switch (backend) {
    case "pgvector":
      return new PgVectorStore();
    case "qdrant":
      return new QdrantVectorStore();
    default: {
      const exhaustive: never = backend;
      throw new Error(`Unknown vector backend: ${exhaustive as string}`);
    }
  }
}
