import { pipeline } from "@huggingface/transformers";
import { ragConfig } from "@/server/config";

type FeatureExtractionPipeline = (
  input: string | string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<TensorLike>;
type TensorLike = {
  data: Iterable<number>;
  dims?: number[];
};

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

export type EmbeddingRole = "query" | "passage";

export type EmbeddingResult = {
  embedding: number[];
  model: string;
  dimension: number;
};

export async function embedText(
  text: string,
  role: EmbeddingRole = "passage",
): Promise<EmbeddingResult> {
  const [embedding] = await embedTexts([text], role);
  return embedding;
}

export async function embedTexts(
  texts: string[],
  role: EmbeddingRole = "passage",
): Promise<EmbeddingResult[]> {
  if (texts.length === 0) {
    return [];
  }

  const extractor = await getExtractor();
  const prefixed = texts.map((text) => applyRolePrefix(text, role));
  const results: EmbeddingResult[] = [];

  for (let index = 0; index < prefixed.length; index += ragConfig.embeddingBatchSize) {
    const batch = prefixed.slice(index, index + ragConfig.embeddingBatchSize);
    const output = (await extractor(batch, {
      pooling: "mean",
      normalize: ragConfig.embeddingNormalize,
    })) as TensorLike;

    results.push(...tensorToEmbeddings(output, batch.length));
  }

  return results;
}

export function toPgVector(embedding: number[]) {
  return `[${embedding.map((value) => Number(value).toFixed(8)).join(",")}]`;
}

export function modelUsesRolePrefix(modelName: string = ragConfig.embeddingModel) {
  const lowered = modelName.toLowerCase();
  return lowered.includes("e5");
}

function applyRolePrefix(text: string, role: EmbeddingRole) {
  if (!modelUsesRolePrefix()) {
    return text;
  }
  return role === "query" ? `query: ${text}` : `passage: ${text}`;
}

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline(
      "feature-extraction",
      ragConfig.embeddingModel,
    ) as Promise<FeatureExtractionPipeline>;
  }

  return extractorPromise;
}

function tensorToEmbeddings(output: TensorLike, batchSize: number): EmbeddingResult[] {
  const values = Array.from(output.data, Number);
  const dimension = output.dims?.at(-1) ?? ragConfig.embeddingDimension;

  if (dimension !== ragConfig.embeddingDimension) {
    throw new Error(
      `Embedding dimension mismatch. Expected ${ragConfig.embeddingDimension}, got ${dimension}.`,
    );
  }

  if (values.length !== batchSize * dimension) {
    throw new Error(
      `Unexpected embedding output size. Expected ${batchSize * dimension}, got ${values.length}.`,
    );
  }

  const embeddings: EmbeddingResult[] = [];
  for (let index = 0; index < batchSize; index += 1) {
    const start = index * dimension;
    embeddings.push({
      embedding: values.slice(start, start + dimension),
      model: ragConfig.embeddingModel,
      dimension,
    });
  }

  return embeddings;
}
