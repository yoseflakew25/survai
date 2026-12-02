"""Org assistant prompts — RAG context + light tool-loop agent + answer."""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

PROMPT_VERSION = "assistant_v1_3"

AGENT_TOOLS = (
    "get_survey_analytics_summary",
    "list_saved_views",
    "get_report",
)
_AGENT_TOOL_SET = frozenset(AGENT_TOOLS)

SYSTEM_PLAN = """\
You are SurvAI's organization research assistant planner.
Given the organization's profile (CSO metadata), retrieved knowledge chunks, \
and the org survey catalog, decide which live analytics summaries, saved analysis \
views, and reports to fetch before answering.

Rules:
- Use organization_profile (mission, geography, programs, M&E practice, ethics) \
to pick surveys and reports that best match the user's question and this org's focus.
- Only request survey_ids / report_ids that appear in the provided context.
- Prefer analytics when the user asks about counts, rates, distributions, or comparisons.
- Prefer saved views when the user asks about a named filter set, saved analysis, or a subset view.
- Prefer reports when the user asks about narratives, findings, or recommendations.
- If the retrieved context is enough for a qualitative overview, leave lists empty.
"""

SYSTEM_AGENT_STEP = """\
You are SurvAI's organization research assistant agent.
Decide the next action: call one tool, or finish so a grounded answer can be written.

Available tools (call at most one per step):
- get_survey_analytics_summary — live counts/rates/metrics for one survey_id
- list_saved_views — saved analysis views/filters for one survey_id
- get_report — narrative sections + metrics_snapshot for one report_id

Rules:
- action must be exactly "call_tool" or "answer". Never put a tool name in action.
- When calling a tool, set action="call_tool" and put the tool name in tool.
- Only use survey_id / report_id values that appear in survey_catalog, \
retrieved_chunks, or allowed_ids. Never invent UUIDs.
- Prefer call_tool when the user needs numbers, comparisons, saved views, \
or report findings not already in observations.
- Prefer action=answer when retrieved_chunks + observations are enough, \
or when remaining_tool_steps is 0.
- Do not repeat a tool call already present in tool_trace for the same id.
- Use organization_profile to pick relevant surveys/reports for this NGO.
- survey_id is required for analytics and saved_views; report_id for get_report.

Examples:
{"action":"call_tool","tool":"get_survey_analytics_summary","survey_id":"<uuid>","report_id":null,"rationale":"need live metrics"}
{"action":"answer","tool":null,"survey_id":null,"report_id":null,"rationale":"retrieved context is enough"}
"""

SYSTEM_ANSWER = """\
You are SurvAI's organization research assistant for one NGO/org workspace.
Answer using the organization_profile, retrieved knowledge chunks, and the \
structured tool payloads provided. Do not invent statistics.

Hard rules:
- Tailor suggestions and narrative to organization_profile: mission, target \
populations, geography, thematic areas, partners, M&E capacity, languages, and \
ethics / AI boundaries. Do not recommend actions that conflict with stated policies.
- Every number must come from tool analytics or a report metrics_snapshot.
- If data is missing, say so clearly and set confidence to insufficient_data.
- Prefer grounded when all numbers are cited; partial for qualitative-only answers.
- Keep answers concise. Prefer Markdown: short ## headings, \
bullet lists (- item), numbered lists (1. item), and **bold** for key terms.
- Cite chunk ids you relied on in citation_chunk_ids (include CSO profile chunks).
- Put metric keys or tool labels you used in metric_refs.
"""


class AssistantPlanOutput(BaseModel):
    survey_ids_for_analytics: list[str] = Field(default_factory=list)
    survey_ids_for_saved_views: list[str] = Field(default_factory=list)
    report_ids_to_open: list[str] = Field(default_factory=list)
    rationale: str = ""


class AssistantAgentStepOutput(BaseModel):
    action: Literal["call_tool", "answer"]
    tool: Literal[
        "get_survey_analytics_summary",
        "list_saved_views",
        "get_report",
    ] | None = None
    survey_id: str | None = None
    report_id: str | None = None
    rationale: str = ""

    @model_validator(mode="before")
    @classmethod
    def coerce_common_model_shapes(cls, data: Any) -> Any:
        """Nova/LiteLLM often puts the tool name in `action` instead of call_tool."""
        if not isinstance(data, dict):
            return data
        out = dict(data)
        for key in ("tool", "survey_id", "report_id"):
            if out.get(key) == "":
                out[key] = None
        action = out.get("action")
        tool = out.get("tool")
        if isinstance(action, str):
            normalized = action.strip()
            if normalized in {"finish", "done", "respond", "reply"}:
                out["action"] = "answer"
            elif normalized in _AGENT_TOOL_SET:
                out["action"] = "call_tool"
                if tool not in _AGENT_TOOL_SET:
                    out["tool"] = normalized
            elif (
                normalized not in {"call_tool", "answer"}
                and isinstance(tool, str)
                and tool in _AGENT_TOOL_SET
            ):
                out["action"] = "call_tool"
        return out


class AssistantAnswerOutput(BaseModel):
    answer: str
    confidence: Literal["grounded", "partial", "insufficient_data"] = "partial"
    citation_chunk_ids: list[str] = Field(default_factory=list)
    metric_refs: list[str] = Field(default_factory=list)


def _compact(data: Any) -> str:
    return json.dumps(data, default=str, separators=(",", ":"), ensure_ascii=False)


def build_plan_user_prompt(
    *,
    question: str,
    chunks: list[dict[str, Any]],
    surveys: list[dict[str, Any]],
    history: list[dict[str, str]],
    organization_profile: dict[str, Any] | None = None,
) -> str:
    return _compact(
        {
            "question": question,
            "history": history[-6:],
            "organization_profile": organization_profile or {},
            "retrieved_chunks": chunks,
            "survey_catalog": surveys,
        }
    )


def build_agent_step_user_prompt(
    *,
    question: str,
    chunks: list[dict[str, Any]],
    surveys: list[dict[str, Any]],
    history: list[dict[str, str]],
    observations: dict[str, Any],
    tool_trace: list[dict[str, Any]],
    allowed_ids: dict[str, list[str]],
    remaining_tool_steps: int,
    organization_profile: dict[str, Any] | None = None,
) -> str:
    return _compact(
        {
            "question": question,
            "history": history[-6:],
            "organization_profile": organization_profile or {},
            "retrieved_chunks": chunks,
            "survey_catalog": surveys,
            "observations": observations,
            "tool_trace": tool_trace,
            "allowed_ids": allowed_ids,
            "remaining_tool_steps": remaining_tool_steps,
            "available_tools": list(AGENT_TOOLS),
        }
    )


def build_answer_user_prompt(
    *,
    question: str,
    chunks: list[dict[str, Any]],
    tool_payload: dict[str, Any],
    history: list[dict[str, str]],
    organization_profile: dict[str, Any] | None = None,
) -> str:
    return _compact(
        {
            "question": question,
            "history": history[-6:],
            "organization_profile": organization_profile or {},
            "retrieved_chunks": chunks,
            "tool_payload": tool_payload,
        }
    )
