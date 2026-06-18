import { z } from "zod";
import { deleteDocument, getDocument } from "@/server/documents/repository";
import {
  deleteDocumentFromQdrant,
  logSyncOutcome,
} from "@/server/vector-store";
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

    return Response.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const parsedParams = ParamsSchema.safeParse(await params);
    if (!parsedParams.success) {
      return Response.json({ error: "Invalid document id." }, { status: 400 });
    }

    const documentId = parsedParams.data.id;
    const removed = await deleteDocument(documentId);

    if (!removed) {
      return Response.json({ error: "Document not found." }, { status: 404 });
    }

    const qdrantOutcome = await deleteDocumentFromQdrant(documentId);
    logSyncOutcome("document delete cascade", qdrantOutcome, { documentId });

    return Response.json({
      deletedDocumentId: documentId,
      qdrant: {
        attempted: qdrantOutcome.attempted,
        succeeded: qdrantOutcome.succeeded,
        errorMessage: qdrantOutcome.errorMessage,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
