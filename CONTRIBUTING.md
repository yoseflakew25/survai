# Contributing to Survai

Thanks for helping improve Survai. This guide covers local setup, how we
structure changes, and what maintainers expect in a pull request.

## Ways to contribute

- Bug reports and reproducible fixes
- Docs / self-hosting clarity
- Tests for uncovered paths
- Small, focused features that fit the Plan → Build → Review → Collect →
  Analyze → Report lifecycle

Large redesigns or new AI providers: open an issue first so we can align on
scope.

## Development setup

Prerequisites: **Node.js 20+** (Bun preferred), **Python 3.12**, **Docker**
(for Postgres).

```bash
# Backend
cd backend
cp .env.example .env
docker compose up -d db
uv python install 3.12
uv venv --python 3.12 .venv && source .venv/bin/activate
uv pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
cp .env.example .env.local
bun install
bun run dev
```

- API: http://localhost:8000/docs  
- App: http://localhost:3000  

AI features need `CFA_SANDBOX_API_KEY` and/or `GEMINI_API_KEY` in `backend/.env`.
The API runs without them; LLM routes will fail until a key is set.

More detail: root [`README.md`](./README.md#quick-start),
[`backend/README.md`](./backend/README.md), [`frontend/README.md`](./frontend/README.md).

## Project layout

| Path | Role |
| --- | --- |
| `backend/app/api` | HTTP routes |
| `backend/app/services` | Business logic |
| `backend/app/ai` | LLM gateway + prompts (no vendor calls from routes) |
| `frontend/src/app` | Next.js App Router |
| `frontend/src/features` | Feature modules |

Prefer extending existing patterns over new frameworks.

## Coding norms

**Backend**

- Keep routes thin; put logic in services / repositories.
- All LLM I/O through `app/ai/client.py`.
- Add or update pytest coverage for behavior changes.
- Format/lint with Ruff as used in CI.

**Frontend**

- Follow existing feature-folder structure and UI primitives.
- Prefer composition over boolean prop sprawl.
- Run `bun run typecheck` and `bun run lint` before pushing.

## Pull requests

1. Branch from the default branch; keep PRs focused (one concern per PR).
2. Describe **why** the change exists; link issues when relevant.
3. Note how you tested (commands or manual steps). See [`docs/TESTING.md`](./docs/TESTING.md) for the full test plan; for integrity/load/AI grounding, also [`docs/QA_AND_SYSTEM_REFINEMENT.md`](./docs/QA_AND_SYSTEM_REFINEMENT.md). Add/adjust pytest when the bug is deterministic.
4. Do not commit `.env`, secrets, partner datasets, or generated build artifacts.
5. Expect CI (backend + frontend workflows) to pass.

### Review / governance

- PRs are reviewed by the repository maintainer (see
  [`OPEN_SOURCE.md`](./OPEN_SOURCE.md#governance)).
- Do not include real pilot/org respondent data or production brand packs.
- AI provider keys are **bring-your-own**; never commit keys or ask reviewers
  to share hosted CfA credentials in issues/PRs.

### Commit messages

Short imperative summary is enough, e.g. `fix assistant step schema coercion`.
Match the existing history style when practical.

## Code of Conduct

Participation is governed by [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).

## Security

Vulnerability reports: see [`SECURITY.md`](./SECURITY.md). Never open a public
issue for exploitable flaws.

## License & scope

By contributing, you agree your contributions are licensed under the same MIT
License as the project ([`LICENSE`](./LICENSE)).

What is intentionally out of the public cut (hosted CfA access, partner data,
etc.): [`OPEN_SOURCE.md`](./OPEN_SOURCE.md).
