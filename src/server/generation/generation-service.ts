import OpenAI from "openai";
import { ragConfig } from "@/server/config";
import type { SearchResult } from "@/server/retrieval/types";
import { buildGroundedPrompt, extractCitedSourceIds } from "./prompt";

let client: OpenAI | null = null;

export type GroundedAnswer = {
  answer: string;
  model: string;
  citedSourceIds: Set<string>;
  sourceIds: string[];
};

export async function generateGroundedAnswer(input: {
  question: string;
  sources: SearchResult[];
}): Promise<GroundedAnswer> {
  if (input.sources.length === 0) {
    return {
      answer:
        "The provided context is insufficient to answer the question because no relevant sources were retrieved.",
      model: ragConfig.generationModel,
      citedSourceIds: new Set(),
      sourceIds: [],
    };
  }

  const prompt = buildGroundedPrompt(input);
  const llm = getLlmClient();

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    ragConfig.generationTimeoutMs,
  );

  let answer: string;
  try {
    const response = await llm.chat.completions.create(
      {
        model: ragConfig.generationModel,
        messages: [
          { role: "system", content: prompt.instructions },
          { role: "user", content: prompt.input },
        ],
        temperature: ragConfig.generationTemperature,
        max_tokens: ragConfig.generationMaxOutputTokens,
      },
      { signal: controller.signal },
    );
    answer = (response.choices[0]?.message?.content ?? "").trim();
  } catch (error) {
    throw enrichLlmError(error);
  } finally {
    clearTimeout(timeout);
  }

  return {
    answer:
      answer ||
      "The model did not return an answer. The provided context may be insufficient.",
    model: ragConfig.generationModel,
    citedSourceIds: extractCitedSourceIds(answer, prompt.sourceIds),
    sourceIds: prompt.sourceIds,
  };
}

function getLlmClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      baseURL: ragConfig.generationBaseUrl,
      apiKey: ragConfig.generationApiKey,
    });
  }
  return client;
}

function enrichLlmError(error: unknown): Error {
  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return new Error(
        `Generation timed out after ${ragConfig.generationTimeoutMs} ms. ` +
          `Increase GENERATION_TIMEOUT_MS, switch to a smaller model, or check that the local LLM is responding.`,
      );
    }
    const message = error.message.toLowerCase();
    if (
      message.includes("econnrefused") ||
      message.includes("fetch failed") ||
      message.includes("connect")
    ) {
      return new Error(
        `Cannot reach the local LLM at ${ragConfig.generationBaseUrl}. ` +
          `Is Ollama running? Try: 'ollama serve' (or 'ollama run ${ragConfig.generationModel}').`,
      );
    }
    if (message.includes("model") && message.includes("not found")) {
      return new Error(
        `The model '${ragConfig.generationModel}' is not available locally. Pull it first: ` +
          `'ollama pull ${ragConfig.generationModel}'.`,
      );
    }
    return error;
  }
  return new Error(`Unexpected generation error: ${String(error)}`);
}
