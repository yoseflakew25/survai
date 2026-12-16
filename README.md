<h1 align="center">Survai</h1>

<p align="center">
  <strong>Design smarter surveys. Generate better insights. Make better decisions.</strong>
</p>

<p align="center">
  An open-source, AI-assisted platform that takes an organization from<br />
  <em>“We need to learn something”</em> to <em>“Here are reliable findings we can act on.”</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js" />
  <img src="https://img.shields.io/badge/FastAPI-0.115-009688" alt="FastAPI" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT" />
</p>

<p align="center">
  <a href="#what-is-survai">What is Survai</a> ·
  <a href="#the-lifecycle">Lifecycle</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="OPEN_SOURCE.md">OSS scope</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="CODE_OF_CONDUCT.md">Code of Conduct</a>
</p>

<img width="1915" height="905" alt="image" src="https://github.com/user-attachments/assets/f716e94d-993d-483c-b5bb-c2a4dac9a7ac" />


---

## What is Survai

Survai is an **end-to-end survey lifecycle workspace** for monitoring & evaluation (M&E) teams, civil society organizations (CSOs), researchers, and program staff.

Most teams still split the work across Word docs (planning), a form tool (collection), spreadsheets (analysis), and another document (donor report). That handoff is slow, error-prone, and hard to trust when leadership asks “what should we do next?”

Survai keeps that path in **one product**:

1. Turn a research goal into a structured plan  
2. Build and review a questionnaire with human control  
3. Collect responses on the web  
4. Compute statistics deterministically  
5. Generate grounded narrative reports — and ask follow-up questions  

It was shaped with Ethiopian civil society partners (including DICDO via Code for Africa) and is designed to scale beyond a single organization. The public repo ships the **application**; it does not ship partner respondent data or hosted AI credentials ([`OPEN_SOURCE.md`](./OPEN_SOURCE.md)).

### The problem it solves

| Friction | What happens today |
| --- | --- |
| **Planning** | Questions get written before objective, audience, and decisions are clear |
| **Question quality** | Leading, ambiguous, or double-barreled items hurt data quality |
| **Fragmentation** | Create → collect → analyze → report live in separate tools |
| **Analysis effort** | Cleaning, filtering, and cross-tabs eat hours in spreadsheets |
| **Reporting effort** | Turning numbers into a clear report is manual and repetitive |
| **Trust gap** | Generative AI that invents percentages makes M&E outputs unsafe |

### How Survai is different

> **Use AI where judgment, language, synthesis, and drafting help.  
> Use deterministic software where exact calculations, integrity, filtering, and reproducibility matter.**

| Survai does | Survai does not |
| --- | --- |
| Draft plans, questions, reviews, and report prose with an LLM | Invent counts, rates, means, or cross-tabs inside the model |
| Let humans edit, reject, or accept every AI draft before publish/report | Autonomously publish surveys or ship donor reports without review |
| Ground report/assistant answers in computed metrics + retrieved org knowledge | Treat the LLM as the analytics engine |
| Run fully self-hosted (Next.js + FastAPI + Postgres) | Require a proprietary SaaS lock-in to use the codebase |

**Numerical integrity is the north star:** 0% statistical numerical hallucinations — every figure in a report or chat must come from the analytics engine (or an explicit “insufficient data” answer).

### Who it’s for

| Persona | They care about | Survai helps with |
| --- | --- | --- |
| **Program / M&E officer** | Reliable data, fast analysis, donor-ready outputs | Planner → builder → analytics → reports |
| **Field / enumerator** | Clear, fast collection on phone or laptop | Public collection links (`/s/...`) |
| **Research / policy user** | Method quality and useful comparisons | Planner, reviewer, analytics |
| **Program manager / executive** | Quick understanding and decisions | Report generator + report chat |

Broader audience: CSOs, NGOs, research groups, and policy teams that need trustworthy survey workflows — not a chatbot that “guesses” statistics.

---

## The lifecycle

```text
Define goal → Plan → Build → Review → Publish → Collect → Analyze → Report → Ask
```

| Stage | Module | What you get | AI role |
| --- | --- | --- | --- |
| **Plan** | Survey Planner | Objectives, research questions, audience, proposed sections | Draft / refine the plan from natural language |
| **Build** | Survey Builder | Sections, question types, branching, versions | First draft from the plan; full manual edit always available |
| **Review** | Survey Reviewer | Flags for wording, bias risk, structure, burden | Suggests rewrites with explanations — humans decide |
| **Collect** | Collection | Responsive web survey for respondents | Not required for core collection |
| **Analyze** | Statistics & analysis | Counts, rates, distributions, filters, saved views | **None for core math** — Python/SQL only |
| **Report** | Report generator + chat | Structured narrative + follow-up Q&A | Prose grounded in injected metrics + selected evidence |
| **Assist** | Org Assistant | Cross-survey workspace chat | RAG over indexed knowledge + tools for live metrics / reports |

### A typical journey

1. **Define** — Staff describe what they want to learn and which decision the survey should support.  
2. **Plan** — Planner proposes objectives, research questions, respondents, and sections; humans edit.  
3. **Build** — Builder generates a draft questionnaire (or start blank); staff edit structure and logic.  
4. **Review** — Reviewer flags quality issues before anything goes live.  
5. **Publish** — Freeze the questionnaire and share a collection link (`/s/{surveyId}`). Optional quota and close date gate new responses; closed surveys can be reopened.  
6. **Collect** — Respondents submit through a simple web flow. **First Name, Last Name, and Email are always required** (fixed system fields — not editable in the builder).  
7. **Analyze** — The platform computes reproducible stats, charts, filters, and saved views.  
8. **Report** — Generator writes a structured report from validated metrics (not invented numbers).  
9. **Ask** — Chat with a report, or open **Org Assistant** to ask across surveys, reviews, and reports with retrieval + allowlisted tools.

