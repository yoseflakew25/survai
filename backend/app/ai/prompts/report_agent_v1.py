"""Report light-agent step prompts — gather context before generate/chat."""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, model_validator

PROMPT_VERSION = "report_agent_v1_1"

GENERATE_TOOLS = (
    "get_survey_outline",
    "list_saved_views",
    "get_analytics_summary",
)
_GENERATE_TOOL_SET = frozenset(GENERATE_TOOLS)

CHAT_TOOLS = (
    "lookup_metrics",
    "get_report_section",
    "get_analytics_summary",
)
_CHAT_TOOL_SET = frozenset(CHAT_TOOLS)

SYSTEM_GENERATE_STEP = """\
You are SurvAI's Report Writer agent. Before drafting the report, decide \
whether to call one context tool or finish so the report can be written.

Available tools:
- get_survey_outline — section/question titles for methodology context
- list_saved_views — saved analysis views for this survey
- get_analytics_summary — live analytics summary (counts, rates, metrics)

Rules:
- action must be exactly "call_tool" or "finish". Never put a tool name in action.
- Prefer finish when the metrics snapshot alone is enough.
- Call get_survey_outline for methodology / instrument context.
- Call list_saved_views when the audience may care about named filters.
- Call get_analytics_summary to refresh or enrich live metrics.
- Do not repeat a tool already in tool_trace.
- At most one tool per step. When remaining_tool_steps is 0, finish.
"""

SYSTEM_CHAT_STEP = """\
You are SurvAI's Report Analyst agent. Before answering, decide whether to \
call one tool or finish so a grounded chat answer can be written.

Available tools:
- lookup_metrics — filter snapshot metrics by query substring (keys/labels)
- get_report_section — fetch one report section by section_id
- get_analytics_summary — live analytics for the survey (if snapshot is thin)

Rules:
- action must be exactly "call_tool" or "finish". Never put a tool name in action.
- Prefer finish when report excerpts + snapshot already answer the question.
- Use lookup_metrics when the user asks about a specific number/key.
- Use get_report_section for a named section (executive_summary, key_findings, …).
- Do not repeat the same (tool, id/query) already in tool_trace.
- At most one tool per step. When remaining_tool_steps is 0, finish.
"""


def _coerce_step_action(
    data: Any, *, tools: frozenset[str], finish_aliases: frozenset[str]
) -> Any:
    if not isinstance(data, dict):
        return data
    out = dict(data)
    for key in ("tool", "section_id", "query"):
        if key in out and out.get(key) == "":
            out[key] = None
    action = out.get("action")
    tool = out.get("tool")
    if isinstance(action, str):
        normalized = action.strip()
        if normalized in finish_aliases:
            out["action"] = "finish"
        elif normalized in tools:
            out["action"] = "call_tool"
            if tool not in tools:
                out["tool"] = normalized
        elif (
            normalized not in {"call_tool", "finish"}
            and isinstance(tool, str)
            and tool in tools
        ):
            out["action"] = "call_tool"
    return out


class ReportGenerateAgentStepOutput(BaseModel):
    action: Literal["call_tool", "finish"]
    tool: Literal[
        "get_survey_outline",
        "list_saved_views",
        "get_analytics_summary",
    ] | None = None
    rationale: str = ""

    @model_validator(mode="before")
    @classmethod
    def coerce_common_model_shapes(cls, data: Any) -> Any:
        return _coerce_step_action(
            data,
            tools=_GENERATE_TOOL_SET,
            finish_aliases=frozenset({"answer", "done", "respond", "reply"}),
        )


class ReportChatAgentStepOutput(BaseModel):
    action: Literal["call_tool", "finish"]
    tool: Literal[
        "lookup_metrics",
        "get_report_section",
        "get_analytics_summary",
    ] | None = None
    section_id: str | None = None
    query: str | None = None
    rationale: str = ""

    @model_validator(mode="before")
    @classmethod
    def coerce_common_model_shapes(cls, data: Any) -> Any:
        return _coerce_step_action(
            data,
            tools=_CHAT_TOOL_SET,
            finish_aliases=frozenset({"answer", "done", "respond", "reply"}),
        )


def _compact(data: Any) -> str:
    return json.dumps(data, default=str, separators=(",", ":"), ensure_ascii=False)


def build_generate_step_user_prompt(
    *,
    survey_title: str,
    audience: str,
    snapshot: dict[str, Any],
    observations: dict[str, Any],
    tool_trace: list[dict[str, Any]],
    remaining_tool_steps: int,
) -> str:
    slim_snap = {
        "response_count": snapshot.get("response_count"),
        "metric_keys": [
            m.get("key")
            for m in (snapshot.get("metrics") or [])[:40]
            if isinstance(m, dict)
        ],
        "has_distributions": bool(snapshot.get("distributions")),
    }
    return _compact(
        {
            "survey_title": survey_title,
            "audience": audience,
            "snapshot_summary": slim_snap,
            "observations": observations,
            "tool_trace": tool_trace,
            "remaining_tool_steps": remaining_tool_steps,
            "available_tools": list(GENERATE_TOOLS),
        }
    )


def build_chat_step_user_prompt(
    *,
    question: str,
    sections: list[dict[str, Any]],
    snapshot: dict[str, Any],
    history: list[dict[str, Any]] | None,
    observations: dict[str, Any],
    tool_trace: list[dict[str, Any]],
    remaining_tool_steps: int,
) -> str:
    section_ids = [
        str(s.get("id") or "")
        for s in sections
        if isinstance(s, dict) and s.get("id")
    ]
    return _compact(
        {
            "question": question,
            "history": (history or [])[-4:],
            "section_ids": section_ids,
            "snapshot_metric_count": len(snapshot.get("metrics") or []),
            "observations": observations,
            "tool_trace": tool_trace,
            "remaining_tool_steps": remaining_tool_steps,
            "available_tools": list(CHAT_TOOLS),
        }
    )


def observations_block(observations: dict[str, Any]) -> str:
    if not observations:
        return ""
    return (
        "\n\nAdditional agent observations (ground claims in snapshot + this "
        "JSON; never invent numbers):\n"
        + _compact(observations)
    )
