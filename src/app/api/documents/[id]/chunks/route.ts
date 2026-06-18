import { z } from "zod";
import {
  getDocument,
  getDocumentChunks,
} from "@/server/documents/repository";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ParamsSchema = z.object({
  id: z.string().uuid(),
});

export async function GET(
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

    const chunks = await getDocumentChunks(parsedParams.data.id);
    return Response.json({ document, chunks });
  } catch (error) {
    return toErrorResponse(error);
  }
}