### Org Assistant (knowledge-base chat)

Beyond a single survey, Survai indexes organization knowledge (surveys, reports, reviews, org profile) and lets staff ask questions in natural language. The assistant:

- Retrieves relevant chunks (local embeddings via FastEmbed)  
- May call structured tools for live analytics, saved views, or report payloads  
- Answers with citations / metric refs when data exists — or says data is insufficient  

This is a **light tool-loop agent** on top of a shared harness — not an unconstrained “agent that can do anything.”

### What Survai is not (by design)

- Not a full offline mobile ODK/Kobo replacement  
- Not a panel recruiter or complex sampling/weighting suite  
- Not autonomous decision-making without human review  
- Not a replacement for specialist statisticians on advanced causal studies  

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

Bootstrap admin credentials come from `FIRST_SUPERUSER_*` in `backend/.env` (local placeholders only).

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

## Platform capabilities

- **Org workspaces** — seats, invites, feature flags; JWT + httpOnly cookies; email OTP + optional Google sign-in  
- **Survey builder** — sections, question types, conditional branching, versioning; locked **Respondent details** (First Name / Last Name / Email)  
- **Collection** — public respondent flow with required identity; publish freeze; quota / close window; reopen  
- **Analytics** — deterministic counts/rates/distributions/comparisons; saved analysis views; chart filters by stored values  
- **Reports** — streaming generation; chat grounded in metrics snapshots (no fake completion/duration claims)  
- **Org assistant** — RAG + light tools across the org knowledge index  
- **i18n** — UI locale support (English + Amharic) for org users  
- **Jobs** — optional Redis/ARQ for long report work; inline fallback when Redis is unset  

**AI is optional.** Without `CFA_SANDBOX_API_KEY` / `GEMINI_API_KEY`, CRUD and analytics still run; LLM routes fail clearly until you add a key.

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
| Embeddings | FastEmbed · `BAAI/bge-small-en-v1.5` (runtime download) |

```
survai/
├── frontend/          # App Router UI (lifecycle + landing + assistant)
├── backend/           # FastAPI (auth → reports, assistant, RAG)
├── docs/              # Product brief, tech notes, demo materials
│   └── demo/          # Demo Day run sheet (PDF + HTML)
├── OPEN_SOURCE.md     # Scope, governance, AI keys
├── CONTRIBUTING.md
└── SECURITY.md
```

**Invariant:** responses → analytics metrics → optional LLM narrative — never the reverse for numbers.

---

## Configuration

Templates (copy; never commit secrets):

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
| [`docs/PRODUCT_BRIEF.md`](./docs/PRODUCT_BRIEF.md) | Full product brief (requirements, personas, trust model) |
| [`docs/Survai_Technical_Specification.md`](./docs/Survai_Technical_Specification.md) | Technical specification |
| [`docs/demo/2026-12-demo-run-sheet.pdf`](./docs/demo/2026-12-demo-run-sheet.pdf) | Demo Day run sheet (PDF; [HTML twin](./docs/demo/2026-12-demo-run-sheet.html)) |
| [`docs/SURVEY_WORKFLOW_FRAGILITY_AUDIT.md`](./docs/SURVEY_WORKFLOW_FRAGILITY_AUDIT.md) | Survey workflow integrity audit (critical/high fixes) |
| [`docs/TESTING.md`](./docs/TESTING.md) | **Comprehensive test plan** — inventory (144 pytest), lifecycle matrix, AI boundaries, load, manual scripts, sign-off |
| [`docs/EMAIL_RESEND.md`](./docs/EMAIL_RESEND.md) | Resend setup for `survai.site` (DNS, env, smoke test) |
| [`docs/QA_AND_SYSTEM_REFINEMENT.md`](./docs/QA_AND_SYSTEM_REFINEMENT.md) | QA program summary: load checks, AI prompt boundaries, stability, refinement log |
| [`OPEN_SOURCE.md`](./OPEN_SOURCE.md) | MIT rationale, out-of-scope cut, governance |
| [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) | Community standards (Contributor Covenant) |
| [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) | Dashboard starter + model license notes |
| [`status.md`](./status.md) / [`plan.md`](./plan.md) | Public engineering notes (kept on purpose; not required to self-host) |
| [`PRODUCT.md`](./PRODUCT.md) / [`DESIGN.md`](./DESIGN.md) | Short product / design pointers |

### Collection identity (product rule)

There is **no anonymous survey mode**. Every published instrument includes a fixed **Respondent details** section with required **First Name**, **Last Name**, and **Email**. Those fields cannot be deleted, renamed, or edited in the builder; they always appear on the public form.

---

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). Issue templates: [`.github/ISSUE_TEMPLATE`](./.github/ISSUE_TEMPLATE).

```bash
cd backend && .venv/bin/python -m pytest -q
cd frontend && bun run typecheck && bun run lint
```

Security reports: **private only** — [`SECURITY.md`](./SECURITY.md).

---

## License

[MIT](./LICENSE) © Survai contributors. Third-party notices: [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
