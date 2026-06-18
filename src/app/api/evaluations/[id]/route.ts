import { getEvaluationRunDetail } from "@/server/evaluation/evaluation-service";
import { toErrorResponse } from "@/server/http";
import { buildPaginatedResponse, parsePagination } from "@/server/pagination";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ParamsSchema = z.object({
  id: z.string().uuid(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const parsedParams = ParamsSchema.safeParse(await params);
    if (!parsedParams.success) {
      return Response.json({ error: "Invalid evaluation run id." }, { status: 400 });
    }

    const pagination = parsePagination(new URL(request.url).searchParams);
    const { run, results } = await getEvaluationRunDetail(
      parsedParams.data.id,
      pagination,
    );

    return Response.json({
      run,
      results: buildPaginatedResponse(results, pagination),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
