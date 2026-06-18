import {
  getChunksMissingEmbeddings,
  markChunksQdrantSynced,
  updateChunkEmbeddings,
} from "@/server/documents/repository";
import {
  logSyncOutcome,
  syncPointsToQdrant,
  type VectorPoint,
} from "@/server/vector-store";
import { embedTexts } from "./embedding-service";

export type EmbeddingIndexResult = {
  chunksFound: number;
  embeddingsCreated: number;
  qdrantSynced: number;
};

export async function embedMissingChunks(
  documentId?: string,
): Promise<EmbeddingIndexResult> {
  const chunks = await getChunksMissingEmbeddings(documentId);

  if (chunks.length === 0) {
    return {
      chunksFound: 0,
      embeddingsCreated: 0,
      qdrantSynced: 0,
    };
  }

  const embeddings = await embedTexts(
    chunks.map((chunk) => chunk.content),
    "passage",
  );

  await updateChunkEmbeddings(
    chunks.map((chunk, index) => ({
      id: chunk.id,
      embedding: embeddings[index].embedding,
      embeddingModel: embeddings[index].model,
    })),
  );

  const points: VectorPoint[] = chunks.map((chunk, index) => ({
    id: chunk.id,
    vector: embeddings[index].embedding,
    payload: {
      documentId: chunk.documentId,
      sourceType: chunk.sourceType,
      language: chunk.language,
      embeddingModel: embeddings[index].model,
    },
  }));

  const syncOutcome = await syncPointsToQdrant(points);
  logSyncOutcome("embed-missing dual-write", syncOutcome, {
    chunkCount: points.length,
  });

  let qdrantSynced = 0;
  if (syncOutcome.succeeded) {
    await markChunksQdrantSynced(chunks.map((chunk) => chunk.id));
    qdrantSynced = chunks.length;
  }

  return {
    chunksFound: chunks.length,
    embeddingsCreated: embeddings.length,
    qdrantSynced,
  };
}
