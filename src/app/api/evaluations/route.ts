import { getEvaluationDashboard } from "@/server/evaluation/evaluation-service";
import { toErrorResponse } from "@/server/http";
import { buildPaginatedResponse, parsePagination } from "@/server/pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const pagination = parsePagination(new URL(request.url).searchParams);
    const { cases, runs } = await getEvaluationDashboard(pagination);

    return Response.json({
      cases,
      runs: buildPaginatedResponse(runs, pagination),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
