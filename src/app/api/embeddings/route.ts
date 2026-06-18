import { embedMissingChunks } from "@/server/embeddings/embedding-index-service";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await embedMissingChunks();
    return Response.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
