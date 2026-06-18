import { AutoTokenizer } from "@huggingface/transformers";
import { ragConfig } from "@/server/config";

type Tokenizer = Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>;

let tokenizerPromise: Promise<Tokenizer> | null = null;
let warnedAboutChunkSize = false;

export async function getTokenizer(): Promise<Tokenizer> {
  if (!tokenizerPromise) {
    tokenizerPromise = AutoTokenizer.from_pretrained(ragConfig.embeddingModel);
    tokenizerPromise.then(maybeWarnChunkSizeExceedsMax).catch(() => {
    });
  }
  return tokenizerPromise;
}

export async function countTokensPerText(
  texts: readonly string[],
): Promise<number[]> {
  if (texts.length === 0) return [];

  const tokenizer = await getTokenizer();
  const cache = new Map<string, number>();
  const counts = new Array<number>(texts.length);

  for (let i = 0; i < texts.length; i += 1) {
    const text = texts[i];
    const cached = cache.get(text);
    if (cached !== undefined) {
      counts[i] = cached;
      continue;
    }
    const count = tokenizer.tokenize(text, { add_special_tokens: false }).length;
    cache.set(text, count);
    counts[i] = count;
  }

  return counts;
}

export async function countTokens(text: string): Promise<number> {
  const [count] = await countTokensPerText([text]);
  return count;
}

export async function getModelMaxLength(): Promise<number | null> {
  const tokenizer = await getTokenizer();
  const raw = (tokenizer as unknown as { model_max_length?: number })
    .model_max_length;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > 1_000_000) return null;
  return raw;
}

async function maybeWarnChunkSizeExceedsMax(tokenizer: Tokenizer) {
  if (warnedAboutChunkSize) return;
  const raw = (tokenizer as unknown as { model_max_length?: number })
    .model_max_length;
  if (typeof raw !== "number" || raw <= 0 || raw > 1_000_000) return;
  if (ragConfig.chunkSize > raw) {
    warnedAboutChunkSize = true;
    console.warn(
      `[tokenizer-service] RAG_CHUNK_SIZE=${ragConfig.chunkSize} exceeds the embedding model's max sequence length (${raw}). ` +
        `Chunks will be silently truncated by the embedding pipeline. Lower RAG_CHUNK_SIZE to <= ${raw - 16} (leaving room for special tokens).`,
    );
  }
}
