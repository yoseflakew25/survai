# Survey workflow fragility audit

**Date:** 15 Dec 2026  
**Scope:** Plan → Build → Review → Collect → Analyze → Report → Ask (frontend + backend)  
**Interactive brief:** open the Cursor canvas `survey-workflow-fragility-audit.canvas.tsx`

## Verdict

Org auth, frozen publish snapshots, and report-statement stripping are **solid**. Critical and High integrity gaps listed below are **fixed** (15 Dec 2026). Anonymous survey mode was removed: First Name / Last Name / Email are always required and non-editable. Medium items remain open.

## Critical (fixed 15 Dec 2026)

| ID | Issue | Status |
| --- | --- | --- |
| C1 | AI generate apply can force `draft` after publish mid-flight | **Fixed** — row lock + abort unless still draft; no status write on apply |
| C2 | Public submit not idempotent → duplicate respondents | **Fixed** — `idempotency_key` + unique constraint + client submit ref |
| C3 | Hidden branch answers submitted and chain later rules | **Fixed** — `filter_active_answers` server-side + visible-only client payload |
| C4 | `anonymous_collection` still stores identity + IP hash | **Superseded** — anonymous surveys removed; First/Last/Email always required + non-editable |

## High (fixed 15 Dec 2026)

| ID | Issue | Status |
| --- | --- | --- |
| H1 | Quota / `closes_at` permanently closes; no reopen | **Fixed** — window/quota are accept checks only; `POST /reopen` + collect UI |
| H2 | Fake duration ~0 / completion 100% cited in reports | **Fixed** — omit from analytics metrics + report snapshot unless real partials/duration |
| H3 | Grounding holes (digit match; 0–1×100; chat/assistant) | **Fixed** — unit-aware % scale; digit scan; assistant soft-ground |
| H4 | Closed surveys still render full public form | **Fixed** — `accepting_responses` on public GET; closed gate UI |
| H5 | Choice publish with no options; builder saves fail quietly | **Fixed** — publish requires ≥2 options; builder mutation toasts |
| H6 | Chart filters use labels; report mixes filtered/unfiltered | **Fixed** — `filter_key` + filtered summary for report KPIs |

## Medium

Review staleness, plan `approved` via PATCH bypass, spoofable public rate-limit key, client/server `neq` empty-answer mismatch.

## Already solid

- Org-scoped editor mutations  
- Publish freezes `structure_snapshot`; PATCH cannot set published/closed  
- Submit `SELECT FOR UPDATE` before quota  
- Server required + choice allow-list when options exist  
- Report strips ungrounded statements; manual edit digit check  

## Recommended implementation order

1. Generate apply lock / draft-only  
2. Submit idempotency + UI lock  
3. Inactive-branch answer scrub  
4. Reversible collection window (no silent permanent close)  
5. Drop fake duration/completion from analytics + report prompts  
6. ~~Anonymous semantics~~ → removed; identity always required  
7. Grounding tighten + assistant reconcile  
8. Public status + closed screen  
9. Publish validation + builder error toasts  

Evidence anchors: `backend/app/services/survey.py` (`iter_generate`), `backend/app/services/collection.py` (`submit_public_survey`, `_enforce_collection_window`, `get_public_survey`), `frontend/src/features/collection/components/collection-form.tsx`, `backend/app/ai/reconciliation.py`.
