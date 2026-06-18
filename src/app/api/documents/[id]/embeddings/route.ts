import { z } from "zod";
import { getDocument } from "@/server/documents/repository";
import { embedMissingChunks } from "@/server/embeddings/embedding-index-service";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ParamsSchema = z.object({
  id: z.string().uuid(),
});

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const parsedParams = ParamsSchema.safeParse(await params);
    if (!parsedParams.success) {
      return Response.json({ error: "Invalid document id." }, { status: 400 });
    }

    const document = await getDocument(parsedParams.data.id);
    if (!document) {
      return Response.json({ error: "Document not found." }, { status: 404 });
    }

    const result = await embedMissingChunks(parsedParams.data.id);
    return Response.json({ documentId: document.id, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
