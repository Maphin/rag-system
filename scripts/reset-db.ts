import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const CONFIRM_FLAG = "--yes";
const KEEP_QDRANT_FLAG = "--keep-qdrant";

async function main() {
  const args = process.argv.slice(2);
  const confirmed = args.includes(CONFIRM_FLAG);
  const keepQdrant = args.includes(KEEP_QDRANT_FLAG);

  const { ragConfig } = await import("../src/server/config");

  printPlan({
    databaseUrl: ragConfig.databaseUrl,
    qdrantUrl: ragConfig.qdrantUrl,
    qdrantCollection: ragConfig.qdrantCollection,
    keepQdrant,
  });

  if (!confirmed) {
    console.error("\nRefusing to proceed without explicit confirmation.");
    console.error("Re-run as:  npm run db:reset -- --yes");
    console.error("Add --keep-qdrant to skip Qdrant cleanup (e.g. when offline).");
    process.exit(1);
  }

  const { closeDatabase, getPool } = await import("../src/server/db");

  try {
    if (!keepQdrant) {
      console.log("\nDropping Qdrant collection...");
      try {
        const { existed } = await dropQdrantCollection({
          url: ragConfig.qdrantUrl,
          apiKey: ragConfig.qdrantApiKey,
          collectionName: ragConfig.qdrantCollection,
        });
        console.log(
          existed
            ? `  Collection '${ragConfig.qdrantCollection}' deleted.`
            : `  Collection '${ragConfig.qdrantCollection}' did not exist.`,
        );
      } catch (error) {
        console.error(
          `  Qdrant cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        console.error(
          "  Aborting before touching Postgres to avoid an inconsistent state.",
        );
        console.error(
          "  Either fix Qdrant connectivity or re-run with --keep-qdrant.",
        );
        process.exit(1);
      }
    } else {
      console.log("\nSkipping Qdrant cleanup (--keep-qdrant).");
    }

    console.log("\nTruncating Postgres tables...");
    const pool = getPool();
    await pool.query(`
      TRUNCATE TABLE
        evaluation_results,
        evaluation_runs,
        evaluation_cases,
        query_sources,
        query_logs,
        ingestion_jobs,
        document_chunks,
        documents
      RESTART IDENTITY CASCADE
    `);
    console.log("  All data tables cleared. Schema preserved.");

    console.log("\nReset complete.");
    if (!keepQdrant) {
      console.log("Next steps:");
      console.log("  npm run db:qdrant-init   # recreate Qdrant collection");
      console.log("  npm run db:import        # re-ingest from data/corpus");
    } else {
      console.log("Note: Qdrant points were not deleted — they will be orphaned.");
      console.log("Run 'npm run db:sync-qdrant -- --gc' once Qdrant is reachable to clean them up.");
    }
  } finally {
    await closeDatabase();
  }
}

function printPlan(input: {
  databaseUrl: string;
  qdrantUrl: string;
  qdrantCollection: string;
  keepQdrant: boolean;
}) {
  const banner = "=".repeat(60);
  const maskedDb = input.databaseUrl.replace(/:\/\/[^:/@]+:[^@]+@/, "://***:***@");
  console.log(banner);
  console.log("DESTRUCTIVE — full database reset");
  console.log(banner);
  console.log(`Postgres : ${maskedDb}`);
  console.log("  TRUNCATE evaluation_results, evaluation_runs, evaluation_cases,");
  console.log("           query_sources, query_logs, ingestion_jobs,");
  console.log("           document_chunks, documents  (RESTART IDENTITY CASCADE)");
  console.log(`Qdrant   : ${input.qdrantUrl}`);
  if (input.keepQdrant) {
    console.log(`  SKIP (collection '${input.qdrantCollection}' will be left intact)`);
  } else {
    console.log(`  DROP collection '${input.qdrantCollection}'`);
  }
}

async function dropQdrantCollection(input: {
  url: string;
  apiKey?: string;
  collectionName: string;
}): Promise<{ existed: boolean }> {
  const { QdrantClient } = await import("@qdrant/js-client-rest");
  const client = new QdrantClient({
    url: input.url,
    apiKey: input.apiKey,
  });
  const exists = await client.collectionExists(input.collectionName);
  if (!exists.exists) {
    return { existed: false };
  }
  await client.deleteCollection(input.collectionName);
  return { existed: true };
}

main().catch((error) => {
  console.error("\nReset failed unexpectedly.");
  console.error(error);
  process.exit(1);
});
