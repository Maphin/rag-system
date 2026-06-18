import { z } from "zod";
import { ragConfig } from "@/server/config";
import { answerQuestion } from "@/server/generation/answer-service";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AskSchema = z.object({
  question: z.string().min(1),
  topK: z.number().int().min(1).max(20).optional(),
  minSimilarity: z.number().min(-1).max(1).optional(),
  filters: z
    .object({
      documentIds: z.array(z.string().uuid()).optional(),
      sourceType: z.enum(["upload", "seeded", "external"]).optional(),
      language: z.string().min(1).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AskSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid question request.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const result = await answerQuestion({
      question: parsed.data.question,
      topK: parsed.data.topK ?? ragConfig.searchTopK,
      minSimilarity: parsed.data.minSimilarity,
      filters: parsed.data.filters,
    });

    return Response.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
