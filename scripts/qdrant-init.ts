import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { ragConfig } = await import("../src/server/config");
  const { QdrantVectorStore } = await import(
    "../src/server/vector-store/qdrant-store"
  );

  const store = new QdrantVectorStore();
  await store.ensureCollection();
  console.log(
    `Qdrant collection '${ragConfig.qdrantCollection}' is ready at ${ragConfig.qdrantUrl} (dimension=${ragConfig.embeddingDimension}, distance=Cosine).`,
  );
}

main().catch((error) => {
  console.error("Qdrant collection initialization failed.");
  console.error(error);
  process.exit(1);
});
