import { z } from "zod";
import { addEvaluationCase } from "@/server/evaluation/evaluation-service";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EvaluationCaseSchema = z.object({
  question: z.string().min(1),
  expectedAnswer: z.string().optional(),
  expectedDocumentIds: z.array(z.string().uuid()).default([]),
  expectedChunkIds: z.array(z.string().uuid()).default([]),
  split: z.string().min(1).optional(),
  notes: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = EvaluationCaseSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid evaluation case request.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const evaluationCase = await addEvaluationCase({
      question: parsed.data.question,
      expectedAnswer: parsed.data.expectedAnswer,
      expectedDocumentIds: parsed.data.expectedDocumentIds,
      expectedChunkIds: parsed.data.expectedChunkIds,
      split: parsed.data.split,
      notes: parsed.data.notes,
    });

    return Response.json({ case: evaluationCase });
  } catch (error) {
    return toErrorResponse(error);
  }
}
