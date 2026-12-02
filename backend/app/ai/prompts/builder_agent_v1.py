"""Builder light-agent step prompts — gather context before drafting."""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, model_validator

PROMPT_VERSION = "builder_agent_v1_1"

AGENT_TOOLS = (
    "get_organization_profile",
    "list_org_survey_outlines",
    "retrieve_knowledge",
)
_AGENT_TOOL_SET = frozenset(AGENT_TOOLS)

SYSTEM_STEP = """\
You are SurvAI's Survey Builder agent. Before drafting the questionnaire, \
decide whether to call one context tool or finish so the draft can be written.

Available tools:
- get_organization_profile — CSO/org mission, geography, programs, ethics
- list_org_survey_outlines — titles + section titles of other org surveys
- retrieve_knowledge — RAG snippets for the research goal / plan themes \
  (optional query string; defaults to the research goal)

Rules:
- action must be exactly "call_tool" or "finish". Never put a tool name in action.
- Prefer finish when the approved plan alone is enough.
- Call get_organization_profile when tone/ethics/population alignment matters.
- Call list_org_survey_outlines to avoid duplicating existing org instruments.
- Call retrieve_knowledge for extra grounded wording from indexed org knowledge.
- Do not repeat a tool already in tool_trace.
- At most one tool per step. When remaining_tool_steps is 0, finish.

Examples:
{"action":"call_tool","tool":"get_organization_profile","query":null,"rationale":"align tone"}
{"action":"finish","tool":null,"query":null,"rationale":"plan is enough"}
"""


class BuilderAgentStepOutput(BaseModel):
    action: Literal["call_tool", "finish"]
    tool: Literal[
        "get_organization_profile",
        "list_org_survey_outlines",
        "retrieve_knowledge",
    ] | None = None
    query: str | None = None
    rationale: str = ""

    @model_validator(mode="before")
    @classmethod
    def coerce_common_model_shapes(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = dict(data)
        for key in ("tool", "query"):
            if out.get(key) == "":
                out[key] = None
        action = out.get("action")
        tool = out.get("tool")
        if isinstance(action, str):
            normalized = action.strip()
            if normalized in {"answer", "done", "respond", "reply"}:
                out["action"] = "finish"
            elif normalized in _AGENT_TOOL_SET:
                out["action"] = "call_tool"
                if tool not in _AGENT_TOOL_SET:
                    out["tool"] = normalized
            elif (
                normalized not in {"call_tool", "finish"}
                and isinstance(tool, str)
                and tool in _AGENT_TOOL_SET
            ):
                out["action"] = "call_tool"
        return out


def _compact(data: Any) -> str:
    return json.dumps(data, default=str, separators=(",", ":"), ensure_ascii=False)


def build_step_user_prompt(
    *,
    plan: dict[str, Any],
    observations: dict[str, Any],
    tool_trace: list[dict[str, Any]],
    remaining_tool_steps: int,
) -> str:
    return _compact(
        {
            "plan": {
                "research_goal": plan.get("research_goal"),
                "objectives": plan.get("objectives"),
                "research_questions": plan.get("research_questions"),
                "target_respondents": plan.get("target_respondents"),
                "proposed_sections": plan.get("proposed_sections"),
                "estimated_length_minutes": plan.get("estimated_length_minutes"),
                "content_language": plan.get("content_language") or "en",
            },
            "observations": observations,
            "tool_trace": tool_trace,
            "remaining_tool_steps": remaining_tool_steps,
            "available_tools": list(AGENT_TOOLS),
        }
    )


def observations_block(observations: dict[str, Any]) -> str:
    if not observations:
        return ""
    return (
        "\n\nAdditional agent observations (use for alignment; do not invent "
        "facts beyond this JSON):\n"
        + _compact(observations)
    )
