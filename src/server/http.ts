export function toErrorResponse(error: unknown) {
  const message =
    error instanceof Error ? error.message : "Unexpected server error.";
  const isClientError =
    message.includes("Unsupported file type") ||
    message.includes("File is too large") ||
    message.includes("No indexable text") ||
    message.includes("Evaluation question is required") ||
    message.includes("At least one expected document") ||
    message.includes("Create at least one evaluation case") ||
    message.includes("Evaluation run was not found");

  return Response.json(
    {
      error: message,
    },
    {
      status: isClientError ? 400 : 503,
    },
  );
}
