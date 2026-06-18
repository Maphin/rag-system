import { query } from "@/server/db";
import { toErrorResponse } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query("SELECT 1");
    return Response.json({
      ok: true,
      database: "available",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
