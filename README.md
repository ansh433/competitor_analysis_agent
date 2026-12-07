# Compass Intelligence

**An evidence-first competitor research agent built on LangGraph.**

Give Compass a company and the decision you are trying to make. It resolves the company's identity, researches it along four parallel tracks, discovers and profiles its competitors, closes evidence gaps in a bounded loop, and produces a dossier in which every material claim links to a stored, inspectable evidence record.

<p align="center"><img src="docs/images/overview.svg" alt="Compass overview: company and objective go into the LangGraph workflow, which produces a dossier, comparison matrix and evidence ledger" width="100%"></p>

---

## Highlights

- **Explicit LangGraph `StateGraph`.** 16 nodes, a four-way parallel fan-out with a true join, and two bounded loops. There is no open-ended ReAct loop: the code decides the order of steps, and the model fills typed schemas.
- **Structured extraction only.** Every Gemini call uses `with_structured_output` against a Pydantic schema. The final report is assembled by code from those objects, so every line maps to a claim object.
- **Evidence as first-class data.** Each claim is classified as `sourced_fact`, `calculated_result`, `analyst_inference` or `unavailable_information`. A deterministic verifier blocks unlinked claims and downgrades them before anything is persisted.
- **Durable pause and resume.** Typed state is checkpointed to Postgres JSONB after every node. If every Gemini key is rate-limited, the run pauses, and resume re-enters the graph at the saved stage without charging quota again.
- **Live, typed progress.** Stage and tool lifecycle events (with per-tool timings) are written to an event log and streamed to the browser as Base64 Protobuf over SSE.
- **Multi-tenant SaaS shell.** JWT auth, per-user workspaces, per-tier daily quotas enforced transactionally, admin user management, and conversation branching.
- **Runs without API keys.** `PROVIDER_MODE=deterministic` swaps search, fetch and model providers for fixed fakes, so the full stack (API, DB, graph, SSE and UI) runs locally and in CI.

---

## System architecture

<p align="center"><img src="docs/images/architecture.svg" alt="System architecture: browser, FastAPI backend, external providers and PostgreSQL" width="100%"></p>

| Layer | Responsibility |
|---|---|
| **React SPA** | Workspaces, research form, live progress timeline, dossier renderer (Markdown, GFM, KaTeX), comparison matrix, evidence dialog, admin and settings |
| **Routes** | Validate input, resolve the current user, delegate to services; domain errors are translated centrally |
| **Services** | Every lookup is scoped to the authenticated user; quota and run creation share one transaction |
| **Stream runner** | Runs the graph in a worker thread, relays typed events through a queue, persists the final artifact |
| **StateGraph** | The research workflow: fixed topology, typed state, runtime-injected dependencies |
| **Tools** | 15 Pydantic-in, Pydantic-out functions over three provider interfaces |
| **PostgreSQL** | Users, quotas, workspaces, companies, runs and checkpoints, evidence, comparisons, conversations, stream event log |

---

## The research graph

<p align="center"><img src="docs/images/research-graph.svg" alt="The LangGraph research graph: 16 nodes, four parallel branches, a gap loop and a verify loop" width="100%"></p>


---

## Evidence and citation model

<p align="center"><img src="docs/images/evidence-flow.svg" alt="Evidence flow: extraction produces evidence records and report claims, which the verifier keeps or downgrades" width="100%"></p>

Every evidence record stores the claim, the source title and URL, the publisher, the retrieval time, the relevant excerpt, the evidence type, a confidence score and a classification:

| Classification | Meaning |
|---|---|
| `sourced_fact` | Directly supported by the cited source |
| `calculated_result` | Computed from declared inputs (coverage and confidence scores) |
| `analyst_inference` | Interpretation based on cited evidence |
| `unavailable_information` | Explicitly not found in reviewed public sources |

**The verifier passes a claim when:**

1. it is labelled `unavailable_information`, **or**
2. it references accepted evidence records that carry a source URL, **and** each record's `/api/v1/evidence/{id}` link appears in the report.

Failing claims are replaced with "Unavailable information after citation verification" and the report is verified again before it is persisted. In the UI, clicking a citation loads the evidence record through the authenticated API into a dialog.

---

## Tech stack

| Area | Technology |
|---|---|
| Agent | LangGraph 1.x, LangChain Google GenAI, Pydantic |
| Backend | Python 3.12, FastAPI, SQLModel / SQLAlchemy, Alembic, psycopg 3 |
| Providers | Google Gemini, Tavily |
| Frontend | React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS 4, react-markdown, KaTeX, protobufjs |
| Contracts | Protocol Buffers (event stream), OpenAPI (generated TypeScript client) |
| Data | PostgreSQL 17 (JSONB); SQLite for isolated integration tests |
| Tooling | uv, Ruff, mypy, Biome, pytest, Playwright |
| Ops | Docker, Docker Compose, Render (API), Vercel (SPA), optional Sentry and SMTP |

---

## Project structure

