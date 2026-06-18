import { getVectorStoreStatus } from "@/server/vector-store";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await getVectorStoreStatus();
    return Response.json(status);
  } catch (error) {
    return toErrorResponse(error);
  }
}
