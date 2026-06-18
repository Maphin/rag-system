import { listDocuments } from "@/server/documents/repository";
import { toErrorResponse } from "@/server/http";
import { ingestDocument } from "@/server/ingestion/ingestion-service";
import { buildPaginatedResponse, parsePagination } from "@/server/pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const pagination = parsePagination(new URL(request.url).searchParams);
    const documents = await listDocuments(pagination);
    return Response.json(buildPaginatedResponse(documents, pagination));
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return Response.json(
        { error: "A document file is required." },
        { status: 400 },
      );
    }

    const languageValue = formData.get("language");
    const language =
      typeof languageValue === "string" && languageValue.trim().length > 0
        ? languageValue.trim()
        : undefined;

    const result = await ingestDocument({
      fileName: file.name,
      mimeType: file.type,
      buffer: Buffer.from(await file.arrayBuffer()),
      sourceType: "upload",
      language,
      metadata: {
        uploadedVia: "web-ui",
      },
    });

    return Response.json({ document: result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
