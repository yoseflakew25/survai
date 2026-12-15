"""§9 anti-hallucination — reconcile grounded statements against metrics."""

from __future__ import annotations

import re
from typing import Any

from app.ai.schemas import (
    GroundedStatement,
    ReportChatOutput,
    ReportGenerationOutput,
    ReportSectionAI,
)

_DIGIT_RE = re.compile(r"\d")
_NUMBER_RE = re.compile(r"-?\d+(?:\.\d+)?")


def _contains_digit(text: str) -> bool:
    return bool(_DIGIT_RE.search(text or ""))


def _allows_percent_scale(value: float, unit: str | None) -> bool:
    """Only scale 0–1 → percent when the metric is actually a rate/percent.

    Prevents response_count=1 from legitimizing “100%”.
    """
    if unit in {"percent", "rate"}:
        return True
    if unit in {"count", "mean", "median", "text"}:
        return False
    # Unknown unit: only scale strict open interval (0, 1), never 0 or 1.
    return 0.0 < value < 1.0


def _number_matches_target(
    n: float, target: float, *, unit: str | None
) -> bool:
    if abs(n - target) < 0.05 or abs(n - target) / max(abs(target), 1e-9) < 0.02:
        return True
    if _allows_percent_scale(target, unit) and abs(n - target * 100) < 0.6:
        return True
    return False


def _numeric_claim_matches(
    text: str, value: Any, *, unit: str | None = None
) -> bool:
    """True if at least one number in text matches the metric value."""
    nums = _NUMBER_RE.findall(text or "")
    if not nums:
        return True
    try:
        target = float(value)
    except (TypeError, ValueError):
        return str(value) in text
    for raw in nums:
        try:
            n = float(raw)
        except ValueError:
            continue
        if _number_matches_target(n, target, unit=unit):
            return True
    return False


def _metric_unit(metric: dict[str, Any]) -> str | None:
    unit = metric.get("unit")
    return str(unit) if unit is not None else None


def number_matches_any_metric(raw: str, metrics: list[dict[str, Any]]) -> bool:
    """True if this numeric token is consistent with at least one snapshot metric."""
    for metric in metrics:
        if "value" not in metric:
            continue
        if _numeric_claim_matches(
            raw, metric.get("value"), unit=_metric_unit(metric)
        ):
            return True
    return False


def ungrounded_numbers_in_text(
    text: str, metrics: list[dict[str, Any]]
) -> list[str]:
    """Numbers in free-form edited prose that do not appear in the snapshot."""
    bad: list[str] = []
    for raw in _NUMBER_RE.findall(text or ""):
        if not number_matches_any_metric(raw, metrics):
            bad.append(raw)
    # de-dupe preserving order
    return list(dict.fromkeys(bad))


def reconcile_statements(
    statements: list[GroundedStatement],
    metrics: list[dict[str, Any]],
) -> list[str]:
    metrics_by_key = {str(m.get("key")): m for m in metrics if m.get("key")}
    violations: list[str] = []
    for s in statements:
        ref = (s.metric_ref or "").strip()
        if not ref:
            if _contains_digit(s.text):
                bad = ungrounded_numbers_in_text(s.text, metrics)
                if bad:
                    violations.append(f"Ungrounded numeric claim: {s.text!r}")
            continue
        metric = metrics_by_key.get(ref)
        if metric is None:
            violations.append(f"metric_ref {ref!r} not in snapshot")
            continue
        if not _numeric_claim_matches(
            s.text, metric.get("value"), unit=_metric_unit(metric)
        ):
            violations.append(
                f"Stated value in {s.text!r} does not match {metric.get('value')!r}"
            )
            continue
        # Extra digits in the same sentence must also exist in the snapshot.
        bad = ungrounded_numbers_in_text(s.text, metrics)
        if bad:
            violations.append(
                f"Extra ungrounded number(s) {bad} in {s.text!r}"
            )
    return violations


def _section_fields(output: ReportGenerationOutput) -> list[tuple[str, ReportSectionAI]]:
    out: list[tuple[str, ReportSectionAI]] = []
    for name in ReportGenerationOutput.model_fields:
        sec = getattr(output, name)
        if isinstance(sec, ReportSectionAI):
            out.append((name, sec))
    return out


def all_statements(output: ReportGenerationOutput) -> list[GroundedStatement]:
    out: list[GroundedStatement] = []
    for _, sec in _section_fields(output):
        out.extend(sec.statements or [])
    return out


def reconcile_report(
    output: ReportGenerationOutput, metrics: list[dict[str, Any]]
) -> list[str]:
    return reconcile_statements(all_statements(output), metrics)


def reconcile_chat(
    output: ReportChatOutput, metrics: list[dict[str, Any]]
) -> list[str]:
    metrics_by_key = {str(m.get("key")) for m in metrics if m.get("key")}
    violations: list[str] = []
    for ref in output.metric_refs or []:
        if ref and ref not in metrics_by_key:
            violations.append(f"metric_ref {ref!r} not in snapshot")
    if _contains_digit(output.answer):
        if not (output.metric_refs or []):
            if output.confidence != "insufficient_data":
                violations.append(
                    f"Ungrounded numeric claim in chat: {output.answer!r}"
                )
        else:
            ok = False
            for ref in output.metric_refs:
                metric = next(
                    (m for m in metrics if str(m.get("key")) == ref), None
                )
                if metric and _numeric_claim_matches(
                    output.answer,
                    metric.get("value"),
                    unit=_metric_unit(metric),
                ):
                    ok = True
                    break
            if not ok:
                violations.append(
                    f"Chat answer numbers do not match cited metrics: {output.answer!r}"
                )
            bad = ungrounded_numbers_in_text(output.answer, metrics)
            if bad:
                violations.append(
                    f"Extra ungrounded number(s) {bad} in chat answer"
                )
    return violations


def strip_ungrounded_statements(
    output: ReportGenerationOutput, metrics: list[dict[str, Any]]
) -> ReportGenerationOutput:
    """Drop violating statements (post-retry fallback). Never leave placeholder prose."""
    metric_list = [m for m in metrics if m.get("key")]

    def _clean(statements: list[GroundedStatement]) -> list[GroundedStatement]:
        cleaned: list[GroundedStatement] = []
        for s in statements:
            if reconcile_statements([s], metric_list):
                # Prefer omission over "Insufficient grounded data…" noise in the UI.
                continue
            cleaned.append(s)
        return cleaned

    updates: dict[str, ReportSectionAI] = {}
    for name, sec in _section_fields(output):
        cleaned = _clean(sec.statements)
        if not cleaned and (sec.statements or []):
            # Whole section failed grounding — keep a short qualitative note, no fake stats.
            cleaned = [
                GroundedStatement(
                    text=(
                        "This section has no additional claims that can be "
                        "verified against the current metrics snapshot."
                    ),
                    metric_ref="",
                )
            ]
        updates[name] = sec.model_copy(update={"statements": cleaned})
    return output.model_copy(update=updates)
