import { z } from "zod";
import { reconcileQdrant } from "@/server/vector-store";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SyncSchema = z.object({
  documentId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = SyncSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid sync request.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const report = await reconcileQdrant({
      documentId: parsed.data.documentId,
    });
    return Response.json(report);
  } catch (error) {
    return toErrorResponse(error);
  }
}
