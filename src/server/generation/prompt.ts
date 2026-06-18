import type { SearchResult } from "@/server/retrieval/types";

export type GroundedPrompt = {
  instructions: string;
  input: string;
  sourceIds: string[];
};

export function buildGroundedPrompt(input: {
  question: string;
  sources: SearchResult[];
}): GroundedPrompt {
  const sourceIds = input.sources.map((_, index) => sourceId(index));
  const context = input.sources
    .map((source, index) => {
      const id = sourceIds[index];
      return [
        `[${id}]`,
        `Document: ${source.documentTitle}`,
        `File: ${source.fileName}`,
        `Chunk: ${source.chunkIndex + 1}`,
        `Similarity: ${source.similarity.toFixed(4)}`,
        "Content:",
        source.content,
      ].join("\n");
    })
    .join("\n\n---\n\n");

  return {
    sourceIds,
    instructions: [
      "You are a grounded question-answering component in a RAG system.",
      "Answer only from the provided sources.",
      "Do not use outside knowledge.",
      "Cite every factual claim with source ids like [S1] or [S2].",
      "If the sources do not contain enough evidence, say that the provided context is insufficient.",
      "Keep the answer concise and technical.",
    ].join(" "),
    input: [
      "Question:",
      input.question,
      "",
      "Retrieved sources:",
      context,
      "",
      "Answer requirements:",
      "- Give a direct answer if supported.",
      "- Include citations inline.",
      "- Add a final line starting with Sources: followed by the cited source ids.",
    ].join("\n"),
  };
}

export function extractCitedSourceIds(answer: string, allowedSourceIds: string[]) {
  const allowed = new Set(allowedSourceIds);
  const cited = new Set<string>();
  const matches = answer.matchAll(/\bS(\d+)\b/gi);

  for (const match of matches) {
    const sourceId = `S${match[1]}`;
    if (allowed.has(sourceId)) {
      cited.add(sourceId);
    }
  }

  return cited;
}

function sourceId(index: number) {
  return `S${index + 1}`;
}
