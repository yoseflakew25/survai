# Quality Assurance and System Refinement

**Purpose:** Document how Survai proves reliability through automated checks, targeted load probes, AI prompt boundary tests, and iterative fixes — and how to extend that practice.

**Audience:** Contributors, pilot partners, Demo Day / grant reporting.

**Related:** **[`TESTING.md`](./TESTING.md)** (full test plan & inventory), [`SURVEY_WORKFLOW_FRAGILITY_AUDIT.md`](./SURVEY_WORKFLOW_FRAGILITY_AUDIT.md) (integrity findings), root [`README.md`](../README.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md).

---

## 1. What we mean by QA here

Survai’s prototype QA covers three pillars:

| Pillar | Goal | Primary evidence in-repo |
| --- | --- | --- |
| **Survey submission load checks** | Public submit stays correct under concurrency (no duplicate respondents, no quota overrun) | `backend/tests/test_collection.py`, `test_integrity_chain.py`, `test_dicdo_features.py` |
| **AI prompt boundary testing** | Models only narrate; numbers come from analytics; malformed / ungrounded claims are rejected or stripped | `test_report_reconciliation.py`, `test_report_chat_prompt.py`, `test_agent_step_evals.py`, `test_agent_harness.py` |
| **System stability checks** | Auth, publish freeze, identity rules, branching, health, and end-to-end smoke stay green | Backend CI pytest, frontend typecheck/lint, `frontend/e2e/smoke.spec.ts` |

Issues found in these loops are fixed in code (not “noted in a slide”), then locked with a regression test when feasible. The Dec 2026 Critical/High integrity pass is the largest recent example — see the fragility audit.

---

## 2. How to implement QA *in* the codebase

Prefer **executable evidence** over prose-only claims.

```text
Find issue (manual / load / prompt probe)
  → Reproduce with a failing test or script when possible
  → Fix in services / prompts / UI
  → Keep the test green in CI
  → Log the refinement in §6 of this doc (optional short entry)
```

### 2.1 Automated suite (every PR)

```bash
# Backend — primary integrity + AI boundary coverage
cd backend
uv run pytest -q

# Or focus pillars:
uv run pytest tests/test_collection.py tests/test_integrity_chain.py tests/test_dicdo_features.py -q
uv run pytest tests/test_report_reconciliation.py tests/test_report_chat_prompt.py tests/test_agent_step_evals.py -q
uv run pytest tests/test_survey_identity.py tests/test_conditional_logic_active.py tests/test_health.py -q

# Frontend static + optional Playwright smoke
cd frontend
bun run typecheck && bun run lint
# Optional (needs running app + E2E_* env):
# bunx playwright test e2e/smoke.spec.ts
```

CI: `.github/workflows/backend-ci.yml` (pytest + coverage), `.github/workflows/frontend-ci.yml`.

### 2.2 Survey submission load checks

**What “load” means for this prototype:** concurrent public submits against one published version — not a full k6/JMeter grid (that can be added later; see §5).

**Already covered automatically**

| Check | Where |
| --- | --- |
| Idempotent submit (same key → one respondent) | Collection + integrity tests |
| Quota blocks further submits without flipping status | `test_collection.py` (`test_quota_blocks_without_flipping_status`) |
| `SELECT FOR UPDATE` / publish freeze / required answers | Collection + integrity chain |
| Closed / not accepting → reject | Collection reopen / accepting_responses tests |

**Manual / scripted load probe (local or staging)**

1. Publish a survey with a small `response_quota` (e.g. 5–20).
2. Fire N concurrent `POST /api/v1/public/surveys/{id}/submit` with unique `idempotency_key`s (and N/2 with a *shared* key).
3. Assert: completed count ≤ quota; shared key yields one row; UI shows closed gate when not accepting.

Example probe (adjust URL and question IDs from a live public GET):

```bash
# From a machine that can reach the API — replace SURVEY_ID and payload.
# Run several copies in parallel terminals or with xargs -P.
for i in $(seq 1 20); do
  curl -sS -X POST "$API/api/v1/public/surveys/$SURVEY_ID/submit" \
    -H 'Content-Type: application/json' \
    -d "{\"idempotency_key\":\"load-$i\",\"answers\":[/* identity + required */]}" &
done
wait
```

Record: max concurrent workers, HTTP status mix, final `collect-stats.response_count`, any 5xx.

### 2.3 AI prompt boundary testing

Boundaries Survai enforces (test these when changing prompts or reconciliation):

| Boundary | Expected behavior | Tests / modules |
| --- | --- | --- |
| Metrics only from analytics | Report/chat digits must match snapshot metrics | `app/ai/reconciliation.py`, `test_report_reconciliation.py` |
| No 0–1 × 100 on counts | `response_count=1` must not ground “100%” | Same |
| Prompt compactness | Chat prompt drops heavy distributions / truncates | `test_report_chat_prompt.py` |
| Agent step schema | Tool name / finish / answer coercion (Nova class) | `test_agent_step_evals.py` + golden fixtures |
| Insufficient data | Ungrounded invented stats stripped or refused | `strip_ungrounded_statements`, assistant soft-ground |

