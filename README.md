<h1 align="center">Survai</h1>

<p align="center">
  <strong>Open-source AI survey lifecycle for M&amp;E and CSO teams</strong>
</p>

<p align="center">
  Plan → Build → Review → Collect → Analyze → Report<br />
  Deterministic metrics. Optional LLM assistance. Self-hostable.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js" />
  <img src="https://img.shields.io/badge/FastAPI-0.115-009688" alt="FastAPI" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT" />
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#configuration">Config</a> ·
  <a href="OPEN_SOURCE.md">OSS scope</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <img src="frontend/public/landing-v2/media/hero-demo.png" alt="Survai landing preview" width="920" />
</p>

---

## Why Survai

CSOs and M&E teams still bounce between Word docs, Kobo/ODK, spreadsheets, and donor report templates. Survai keeps the full lifecycle in one workspace:

| Stage | What you get |
| --- | --- |
| **Plan** | Research goal → structured survey plan |
| **Build** | AI-assisted questionnaire with full human edit control |
| **Review** | Design-quality checks before publish |
| **Collect** | Public web collection (`/s/...`) |
| **Analyze** | Deterministic stats, filters, saved views |
| **Report** | Narrative reports + chat grounded in computed metrics |
| **Assistant** | Org knowledge-base chat across surveys, reports, and reviews |

**Core rule:** AI drafts language; Python/SQL owns the numbers. Metrics are never invented by the model.

Pilot context (DICDO / Code for Africa) informed the product — see [`docs/PRODUCT_BRIEF.md`](./docs/PRODUCT_BRIEF.md). Real partner data is **not** in this repo ([`OPEN_SOURCE.md`](./OPEN_SOURCE.md)).

---

## Quick start

**Prerequisites:** Docker, [Bun](https://bun.sh) (or Node 20+), Python 3.12 ([uv](https://docs.astral.sh/uv/) recommended).

```bash
# Terminal 1 — API + Postgres
cd backend
cp .env.example .env
docker compose up --build

# Terminal 2 — web app
cd frontend
cp .env.example .env.local
bun install
bun run dev
```

| Service | URL |
| --- | --- |
| App | http://localhost:3000 |
| API docs | http://localhost:8000/docs |
| Health | http://localhost:8000/api/v1/health |

Bootstrap admin credentials come from `FIRST_SUPERUSER_*` in `backend/.env` (defaults are local-only placeholders).

### API without Docker for the app process

```bash
cd backend
uv python install 3.12
uv venv --python 3.12 .venv && source .venv/bin/activate
uv pip install -r requirements.txt
cp .env.example .env
docker compose up -d db
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

More detail: [`backend/README.md`](./backend/README.md) · [`frontend/README.md`](./frontend/README.md).

---

## Features

- **Org workspaces** — seats, invites, feature flags, JWT + httpOnly cookies (email OTP + optional Google sign-in)
- **Survey builder** — sections, question types, branching, versioning
- **Collection** — respondent-facing flow; anonymous or identified modes
- **Analytics** — counts, rates, distributions, comparisons; saved analysis views
- **Reports** — generate + stream progress; chat over report metrics
- **Org assistant** — RAG over indexed surveys/reports/reviews + light tool loop (analytics / saved views / reports)
- **i18n** — UI locale support for org users
- **Optional jobs** — Redis/ARQ for long report work; inline fallback when Redis is unset

AI is **optional**. Without `CFA_SANDBOX_API_KEY` / `GEMINI_API_KEY`, CRUD and analytics still run; LLM routes return clear errors.

---

## Architecture

```mermaid
flowchart LR
  UI[Next.js 16] -->|HTTPS + cookies| API[FastAPI]
  API --> DB[(PostgreSQL 16)]
  API --> Stats[Deterministic analytics]
  API --> LLM[AI gateway\nCfA Bedrock / Gemini]
  API --> Emb[Local HF embeddings\nFastEmbed]
  Stats --> DB
  LLM -->|narrative only| API
```

| Layer | Stack |
| --- | --- |
| Web | Next.js 16, TypeScript, Tailwind v4, shadcn/ui, TanStack Query |
| API | FastAPI, SQLAlchemy 2 async, Alembic, Pydantic v2 |
| Data | PostgreSQL 16 |
| AI | `backend/app/ai/client.py` — CfA sandbox primary, Gemini backup |
| Embeddings | FastEmbed · `BAAI/bge-small-en-v1.5` (runtime download; MIT model card) |

```
survai/
├── frontend/          # App Router UI (lifecycle + landing + assistant)
├── backend/           # FastAPI (auth → reports, assistant, RAG)
├── docs/              # Product brief, tech notes
├── OPEN_SOURCE.md     # Scope, governance, AI keys
├── CONTRIBUTING.md
└── SECURITY.md
```

Invariant: **responses → analytics metrics → optional LLM narrative** — never the reverse for numbers.

---

## Configuration

Templates (copy, never commit secrets):

- [`backend/.env.example`](./backend/.env.example)
- [`backend/.env.production.example`](./backend/.env.production.example)
- [`frontend/.env.example`](./frontend/.env.example)

| Variable | Where | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | backend | Async Postgres URL (`postgresql+asyncpg://…`) |
| `CORS_ORIGINS` / `FRONTEND_URL` | backend | Browser origin for cookies + email links |
| `JWT_SECRET_KEY` | backend | Token signing (`openssl rand -hex 32` in prod) |
| `CFA_SANDBOX_API_KEY` | backend | Primary LLM gateway (optional) |
| `GEMINI_API_KEY` | backend | Backup LLM (optional) |
| `NEXT_PUBLIC_API_BASE_URL` | frontend | Default `http://localhost:8000/api/v1` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | frontend | Optional Google GIS (match backend) |

Production refuses weak JWT / bootstrap passwords and localhost public URLs. See [`SECURITY.md`](./SECURITY.md) and [`OPEN_SOURCE.md`](./OPEN_SOURCE.md#how-ai-provider-keys-work-for-self-hosters).

---

## Docs map

| Doc | Contents |
| --- | --- |
| [`docs/PRODUCT_BRIEF.md`](./docs/PRODUCT_BRIEF.md) | Full product brief (personas, requirements, trust model) |
| [`OPEN_SOURCE.md`](./OPEN_SOURCE.md) | MIT rationale, out-of-scope cut, governance |
| [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) | Kiranism starter + model license notes |
| [`status.md`](./status.md) / [`plan.md`](./plan.md) | Living engineering notes (not required to self-host) |
| [`PRODUCT.md`](./PRODUCT.md) / [`DESIGN.md`](./DESIGN.md) | Short product / design pointers |

---

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). Bug / feature templates live under [`.github/ISSUE_TEMPLATE`](./.github/ISSUE_TEMPLATE).

```bash
# Backend tests
cd backend && .venv/bin/python -m pytest -q

# Frontend checks
cd frontend && bun run typecheck && bun run lint
```

Security issues: **private report only** — [`SECURITY.md`](./SECURITY.md).

---

## License

[MIT](./LICENSE) © Survai contributors. Third-party notices: [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
