import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { closeDatabase } = await import("../src/server/db");
  const { embedMissingChunks } = await import(
    "../src/server/embeddings/embedding-index-service"
  );

  try {
    const result = await embedMissingChunks();
    console.log(
      `Embedded ${result.embeddingsCreated} of ${result.chunksFound} chunks missing embeddings. Qdrant-synced: ${result.qdrantSynced}.`,
    );
  } finally {
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error("Embedding backfill failed.");
  console.error(error);
  process.exitCode = 1;
});