**Manual prompt probes** (staging with real keys; do not commit keys):

1. Ask report chat for a percentage that is **not** in the metrics snapshot → expect refusal / strip, not a confident invented figure.
2. Ask Org Assistant for a count with no tool result → expect insufficient-data style answer.
3. Regenerate a report section after editing metrics → prose must still reconcile.

### 2.4 System stability checks

| Area | Automated | Manual smoke |
| --- | --- | --- |
| Health | `test_health.py` | `GET /api/v1/health` |
| Auth / RBAC | `test_auth.py`, `test_viewer_rbac.py` | Sign-in, viewer cannot publish |
| Identity always on | `test_survey_identity.py` | Builder shows locked Respondent details |
| Publish → collect → analyze → report | Integrity + collection + branching tests | Playwright smoke with `E2E_SURVEY_ID` |
| Deploy warm | `keep-render-warm.yml` | Hit production health after deploy |

---

## 3. Iterative refinement loop

Use this when something fails in pilot use or Demo Day rehearsal:

1. **Capture** — URL, survey id, request/response (redact PII), screenshot.
2. **Classify** — integrity (wrong data), usability (confusing UI), stability (5xx / hang), AI boundary (hallucinated figure).
3. **Reproduce** — smallest automated test or curl sequence.
4. **Fix** — prefer service-layer guards over UI-only patches for integrity.
5. **Lock** — leave a regression test when the bug is deterministic.
6. **Note** — add a one-line entry under §6.

The Dec 2026 fragility audit (Critical C1–C4, High H1–H6) followed this loop end-to-end.

---

## 4. Mapping: claim → evidence (for reports / grants)

Use this table when writing “Quality Assurance and System Refinement” language for external reports:

| Claim language | Point to |
| --- | --- |
| Survey submission load / concurrent collect reliability | This doc §2.2 + `tests/test_collection.py` / integrity chain |
| AI prompt boundary testing | This doc §2.3 + reconciliation / chat prompt / agent step evals |
| System stability checks | Backend CI + Playwright smoke + health / auth / identity tests |
| Issues identified and addressed iteratively | [`SURVEY_WORKFLOW_FRAGILITY_AUDIT.md`](./SURVEY_WORKFLOW_FRAGILITY_AUDIT.md) + git history / PRs |

Suggested short statement (accurate to the codebase):

> Quality assurance for the Survai prototype combines automated regression (collection concurrency/idempotency, analytics grounding, identity and publish integrity), AI prompt boundary tests (metrics reconciliation and agent step schemas), and stability checks (CI, health, optional Playwright smoke). Findings from iterative testing — including a dedicated survey-workflow integrity pass — were fixed in product code and locked with tests where applicable.

---

## 5. Optional next hardening (not required for prototype claim)

| Enhancement | Why | Suggested home |
| --- | --- | --- |
| k6 / Locust scenario for public submit | Formal RPS/latency report | `docs/demo/` or `backend/scripts/load/` |
| Nightly Playwright against staging | Catch deploy regressions | GitHub Actions schedule |
| Prompt golden fixtures per surface | Snapshot prompt strings on change | `backend/tests/fixtures/` |
| Chaos: kill DB mid-submit | Prove transaction rollback | Manual runbook only |

---

## 6. Refinement log (append-only)

| Date | Area | Finding | Resolution | Evidence |
| --- | --- | --- | --- | --- |
| 2026-12-15 | Integrity | Generate race, non-idempotent submit, branch answers, anonymous identity drift | Critical fixes C1–C4 | Fragility audit; pytest |
| 2026-12-15 | Collect / AI / UX | Quota permanent close, fake 100% duration, grounding holes, closed form UX, publish options, chart filters | High fixes H1–H6 | Fragility audit; pytest |
| 2026-12-15 | Product rule | Anonymous surveys removed; First/Last/Email always required + non-editable | Identity lock FE/BE | `test_survey_identity.py` |

---

## 7. Maintainers’ checklist (before demo / release)

- [ ] `cd backend && uv run pytest -q` green  
- [ ] Frontend `typecheck` + `lint` green  
- [ ] Smoke: publish → submit → analytics chart filter → report open  
- [ ] Closed / quota-full survey shows closed gate (not a fillable form)  
- [ ] Report chat refuses or strips an invented percentage  
- [ ] Identity section locked in builder; public form requires name + email  
- [ ] Update §6 if anything non-trivial was fixed  

---

*Living document: keep §6 short; put deep design in the fragility audit or PRs.*
