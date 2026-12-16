# Survai — Comprehensive Test Documentation

**Version:** 1.0  
**Date:** 16 December 2026  
**Scope:** Full application lifecycle — Plan → Build → Review → Collect → Analyze → Report → Ask  
**Companion docs:** [`QA_AND_SYSTEM_REFINEMENT.md`](./QA_AND_SYSTEM_REFINEMENT.md) · [`SURVEY_WORKFLOW_FRAGILITY_AUDIT.md`](./SURVEY_WORKFLOW_FRAGILITY_AUDIT.md) · [`PRODUCT_BRIEF.md`](./PRODUCT_BRIEF.md)

---

## Table of contents

1. [Purpose and principles](#1-purpose-and-principles)  
2. [Test strategy and pyramid](#2-test-strategy-and-pyramid)  
3. [Environments and prerequisites](#3-environments-and-prerequisites)  
4. [How to run all tests](#4-how-to-run-all-tests)  
5. [CI/CD gates](#5-cicd-gates)  
6. [Backend test inventory (144 tests)](#6-backend-test-inventory-144-tests)  
7. [Frontend and E2E tests](#7-frontend-and-e2e-tests)  
8. [Lifecycle coverage matrix](#8-lifecycle-coverage-matrix)  
9. [Requirements traceability (PRODUCT_BRIEF)](#9-requirements-traceability-product_brief)  
10. [AI prompt boundary test specification](#10-ai-prompt-boundary-test-specification)  
11. [Collection integrity and load checks](#11-collection-integrity-and-load-checks)  
12. [Manual acceptance test scripts](#12-manual-acceptance-test-scripts)  
13. [Security, privacy, and production hardening tests](#13-security-privacy-and-production-hardening-tests)  
14. [Non-functional / stability checks](#14-non-functional--stability-checks)  
15. [Defect classification and severity](#15-defect-classification-and-severity)  
16. [Known gaps and backlog](#16-known-gaps-and-backlog)  
17. [Release / demo sign-off checklist](#17-release--demo-sign-off-checklist)  
18. [Appendix — quick command reference](#18-appendix--quick-command-reference)

---

## 1. Purpose and principles

### 1.1 Why this document exists

This is the **authoritative test plan and inventory** for Survai. It tells contributors and reviewers:

- What is tested automatically today  
- How to run those tests  
- What must still be verified manually  
- How AI trust boundaries are proven  
- How to extend coverage when fixing bugs  

External reporting (grants, Demo Day, partner QA claims) should cite this document plus executable CI evidence — not slides alone.

### 1.2 Product trust principles (testable)

| Principle | How we test it |
| --- | --- |
| **Deterministic analytics** | Pure-engine unit tests; no LLM in counts/%/cross-tabs |
| **Grounded AI prose** | Reconciliation rejects ungrounded digits; chat/report strip invented stats |
| **Publish freeze** | Mutations fail after publish; public form uses frozen snapshot |
| **Identity always required** | First/Last/Email seeded, non-editable, always on public form |
| **Org isolation** | Cross-org access denied; assistant threads scoped |
| **Human control** | Viewers cannot mutate; AI drafts editable before publish |

### 1.3 North-star metric

> **0% statistical numerical hallucinations** in reports and chat — every cited figure must match the analytics metrics snapshot (or the system must refuse / strip).

---

## 2. Test strategy and pyramid

```text
                 ┌─────────────────────┐
                 │  Manual acceptance  │  Demo / pilot / exploratory
                 │  + load probes      │
                 ├─────────────────────┤
                 │  Playwright E2E     │  frontend/e2e/smoke.spec.ts
                 │  (optional env)     │
                 ├─────────────────────┤
                 │  API integration    │  pytest + httpx + real Postgres
                 │  (majority of 144)  │
                 ├─────────────────────┤
                 │  Unit / pure logic  │  analytics engine, reconciliation,
                 │                     │  conditional logic, prompts, security
                 └─────────────────────┘
```

| Level | Tooling | Runs in CI? | Speed |
| --- | --- | --- | --- |
| Unit | pytest (no DB or mocked LLM) | Yes | Fast |
| Integration | pytest + Postgres service + httpx | Yes | Medium |
| E2E | Playwright | Optional (env-gated) | Slow |
| Load probe | curl / parallel submits | Manual / staging | Variable |
| Manual acceptance | Checklist §12 | Pre-demo | Human |

**Policy:** Prefer a failing automated test before fixing integrity bugs. UI-only “fixes” for data correctness are rejected in review.

---

## 3. Environments and prerequisites

| Env | Use | Notes |
| --- | --- | --- |
| **Local** | Day-to-day pytest + `bun run dev` | `backend/.env` from `.env.example` |
| **CI** | PR gate | Ephemeral Postgres 16; no real LLM keys required for mocked tests |
| **Staging / Render** | Smoke + load probe | Real LLM keys; never use production respondent data in fixtures |
| **Production** | Health + warm only | No destructive tests |

### Prerequisites

- **Python 3.12** + [uv](https://docs.astral.sh/uv/) (or venv + pip)  
- **PostgreSQL 16** (Docker Compose in `backend/`)  
- **Bun** or Node 20+ for frontend  
- Optional: Playwright browsers for E2E  
- Optional: `CFA_SANDBOX_API_KEY` / `GEMINI_API_KEY` for live AI smoke (not required for pytest)

---

## 4. How to run all tests

### 4.1 Backend — full suite

```bash
cd backend
cp .env.example .env          # if needed
docker compose up -d db
uv python install 3.12
uv venv --python 3.12 .venv && source .venv/bin/activate
uv pip install -r requirements.txt
alembic upgrade head
uv run pytest -q
# With coverage (matches CI):
uv run pytest -q --cov=app --cov-report=term-missing
```

**Current size:** **144** collected tests (as of 16 Dec 2026).

### 4.2 Backend — by pillar

```bash
# Collection / integrity / quota / reopen
uv run pytest tests/test_collection.py tests/test_integrity_chain.py \
  tests/test_dicdo_features.py tests/test_branching_and_reports.py -q

# Analytics math (deterministic)
uv run pytest tests/test_analytics_engine.py -q

# AI grounding + prompts + agents
uv run pytest tests/test_report_reconciliation.py tests/test_report_chat_prompt.py \
  tests/test_agent_step_evals.py tests/test_agent_harness.py tests/test_assistant.py -q

# Identity + conditional logic
uv run pytest tests/test_survey_identity.py tests/test_conditional_logic.py \
  tests/test_conditional_logic_active.py -q

# Auth / security / production guards
uv run pytest tests/test_auth.py tests/test_security.py tests/test_production_secrets.py \
  tests/test_viewer_rbac.py tests/test_google_auth.py -q
```

### 4.3 Frontend static checks

```bash
cd frontend
bun install
bun run typecheck
bun run lint
```

### 4.4 Playwright E2E (optional)

```bash
cd frontend
export PLAYWRIGHT_BASE_URL=http://localhost:3000   # or staging URL
export E2E_EMAIL='you@example.com'
export E2E_PASSWORD='...'
export E2E_SURVEY_ID='<optional-published-survey-uuid>'
bunx playwright test e2e/smoke.spec.ts
```

Tests **skip** when `PLAYWRIGHT_BASE_URL` / `E2E_EMAIL` / `E2E_PASSWORD` are unset (safe for default CI).

---

## 5. CI/CD gates

| Workflow | Path | What it enforces |
| --- | --- | --- |
| [`backend-ci.yml`](../.github/workflows/backend-ci.yml) | `backend/**` | Ruff lint + pytest + coverage + Docker build |
| [`frontend-ci.yml`](../.github/workflows/frontend-ci.yml) | `frontend/**` | Install, typecheck, lint (as configured) |
| [`keep-render-warm.yml`](../.github/workflows/keep-render-warm.yml) | schedule | Pings hosted API to reduce cold-start flakiness |
| [`backend-cd.yml`](../.github/workflows/backend-cd.yml) | deploy | Production/staging deploy path |

**Merge rule:** Backend CI must be green for API changes. Do not merge integrity fixes without a new or updated pytest.

---

## 6. Backend test inventory (144 tests)

Counts from `pytest --collect-only` (16 Dec 2026).

### 6.1 Summary by file

| File | # | Focus |
| --- | ---: | --- |
| `test_agent_step_evals.py` | 15 | Golden agent step schemas (assistant/builder/report) |
| `test_report_reconciliation.py` | 11 | Grounding: digits, metric refs, 1≠100%, strip |
| `test_production_secrets.py` | 11 | Prod refuses weak JWT/passwords/localhost URLs; bootstrap |
| `test_assistant.py` | 10 | RAG ranking, threads, tool loop, SSE, reindex |
| `test_auth.py` | 9 | Register → verify → login → refresh → logout; password reset |
| `test_agent_harness.py` | 8 | Tool-loop finish/max-steps; builder/report agent paths |
| `test_plans.py` | 5 | Plan CRUD, generate, lock after survey, interview stream |
| `test_jobs.py` | 5 | Inline jobs, ownership, auth on poll |
| `test_dicdo_features.py` | 5 | Invites, quota, endline compare, export pack |
| `test_collection.py` | 5 | Publish, submit, freeze, reopen, quota, choice options |
| `test_surveys.py` | 4 | From-plan generate, reuse id, hard replace, SSE |
| `test_report_chat_prompt.py` | 4 | History, truncation, priority sections |
| `test_notifications.py` | 4 | List/read, email attempt, response milestones |
| `test_google_auth.py` | 4 | GIS create/link; password blocked for Google-only |
| `test_cso_document.py` | 4 | DOCX extract; owner-only; viewer forbidden |
| `test_conditional_logic.py` | 4 | eq/between/OR; snake + camel keys |
| `test_analytics_engine.py` | 4 | Counts, %, rating buckets, cross-tab, `filter_key` |
| `test_text_cleanup.py` | 3 | Amharic collapse / length caps |
| `test_security.py` | 3 | Password hash, JWT, token hash |
| `test_profile.py` | 3 | Update me, delete me / org retention |
| `test_health.py` | 3 | Health GET/HEAD, root |
| `test_branching_and_reports.py` | 3 | Inactive branch skip, filtered report, dogfood path |
| `test_survey_identity.py` | 2 | Seed identity; cannot delete/edit; reject anonymous |
| `test_report_pdf.py` | 2 | PDF bytes / empty section |
| `test_report_docx.py` | 2 | DOCX zip structure / empty section |
| `test_overview.py` | 2 | Empty workspace; auth required |
| `test_cso_profile_knowledge.py` | 2 | Profile chunks / prune empty |
| `test_conditional_logic_active.py` | 2 | `filter_active_answers` drops hidden chains |
| `test_admin.py` | 2 | Platform admin vs org owner |
| `test_viewer_rbac.py` | 1 | Viewer cannot mutate |
| `test_reviewer.py` | 1 | Review run + finding status |
| `test_integrity_chain.py` | 1 | Plan → publish → submit → analytics chain |

### 6.2 Critical scenarios (must stay green)

| Scenario | Test(s) | Failure impact |
| --- | --- | --- |
| Publish → public GET → submit → count++ | `test_publish_public_respond_and_complete` | Collection broken |
| Published questions immutable | `test_published_survey_blocks_question_mutations` | Live form drift |
| Reopen + `accepting_responses` | `test_reopen_after_close_and_accepting_flag` | Closed form / stuck closed |
| Quota without status flip | `test_quota_blocks_without_flipping_status` | Permanent accidental close |
| Choice needs ≥2 options | `test_publish_rejects_choice_without_options` | Empty choice questions live |
| Identity always on / immutable | `test_create_survey_seeds_identity_fields` | Anonymous / editable PII fields |
| Hidden branch answers scrubbed | `test_filter_active_answers_*`, branching submit | Ghost answers / wrong skip logic |
| Ungrounded “100%” from n=1 | `test_count_one_does_not_ground_one_hundred_percent` | Fake completion claims |
| Cross-org isolation | invites / assistant thread tests | Data leak |
| Production weak secrets rejected | `test_production_secrets.py` | Unsafe deploy |

### 6.3 Fixtures

| Path | Role |
| --- | --- |
| `backend/tests/fixtures/agent_step_golden.json` | Golden cases for agent step coercion (Nova-class tool naming) |

LLM-heavy flows use **monkeypatched** structured outputs so CI does not need live provider keys.

---

## 7. Frontend and E2E tests

### 7.1 Static quality

| Check | Command | Catches |
| --- | --- | --- |
| TypeScript | `bun run typecheck` | Contract drift FE↔API types |
| Lint | `bun run lint` | Style / unsafe patterns |

There is **no large Jest/Vitest unit suite** for UI today; correctness for lifecycle data is primarily backend-tested. UI regressions are caught via typecheck, lint, Playwright smoke, and manual §12 scripts.

### 7.2 Playwright smoke (`frontend/e2e/smoke.spec.ts`)

| Test | Requires | Asserts |
| --- | --- | --- |
| Login lands on dashboard | `E2E_*` | Auth redirect |
| Survey workflow tabs Plan→Report | `E2E_*` (+ optional survey) | Nav integrity |
| Collect → Analytics → Report load | `E2E_SURVEY_ID` | Published survey surfaces |
| Assistant workspace + starter | `E2E_*` + live AI | Thread UI + answer eventually |

**Pass criteria for demo:** login + workflow tabs + collect/analytics/report for a seeded survey; assistant optional if keys cold.

---

## 8. Lifecycle coverage matrix

| Stage | Automated | Manual / E2E | Priority gaps |
| --- | --- | --- | --- |
| **Auth / org** | auth, google, profile, invites, viewer RBAC, admin | Sign-in UI | MFA not in scope |
| **Plan** | CRUD, generate mock, lock after survey, interview stream | Plan editor UX | Live LLM quality subjective |
| **Build** | from-plan generate, hard replace, SSE, section regen, identity lock | Builder lock badges | Drag-reorder UX |
| **Review** | review run + finding status | Finding reopen UX | Precision/recall of flags |
| **Publish / Collect** | publish, submit, freeze, quota, reopen, options validation, branching | Public form mobile | Formal k6 suite |
| **Respondents** | detail paths in branching/dicdo | Redaction UI | Export of raw PII policy |
| **Analyze** | engine unit + filter_key; filtered report | Chart click filters | Visual chart pixel tests |
| **Report** | reconciliation, prompts, PDF/DOCX, filtered snapshot | Generate with live LLM | Tone variants |
| **Ask (Assistant)** | RAG, tools, SSE, golden steps | Playwright starter | Eval set expansion |
| **Jobs / notifs** | inline jobs, milestones | Email delivery in prod | Redis ARQ soak |

---

## 9. Requirements traceability (PRODUCT_BRIEF)

| Req ID | Requirement (short) | Primary automated evidence | Manual |
| --- | --- | --- | --- |
| COL-01 | Shareable publish link | `test_collection` publish path | Open `/s/{id}` on phone |
| COL-02 | Reliable capture + version IDs | collection + integrity chain | Repeat submit |
| COL-03 | Required First/Last/Email | `test_survey_identity` | Builder locked section |
| COL-04 | Progress UI | — | Visual on multi-section form |
| COL-05 | Validate inputs | required missing → 400 | Invalid email client-side |
| ANL-01–04 | Counts, %, filters, cross-tabs | `test_analytics_engine` | Dashboard charts |
| ANL-05 | Charts match tables | filter_key FE wiring | Click bar → filter |
| ANL-06 | Export analysis | export pack zip (dicdo) | Download zip |
| RPT-01 | No invented values | `test_report_reconciliation` | Ask invented % |
| RPT-02 | Standard sections | report generate paths | Open report |
| RPT-04 | Grounded chat | chat reconcile + prompts | Report chat |
| RPT-05–06 | Edit + PDF/DOCX | edit digit reject; pdf/docx tests | Download |
| AST-01–04 | Assistant + grounding | `test_assistant`, agent evals | Assistant smoke |
| BLD-* | Builder / regenerate | `test_surveys`, identity | Edit question |
| REV-* | Reviewer | `test_reviewer` | Run review |
| Auth / RBAC | Org seats | auth, viewer, invites | Viewer login |

---

## 10. AI prompt boundary test specification

### 10.1 Boundaries under test

| ID | Boundary | Pass | Fail example |
| --- | --- | --- | --- |
| AI-B1 | Numbers in report statements must match snapshot metrics | `reconcile_report` empty violations | “99% satisfaction” with no such metric |
| AI-B2 | `metric_ref` must exist in snapshot | Unknown key → violation | `metric_ref="missing_key"` |
| AI-B3 | Count metrics must not scale as percent | n=1 does **not** ground “100%” | Claiming completion 100% from count alone |
| AI-B4 | Percent unit may scale 0–1 → ×100 | 0.8 percent → “80%” OK | — |
| AI-B5 | Extra digits in a sentence must also appear in snapshot | Extra ungrounded token flagged | “42 responses at 12%” if 12 absent |
| AI-B6 | Chat without refs + digits → violation (unless insufficient) | `reconcile_chat` | Invented count in chat |
| AI-B7 | Strip fallback omits invented stats | `strip_ungrounded_statements` | Placeholder spam |
| AI-B8 | Chat prompts stay compact | Drop distributions; truncate | Huge prompt with raw buckets |
| AI-B9 | Agent steps coerce tool naming | Golden fixtures | `action: "search"` instead of `call_tool` |
| AI-B10 | Max tool steps then forced answer | assistant max-steps test | Infinite tool loop |

### 10.2 Manual AI probes (staging)

1. Generate a report on a survey with ≥5 responses; verify every percentage in executive summary appears in analytics.  
2. In report chat, ask: “What is the 97% finding?” when no 97% metric exists → expect refusal / insufficient.  
3. Org Assistant: ask for a response count; confirm it matches Collect stats (tool path).  
4. Regenerate one report section; re-check grounding.

**Do not** commit API keys or paste real respondent PII into issues.

---

## 11. Collection integrity and load checks

### 11.1 Correctness properties (automated)

| Property | Mechanism | Test coverage |
| --- | --- | --- |
| Idempotent submit | Unique `(version, idempotency_key)` | Collection / integrity |
| No quota overrun | Lock + count check before insert | quota tests |
| Quota ≠ permanent close | Status stays `published`; `accepting_responses=false` | `test_quota_blocks_without_flipping_status` |
| Explicit close + reopen | `POST /close`, `POST /reopen` | reopen test |
| Snapshot freeze | Mutations 400 after publish | freeze tests |
| Branch scrub | `filter_active_answers` | conditional active + branching submit |
| Choice options | ≥2 options to publish | publish rejects empty options |

### 11.2 Load probe procedure (staging)

**Goal:** Concurrent public submits remain correct.

1. Publish survey; set `response_quota` to a known N (e.g. 10).  
2. Capture public question IDs via `GET /api/v1/public/surveys/{id}`.  
3. Launch **2N** parallel submits with unique `idempotency_key`s.  
4. Launch **5** submits sharing one key.  
5. **Expect:**  
   - completed count ≤ N  
   - shared key → single respondent  
   - subsequent submits → 400 with quota/closed reason  
   - public GET → `accepting_responses: false` when full  
   - `collect-stats.status` still `published` until explicit close  

6. Record: concurrency level, latency p50/p95 (optional), status code histogram, final counts.

Optional script pattern: see [`QA_AND_SYSTEM_REFINEMENT.md`](./QA_AND_SYSTEM_REFINEMENT.md) §2.2.

### 11.3 Public UX gate

| Condition | Expected UI |
| --- | --- |
| `accepting_responses: false` | Closed screen — **not** a fillable form |
| Submit while closed | Error; no new row |

---

## 12. Manual acceptance test scripts

Use before Demo Day or partner handoff. Mark Pass/Fail.

### 12.1 Happy path (owner)

| # | Steps | Expected |
| --- | --- | --- |
| M1 | Register / sign in | Dashboard |
| M2 | Create plan → generate → edit | Plan fields editable until survey locked |
| M3 | Create survey from plan → generate questions | Sections + locked Respondent details |
| M4 | Try edit First Name prompt | Blocked / no edit controls |
| M5 | Run reviewer | Findings list |
| M6 | Publish | Collection link `/s/{id}` |
| M7 | Open link (incognito) | Form shows identity + content |
| M8 | Submit incomplete | Validation / blocked |
| M9 | Submit complete | Thank-you |
| M10 | Collect stats | Count = 1 |
| M11 | Analytics | Distributions; filter by bar uses stored value |
| M12 | Generate report | Sections; numbers match analytics |
| M13 | Report chat invented % | Refuse / strip |
| M14 | Close survey | Public shows closed gate |
| M15 | Reopen (after clearing blockers) | Accepting again |

### 12.2 Negative / abuse

| # | Steps | Expected |
| --- | --- | --- |
| N1 | Viewer tries publish | Forbidden / UI disabled |
| N2 | PATCH status to published | 400 |
| N3 | Edit question while published | 400 |
| N4 | Publish choice with 0–1 options | 400 |
| N5 | Create survey `anonymous_collection: true` | 400 |
| N6 | Double-click submit (same idempotency key) | One respondent |

### 12.3 Mobile collect

| # | Device | Expected |
| --- | --- | --- |
| P1 | Phone browser | Readable form; submit works |
| P2 | Slow network | Timeout message; retry with same key safe |

---

## 13. Security, privacy, and production hardening tests

| Area | Automated | Notes |
| --- | --- | --- |
| Password hashing / JWT | `test_security.py` | Round-trip |
| Auth lifecycle | `test_auth.py` | No enumeration on forgot |
| Google-only users | `test_google_auth.py` | Password login blocked |
| Production secrets | `test_production_secrets.py` | Weak JWT/password/localhost rejected |
| Viewer RBAC | `test_viewer_rbac.py` | No mutate |
| Admin vs org | `test_admin.py` | Org owner ≠ platform admin |
| Org isolation | invites + assistant | Cross-org denied |
| Identity data | always collected | Access via org roles; no anonymous mode |

**Manual:** Confirm production env has strong `JWT_SECRET_KEY`, non-localhost `FRONTEND_URL`, and HTTPS cookies as per `SECURITY.md`.

---

## 14. Non-functional / stability checks

| Check | Method | Pass criteria |
| --- | --- | --- |
| API health | `GET /api/v1/health` | 200 |
| Cold start | keep-render-warm + manual | First request &lt; acceptable demo timeout |
| Migrations | `alembic upgrade head` on clean DB | No error |
| i18n | Manual EN/AM switch | Collect + builder strings present |
| SSE streams | generate / assistant stream tests | Event sequence completes |
| Jobs inline | `test_jobs.py` | Works without Redis |

---

## 15. Defect classification and severity

| Severity | Definition | Example | Gate |
| --- | --- | --- | --- |
| **S0 Critical** | Wrong data stored or trust broken | Duplicate respondents; invented report % accepted | Block release |
| **S1 High** | Feature unusable / major path broken | Cannot publish; closed form still editable | Block demo |
| **S2 Medium** | Workaround exists | Chart filter wrong label display | Fix in next iteration |
| **S3 Low** | Cosmetic / copy | Badge spacing | Backlog |

Log integrity findings in [`SURVEY_WORKFLOW_FRAGILITY_AUDIT.md`](./SURVEY_WORKFLOW_FRAGILITY_AUDIT.md) or [`QA_AND_SYSTEM_REFINEMENT.md`](./QA_AND_SYSTEM_REFINEMENT.md) §6 when fixed.

---

## 16. Known gaps and backlog

| Gap | Risk | Suggested follow-up |
| --- | --- | --- |
| No formal k6/Locust suite | Load evidence is probe-based | `backend/scripts/load/` |
| Limited FE component unit tests | UI regressions | Vitest for critical hooks |
| Playwright not default CI | E2E drift | Nightly job with secrets |
| Live LLM quality subjective | Wording / bias | Human review rubric |
| Visual regression | Chart/layout | Playwright screenshots |
| Medium fragility items | See audit | plan PATCH approved bypass, rate-limit key, etc. |

---

## 17. Release / demo sign-off checklist

**Automated**

- [ ] `cd backend && uv run pytest -q` — all green (144+)  
- [ ] `cd frontend && bun run typecheck && bun run lint` — green  
- [ ] Backend CI green on release branch  

**Manual / E2E**

- [ ] §12.1 happy path M1–M15  
- [ ] §12.2 negatives N1–N6 sample  
- [ ] Public closed gate verified  
- [ ] Report chat refuses invented percentage  
- [ ] Identity fields locked in builder  

**Docs**

- [ ] This document still matches test counts (`pytest --collect-only`)  
- [ ] QA refinement log updated if major fixes landed  

**Sign-off**

| Role | Name | Date | Result |
| --- | --- | --- | --- |
| Engineering | | | Pass / Fail |
| Product / Demo lead | | | Pass / Fail |

---

## 18. Appendix — quick command reference

```bash
# Full backend
cd backend && uv run pytest -q

# Collect-only inventory
cd backend && uv run pytest --collect-only -q

# Integrity + collection pillar
cd backend && uv run pytest tests/test_collection.py tests/test_integrity_chain.py \
  tests/test_survey_identity.py tests/test_report_reconciliation.py -q

# Frontend
cd frontend && bun run typecheck && bun run lint

# E2E
cd frontend && PLAYWRIGHT_BASE_URL=http://localhost:3000 \
  E2E_EMAIL=... E2E_PASSWORD=... bunx playwright test e2e/smoke.spec.ts
```

### Document maintenance

When adding tests: update §6 counts (or regenerate via `pytest --collect-only`), and add a row to §9 if a PRODUCT_BRIEF requirement newly gains coverage.

---

*End of Survai Comprehensive Test Documentation.*
