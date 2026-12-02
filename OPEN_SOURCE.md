# Open-source decisions

This document records product decisions for the public Survai repository.
Implementation and self-host steps live in [`README.md`](./README.md);
contributor workflow in [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## License

**Choice: MIT** ([`LICENSE`](./LICENSE)).

| Option | Why we did / did not pick it |
| --- | --- |
| **MIT** (chosen) | Maximum adoption for CSOs, fellows, and forks; matches the dashboard starter notice |
| Apache-2.0 | Strong patent grant; we may revisit if a corporate contributor requires it |
| AGPL-3.0 | Network copyleft would deter many self-hosters and partner deployments |

Third-party and model notices: [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

## Engineering notes (`plan.md` / `status.md`)

**Decision: keep them public.**

They are living engineering / delivery notes, not product secrets and not
required to self-host. They stay in the repo root so contributors can see
what’s shipped vs soft. Treat them as historical context; prefer
[`README.md`](./README.md) and [`docs/PRODUCT_BRIEF.md`](./docs/PRODUCT_BRIEF.md)
for product truth.

## What the OSS cut includes

- Full application source: `frontend/` (Next.js) + `backend/` (FastAPI)
- Local Docker Compose Postgres + documented env templates
- Org assistant, planner/builder/reviewer/report AI **orchestration code**
- Deterministic analytics (metrics are computed in Python/SQL, not by the LLM)
- MIT-licensed UI adaptations and local embedding **integration** (weights downloaded at runtime)
- Public engineering notes: `plan.md`, `status.md`

## Out of scope (not shipped in this repo)

| Item | Why |
| --- | --- |
| **Hosted CfA AI sandbox access** | Keys and quotas are organization-specific. Self-hosters must use their own `CFA_SANDBOX_API_KEY` and/or `GEMINI_API_KEY` (or disable AI features). |
| **Production brand / partner assets** | Operate/partner marketing materials beyond what is already in `frontend/public` are not a guarantee; replace logos/copy for your deployment. |
| **Real DICDO (or any pilot) survey data** | No production respondent data, exports, or partner knowledge dumps belong in git. Use synthetic fixtures / your own org. |
| **Managed hosting accounts** | Vercel, Aiven, Railway, Resend, Google OAuth clients — bring your own. |
| **Guaranteed model availability** | Bedrock aliases and Gemini model IDs change; configure fallbacks in `.env`. |

Pilot context in the product README explains *why* Survai exists; it is not a data dump or SLA.

## Governance

### Who reviews PRs

- **Maintainer:** repository owner ([@yoseflakew25](https://github.com/yoseflakew25)) reviews and merges by default.
- **CI required:** backend and frontend GitHub Actions should be green before merge.
- **Scope gate:** large features, new AI vendors, or schema changes should have an issue first (`[feature]` template).
- **Security:** follow [`SECURITY.md`](./SECURITY.md); do not discuss exploitable issues in public PR threads until fixed.

As the community grows, additional maintainers can be listed here.

### How AI provider keys work for self-hosters

```
Self-hoster .env
    ├── CFA_SANDBOX_API_KEY     (optional primary — CfA LiteLLM / Bedrock gateway)
    ├── GEMINI_API_KEY          (optional backup — Google Gemini)
    ├── AI_PROVIDER=cfa|gemini
    └── AI_FALLBACK_TO_GEMINI=true|false
```

- **No keys:** API and UI boot; lifecycle CRUD works; LLM routes return clear errors.
- **Gemini only:** set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`.
- **CfA primary:** set `CFA_SANDBOX_API_KEY`; keep Gemini as backup if you have both.
- **Embeddings:** local Hugging Face via FastEmbed (`BAAI/bge-small-en-v1.5`) — no Gemini embedding quota.
- All vendor calls go through `backend/app/ai/client.py`. Do not call providers from routes.

See `backend/.env.example` for full variable names and model overrides.

## Architecture (pointer)

High-level flow: [README § Architecture](./README.md#architecture).
Full product/requirements context: [`docs/PRODUCT_BRIEF.md`](./docs/PRODUCT_BRIEF.md).

```mermaid
flowchart LR
  User[Next.js app] -->|HTTPS + cookies| API[FastAPI /api/v1]
  API --> DB[(PostgreSQL)]
  API --> Analytics[Deterministic analytics]
  API --> AI[AI gateway CFA / Gemini]
  API --> Embed[Local HF embeddings]
  Analytics --> DB
  AI -->|narrative only| API
```

**Invariant:** responses → analytics metrics → optional LLM narrative. Never invent numbers in the model.
