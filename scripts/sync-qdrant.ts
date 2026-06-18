import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const BATCH_SIZE = 100;
const GC_SCROLL_BATCH = 256;

type CliOptions = {
  documentId?: string;
  gc: boolean;
};

async function main() {
  const { ragConfig } = await import("../src/server/config");
  const { closeDatabase, query } = await import("../src/server/db");
  const {
    countChunksNeedingQdrantSync,
    getChunksNeedingQdrantSync,
    markChunksQdrantSynced,
  } = await import("../src/server/documents/repository");
  const { QdrantVectorStore } = await import(
    "../src/server/vector-store/qdrant-store"
  );

  const options = parseCliArgs();

  try {
    const store = new QdrantVectorStore();
    await store.ensureCollection();

    const totalPending = options.documentId
      ? (await getChunksNeedingQdrantSync({ documentId: options.documentId }))
          .length
      : await countChunksNeedingQdrantSync();

    if (totalPending === 0) {
      console.log("All chunks are already synced to Qdrant.");
    } else {
      console.log(
        `Syncing up to ${totalPending} chunk(s) to Qdrant collection '${ragConfig.qdrantCollection}' at ${ragConfig.qdrantUrl}.`,
      );

      let synced = 0;
      while (true) {
        const batch = await getChunksNeedingQdrantSync({
          documentId: options.documentId,
          limit: BATCH_SIZE,
        });
        if (batch.length === 0) break;

        const points = batch.map((chunk) => ({
          id: chunk.id,
          vector: chunk.embedding,
          payload: {
            documentId: chunk.documentId,
            sourceType: chunk.sourceType,
            language: chunk.language,
            embeddingModel: chunk.embeddingModel,
          },
        }));

        await store.upsert(points);
        await markChunksQdrantSynced(batch.map((chunk) => chunk.id));

        synced += batch.length;
        console.log(`  ...${synced}/${totalPending} chunks synced.`);

        if (batch.length < BATCH_SIZE) break;
      }
      console.log(`Forward sync complete: ${synced} chunk(s) reconciled.`);
    }

    if (options.gc) {
      await runGarbageCollection({
        store,
        collectionName: ragConfig.qdrantCollection,
        url: ragConfig.qdrantUrl,
        apiKey: ragConfig.qdrantApiKey,
        query,
        documentId: options.documentId,
      });
    }
  } finally {
    await closeDatabase();
  }
}

async function runGarbageCollection(args: {
  store: import("../src/server/vector-store/qdrant-store").QdrantVectorStore;
  collectionName: string;
  url: string;
  apiKey?: string;
  query: typeof import("../src/server/db").query;
  documentId?: string;
}) {
  const { QdrantClient } = await import("@qdrant/js-client-rest");
  const client = new QdrantClient({ url: args.url, apiKey: args.apiKey });

  console.log(
    `Scanning Qdrant collection '${args.collectionName}' for orphan points...`,
  );

  const orphanIds: string[] = [];
  let nextOffset: string | number | undefined | null = undefined;

  while (true) {
    const response = await client.scroll(args.collectionName, {
      limit: GC_SCROLL_BATCH,
      offset: nextOffset ?? undefined,
      with_payload: args.documentId ? true : false,
      with_vector: false,
    });

    const ids = response.points
      .filter((point) => {
        if (!args.documentId) return true;
        const payload = point.payload as
          | { document_id?: string }
          | undefined;
        return payload?.document_id === args.documentId;
      })
      .map((point) => String(point.id));

    if (ids.length > 0) {
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
      const existing = await args.query<{ id: string }>(
        `SELECT id::text AS id FROM document_chunks
         WHERE id IN (${placeholders}) AND embedding IS NOT NULL`,
        ids,
      );
      const live = new Set(existing.rows.map((row) => row.id));
      for (const id of ids) {
        if (!live.has(id)) orphanIds.push(id);
      }
    }

    if (!response.next_page_offset) break;
    nextOffset = response.next_page_offset as string | number;
  }

  if (orphanIds.length === 0) {
    console.log("No orphan points found.");
    return;
  }

  console.log(`Deleting ${orphanIds.length} orphan point(s)...`);
  await args.store.deleteByIds(orphanIds);
  console.log("Garbage collection complete.");
}

function parseCliArgs(): CliOptions {
  const args = process.argv.slice(2);
  const options: CliOptions = { gc: false };

  for (const arg of args) {
    if (arg === "--gc") {
      options.gc = true;
      continue;
    }
    if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    if (!/^[0-9a-fA-F-]{36}$/.test(arg)) {
      throw new Error(
        `First positional argument must be a document UUID. Received: '${arg}'.`,
      );
    }
    options.documentId = arg;
  }

  return options;
}

main().catch((error) => {
  console.error("Qdrant reconciliation failed.");
  console.error(error);
  process.exit(1);
});