```text
.
├── backend/
│   ├── app/
│   │   ├── agent/            # StateGraph and state types
│   │   ├── research/         # runs, checkpointing, stream runner, routes
│   │   ├── research_tools/   # 15 typed tools: company, competitors, analysis, reporting, persistence
│   │   ├── providers/        # Gemini, Tavily, safe fetcher, deterministic fakes, factory
│   │   ├── streaming/        # event schemas, Protobuf codec, event log
│   │   ├── auth/ users/ quotas/ conversations/
│   │   ├── core/             # config, db, security, errors
│   │   └── alembic/          # migrations
│   └── tests/integration/    # ASGI, graph, streaming, quotas, tenancy, resume
├── frontend/
│   ├── src/
│   │   ├── pages/            # landing, research, dossier, comparison, workspaces, admin
│   │   ├── components/       # dossier report, comparison matrix, research progress
│   │   ├── streaming/        # POST/SSE reader
│   │   └── proto/            # generated Protobuf schema
│   └── tests/                # Playwright end-to-end
├── proto/                    # canonical competitor_events.proto
├── docs/                     # architecture, graph, tools, evidence, security, testing, deployment
├── compose.yml
├── Dockerfile
└── render.yaml
```

---

## Getting started

**Requirements:** Python 3.12, [`uv`](https://docs.astral.sh/uv/), Node.js 24, npm, PostgreSQL 17 (or Docker).

```bash
cp .env.example .env          # fill in every placeholder
uv sync --project backend
npm ci
cd backend && uv run alembic upgrade head && cd ..
```

Run the API and the SPA in two terminals:

```bash
cd backend && uv run uvicorn app.main:app --reload
npm --workspace frontend run dev
```

Open <http://localhost:5173>.

**Create the first administrator** (no default password exists):

```bash
cd backend
INITIAL_SUPERUSER_EMAIL=admin@example.com \
INITIAL_SUPERUSER_PASSWORD='a-strong-one-time-password' \
uv run python -m app.bootstrap_admin
```

**Try it without API keys:** set `PROVIDER_MODE=deterministic` to run the real API, database, graph, SSE transport and UI against fixed providers.

**With Docker Compose:**

```bash
docker compose up --build
```

A migration service upgrades the database before the backend starts. The UI is served on `5173` and the API on `8000`.

---

## Configuration

All settings are read from the repository-root `.env`.

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | JWT signing key (32+ random characters) |
| `DATABASE_URL` | `postgresql+psycopg://…` |
| `GEMINI_API_KEY` … `GEMINI_API_KEY_4` | One to four Gemini keys for rotation |
| `TAVILY_API_KEY` | Tavily search key |
| `PROVIDER_MODE` | `live` or `deterministic` |
| `FRONTEND_HOST`, `BACKEND_CORS_ORIGINS` | Allowed browser origins |
| `STANDARD_RESEARCH_RUNS_PER_DAY` | Standard-tier daily quota (default 5) |
| `UPGRADED_RESEARCH_RUNS_PER_DAY` | Upgraded-tier daily quota (default 2) |
| `MAXIMUM_SOURCES_PER_RUN` | Search result budget (default 30) |
| `MAXIMUM_GAP_RESEARCH_LOOPS` | Gap loop bound (default 2) |
| `SUPERUSER_QUOTA_BYPASS` | Let administrators skip quotas |
| `SMTP_*`, `SENTRY_DSN` | Optional email delivery and error monitoring |

---

## Testing

All tests are integration tests and use deterministic providers; no live Gemini or Tavily calls are made.

```bash
cd backend
uv run ruff format --check . && uv run ruff check . && uv run mypy app
uv run pytest -q
cd ..
npm --workspace frontend run lint
npm --workspace frontend run build
npm --workspace frontend run test:e2e
```

| Suite | Covers |
|---|---|
| `test_research_graph.py` | Compiled graph: parallel branches, bounded gap loop, verification, paired tool start/end events |
| `test_research_runs.py` | Full stream to persisted dossier, tenant isolation, quota exhaustion, provider failures, rejected sources, pause and resume with a single quota charge |
| `test_streaming.py` | Event sequence, SSE framing, Protobuf encoding, persisted timeline |
| `test_gemini_rotation.py` | Round-robin keys and retryable vs non-retryable errors |
| `test_auth.py`, `test_workspaces.py`, `test_conversations.py` | Auth flows, ownership, branching |
| Playwright | Sign-up to streamed dossier, citations, matrix, branching, cross-user denial, exhausted quotas |

---

## API overview

All routes are under `/api/v1`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/password-recovery`, `POST /auth/password-reset` |
| Workspaces and companies | `/workspaces`, `/companies`, `/companies/{id}/tracking`, `/tracked-companies` |
| Research | `POST /research-runs`, `GET /research-runs`, `GET /research-runs/{id}`, `POST /research-runs/{id}/stream`, `POST /research-runs/{id}/resume` |
| Artifacts | `GET /evidence/{id}`, `GET /comparisons/{id}` |
| Conversations | `/conversations` (create, list, rename, delete), `POST /conversations/{id}/branches` |
| Account and admin | `/users/me`, `GET /quotas/me`, `/users` (admin user management) |
| Health | `GET /health` |

Generate the typed client and the Protobuf browser schema:

```bash
./scripts/generate-client.sh
npm --workspace frontend run generate:proto
```
