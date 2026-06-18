import { z } from "zod";
import { ragConfig } from "@/server/config";
import { runRetrievalEvaluation } from "@/server/evaluation/evaluation-service";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EvaluationRunSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  mode: z.enum(["retrieval", "rag"]).optional(),
  topK: z.number().int().min(1).max(20).optional(),
  minSimilarity: z.number().min(-1).max(1).optional(),
  vectorBackend: z.enum(["pgvector", "qdrant"]).optional(),
  metric: z.enum(["cosine", "ip", "l2"]).optional(),
  compareBackends: z.boolean().optional(),
  compareMetrics: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = EvaluationRunSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid evaluation run request.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const outcome = await runRetrievalEvaluation({
      name: parsed.data.name,
      description: parsed.data.description,
      mode: parsed.data.mode,
      topK: parsed.data.topK ?? ragConfig.searchTopK,
      minSimilarity: parsed.data.minSimilarity,
      vectorBackend: parsed.data.vectorBackend,
      metric: parsed.data.metric,
      compareBackends: parsed.data.compareBackends,
      compareMetrics: parsed.data.compareMetrics,
    });

    return Response.json(outcome);
  } catch (error) {
    return toErrorResponse(error);
  }
}
