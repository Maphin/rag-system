# RAG Coursework

End-to-end Retrieval-Augmented Generation (RAG) system over a user-supplied document corpus, built as a single Next.js App Router application with a modular monolith architecture.

## What's in the box

- **Next.js App Router** UI + server (single deploy)
- **PostgreSQL + pgvector** as the system of record (documents, chunks, embeddings, query logs, evaluation data)
- **Qdrant** as an optional second vector backend behind the same `VectorStore` interface
- **`@huggingface/transformers` + `intfloat/multilingual-e5-small`** for local 384-dim embeddings, with automatic `query:` / `passage:` prefixes
- **Ollama** as the local OpenAI-compatible generation server (default model: `qwen2.5:7b-instruct`)
- **Ingestion pipeline** for PDF, plain text, and Markdown sources — drag-and-drop upload in the UI
- **Evaluation harness** with retrieval + RAG metrics (Recall@k, MRR, nDCG@3/@5, retrieval/generation/total latency split, semantic_answer_similarity, groundedness, citation_accuracy, token_overlap_f1) and paired-comparison run groups

## Quick start

### 1. Prerequisites

- **Node.js ≥ 20.16** (uses Next.js 16 + Transformers.js ONNX runtime)
- **Docker Desktop** for the Postgres + Qdrant services
- **Ollama** for local LLM generation
- Free disk for your corpus + embeddings + Qdrant collection (rule of thumb: ≈ 15 KB per chunk including HNSW indexes)

### 2. Start Postgres and Qdrant

```powershell
docker compose up -d
```

This brings up:
- `rag-coursework-postgres` on port **5433**
- `rag-coursework-qdrant` on ports **6333** (REST) and **6334** (gRPC)

### 3. Start Ollama and pull the generation model

Ollama runs **outside Docker** on the host. One-time setup:

```powershell
ollama pull qwen2.5:7b-instruct
```

The Ollama Desktop app auto-serves on `http://localhost:11434` when launched. From the CLI: run `ollama serve` in a separate terminal. Verify with:

```powershell
curl http://localhost:11434/api/tags
```

The project talks to Ollama via its OpenAI-compatible endpoint (`/v1/chat/completions`), so the generation provider can be swapped without touching code — just change `GENERATION_BASE_URL` in `.env` to point at `llama.cpp`'s `llama-server`, `vLLM`, or a hosted OpenAI API.

### 4. Configure `.env`

Copy [`.env.example`](.env.example) to `.env`. Defaults work for the standard `docker compose` + Ollama setup. The knobs you may want to touch:

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://rag:rag@localhost:5433/rag` | Postgres connection (port 5433 from `docker-compose.yml`) |
| `EMBEDDING_MODEL` | `Xenova/multilingual-e5-small` | ONNX embedder used via `@huggingface/transformers` |
| `EMBEDDING_DIMENSION` | `384` | Must match the model |
| `EMBEDDING_NORMALIZE` | `true` | L2-normalise embeddings on output |
| `RAG_CHUNK_SIZE` | `400` | Chunk size in **real model tokens** (not whitespace words) |
| `RAG_CHUNK_OVERLAP` | `50` | Overlap, also in model tokens |
| `VECTOR_BACKEND` | `pgvector` | Active search backend (`pgvector` or `qdrant`) |
| `QDRANT_ENABLED` | `true` | Dual-write to Qdrant on ingest (independent of `VECTOR_BACKEND`) |
| `GENERATION_BASE_URL` | `http://localhost:11434/v1` | Ollama's OpenAI-compatible endpoint |
| `GENERATION_MODEL` | `qwen2.5:7b-instruct` | Must be a model already `ollama pull`-ed |
| `GENERATION_TIMEOUT_MS` | `180000` | Per-request timeout; first call after model unload is slow (cold start) |

### 5. Initialise the database and Qdrant collection

```powershell
npm install
npm run db:migrate
npm run db:qdrant-init
```

### 6. Add your documents

**Upload via the UI.** After step 7 (running the app), drop PDF, TXT or Markdown files into the Documents panel at <http://localhost:3000>. Each upload goes through the same pipeline: text extraction → cleaning → token-aware chunking → embedding with the `passage:` prefix → dual-write to pgvector + Qdrant.

Supported formats are PDF, TXT, Markdown. Expect roughly one chunk per ~250 source words on the default `chunkSize=400`; embedding is the bottleneck on CPU-only setups (≈ 30–60 minutes per 5 000 chunks).

### 7. Run the app

```powershell
npm run dev
```

The console at <http://localhost:3000> exposes:
- **Documents** panel: drag-and-drop upload, ingested documents with per-document chunk counts and Qdrant sync status
- **Search** form: vector-only or hybrid (vector + Postgres FTS) search, with optional document / source-type / language filters
- **Ask** form: full RAG with grounded prompt → Ollama → answer + cited sources (`[S1]`, `[S2]`, …)
- **Evaluation** panel: create benchmark cases, launch retrieval-only or full-RAG runs, toggle `Compare backends` (pgvector vs Qdrant) or `Compare metrics` (cosine/ip/l2), inspect per-case diff tables across paired runs
- **Vector store status** panel: active backend, collection name, sync counts, reconcile-to-Qdrant button

## Architecture quick reference

```
src/
├── app/                    # Next.js App Router routes and pages
│   ├── api/
│   │   ├── ask/            # POST /api/ask  → full RAG pipeline
│   │   ├── search/         # POST /api/search → retrieval-only
│   │   ├── documents/      # CRUD + chunk inspection
│   │   ├── evaluations/    # benchmark cases + runs
│   │   └── vector-store/   # status + reconcile
│   └── page.tsx            # DocumentConsole UI
├── components/
│   ├── document-console.tsx  # thin orchestrator that composes the hooks + sections
│   └── document-console/     # feature module: api client, hooks, utils, presentational components
└── server/
    ├── config.ts           # env-driven ragConfig
    ├── pagination.ts        # shared page parsing + paginated response helpers
    ├── ingestion/          # PDF/MD/TXT extract → chunk → persist
    ├── embeddings/         # @huggingface/transformers wrapper + tokenizer
    ├── retrieval/          # hybrid vector + FTS, RRF fusion
    ├── vector-store/       # VectorStore interface, pgvector + qdrant impls, dual-write sync
    ├── generation/         # grounded-prompt builder + OpenAI-SDK call to Ollama
    ├── evaluation/         # benchmark scoring (Recall, MRR, nDCG, SAS, groundedness, citation)
    └── documents/          # repository (CRUD)
```
