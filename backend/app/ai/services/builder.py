"""Survey Builder — light agent loop then SurveyDraftOutput / SectionDraftOutput."""

from __future__ import annotations

from collections.abc import AsyncIterator
from dataclasses import replace
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.agent_run import persist_agent_run
from app.ai.client import StructuredCallResult, call_structured
from app.ai.harness import (
    AgentLoopResult,
    AgentStepDecision,
    AgentToolRequest,
    iter_tool_loop,
)
from app.ai.prompts import builder_agent_v1, builder_v1
from app.ai.schemas import SectionDraftOutput, SurveyDraftOutput
from app.core.i18n import with_content_language
from app.repositories.organization import OrganizationRepository
from app.repositories.survey import SurveyRepository
from app.services.cso_profile_knowledge import organization_context_payload

_MAX_TOOL_STEPS = 3


def _builder_max_steps(plan: dict[str, Any]) -> int:
    """Rich plans need fewer context tools (latency win)."""
    sections = plan.get("proposed_sections") or []
    goal = str(plan.get("research_goal") or "").strip()
    if goal and len(sections) >= 2:
        return 2
    return _MAX_TOOL_STEPS


def _with_lang(system: str, content_language: str | None) -> str:
    return with_content_language(system, content_language)


def _step_decision(step: builder_agent_v1.BuilderAgentStepOutput) -> AgentStepDecision:
    if step.action == "finish":
        return AgentStepDecision(finish=True)
    if step.tool is None:
        return AgentStepDecision(finish=False, tool=None)
    return AgentStepDecision(
        finish=False,
        tool=AgentToolRequest(
            tool=step.tool,
            args={"query": step.query},
            rationale=step.rationale,
        ),
    )


async def iter_builder_tools(
    *,
    session: AsyncSession,
    organization_id: UUID,
    plan: dict[str, Any],
    user_id: UUID | None,
) -> AsyncIterator[tuple[str, Any]]:
    """Yield status events, then done with (observations, tool_trace)."""
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    called: set[str] = set()

    async def decide_step(
        step_n: int,
        remaining: int,
        obs: dict[str, Any],
        trace: list[dict[str, Any]],
    ) -> AgentStepDecision:
        call = await call_structured(
            feature="builder_agent_step",
            system=builder_agent_v1.SYSTEM_STEP.strip(),
            user=builder_agent_v1.build_step_user_prompt(
                plan=plan,
                observations=obs,
                tool_trace=trace,
                remaining_tool_steps=remaining,
            ),
            schema=builder_agent_v1.BuilderAgentStepOutput,
            user_id=user_id,
            session=session,
            input_meta={
                "org_id": str(organization_id),
                "step": step_n,
                "mode": "builder",
            },
        )
        step = call.value
        assert isinstance(step, builder_agent_v1.BuilderAgentStepOutput)
        return _step_decision(step)

    async def dispatch_tool(
        req: AgentToolRequest,
        step_n: int,
        obs: dict[str, Any],
        trace: list[dict[str, Any]],
    ) -> None:
        if req.tool in called:
            trace.append(
                {
                    "tool": req.tool,
                    "ok": False,
                    "error": "duplicate tool call",
                    "step": step_n,
                }
            )
            return
        try:
            if req.tool == "get_organization_profile":
                org = await OrganizationRepository(session).get_by_id(
                    organization_id
                )
                obs["organization_profile"] = organization_context_payload(org)
                called.add(req.tool)
                trace.append(
                    {"tool": req.tool, "ok": True, "step": step_n}
                )
                return
            if req.tool == "list_org_survey_outlines":
                surveys = await SurveyRepository(session).list_for_org(
                    organization_id=organization_id,
                    require_plan=False,
                    with_tree=True,
                    limit=20,
                )
                outlines = []
                for s in surveys[:12]:
                    sections = sorted(
                        s.sections or [], key=lambda x: x.order_index
                    )
                    outlines.append(
                        {
                            "id": str(s.id),
                            "title": s.title,
                            "status": s.status,
                            "sections": [
                                {"title": sec.title}
                                for sec in sections[:16]
                            ],
                        }
                    )
                obs["org_survey_outlines"] = outlines
                called.add(req.tool)
                trace.append(
                    {
                        "tool": req.tool,
                        "ok": True,
                        "count": len(outlines),
                        "step": step_n,
                    }
                )
                return
            if req.tool == "retrieve_knowledge":
                from app.services.knowledge_index import KnowledgeIndexService

                query = (
                    (req.args.get("query") or "").strip()
                    or str(plan.get("research_goal") or "").strip()
                    or "survey questionnaire"
                )
                hits = await KnowledgeIndexService(session).retrieve(
                    organization_id=organization_id,
                    query=query[:500],
                    top_k=6,
                )
                snippets = [
                    {
                        "id": str(chunk.id),
                        "title": chunk.title,
                        "source_type": chunk.source_type,
                        "body": chunk.body[
                            :2500 if chunk.source_type == "cso_profile" else 800
                        ],
                        "score": round(score, 4),
                    }
                    for chunk, score in hits
                ]
                obs["knowledge_snippets"] = snippets
                called.add(req.tool)
                trace.append(
                    {
                        "tool": req.tool,
                        "ok": True,
                        "count": len(snippets),
                        "query": query[:120],
                        "step": step_n,
                    }
                )
                return
            trace.append(
                {
                    "tool": req.tool,
                    "ok": False,
                    "error": "unknown tool",
                    "step": step_n,
                }
            )
        except Exception as exc:
            trace.append(
                {
                    "tool": req.tool,
                    "ok": False,
                    "error": str(exc)[:200],
                    "step": step_n,
                }
            )

    async for event, payload in iter_tool_loop(
        max_steps=_builder_max_steps(plan),
        observations=observations,
        tool_trace=tool_trace,
        decide_step=decide_step,
        dispatch_tool=dispatch_tool,
        surface="builder",
    ):
        if event == "done":
            assert isinstance(payload, AgentLoopResult)
            if payload.run is not None:
                await persist_agent_run(
                    session,
                    run=payload.run,
                    user_id=user_id,
                    extra_meta={"org_id": str(organization_id)},
                )
            yield (
                "done",
                {
                    "observations": payload.observations,
                    "tool_trace": payload.tool_trace,
                    "agent_run": payload.run.summary() if payload.run else None,
                },
            )
        else:
            yield (event, payload)


async def iter_generate_survey_draft(
    *,
    plan: dict[str, Any],
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    organization_id: UUID | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    """Yield status events, then result (StructuredCallResult)."""
    lang = plan.get("content_language") or "en"
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    if session is not None and organization_id is not None:
        async for event, payload in iter_builder_tools(
            session=session,
            organization_id=organization_id,
            plan=plan,
            user_id=user_id,
        ):
            if event == "done" and isinstance(payload, dict):
                observations = payload.get("observations") or {}
                tool_trace = payload.get("tool_trace") or []
            else:
                yield (event, payload)

    yield ("status", {"stage": "generating"})
    user_prompt = builder_v1.user_prompt_draft(plan) + builder_agent_v1.observations_block(
        observations
    )
    result = await call_structured(
        feature="builder",
        system=_with_lang(builder_v1.SYSTEM, lang),
        user=user_prompt,
        schema=SurveyDraftOutput,
        user_id=user_id,
        session=session,
        input_meta={
            "plan_id": str(plan.get("id")) if plan.get("id") else None,
            "research_goal_chars": len(str(plan.get("research_goal") or "")),
            "proposed_section_count": len(plan.get("proposed_sections") or []),
            "content_language": lang,
            "tool_trace": tool_trace,
        },
    )
    yield ("result", replace(result, tool_trace=tool_trace))


async def generate_survey_draft(
    *,
    plan: dict[str, Any],
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    organization_id: UUID | None = None,
) -> StructuredCallResult:
    result: StructuredCallResult | None = None
    async for event, payload in iter_generate_survey_draft(
        plan=plan,
        user_id=user_id,
        session=session,
        organization_id=organization_id,
    ):
        if event == "result":
            assert isinstance(payload, StructuredCallResult)
            result = payload
    if result is None:
        raise RuntimeError("Builder generate produced no result")
    return result


async def regenerate_section(
    *,
    plan: dict[str, Any],
    section_title: str,
    section_description: str | None,
    other_section_titles: list[str],
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    organization_id: UUID | None = None,
) -> StructuredCallResult:
    lang = plan.get("content_language") or "en"
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    if session is not None and organization_id is not None:
        async for event, payload in iter_builder_tools(
            session=session,
            organization_id=organization_id,
            plan=plan,
            user_id=user_id,
        ):
            if event == "done" and isinstance(payload, dict):
                observations = payload.get("observations") or {}
                tool_trace = payload.get("tool_trace") or []

    user_prompt = builder_v1.user_prompt_section(
        plan,
        section_title=section_title,
        section_description=section_description,
        other_section_titles=other_section_titles,
    ) + builder_agent_v1.observations_block(observations)

    result = await call_structured(
        feature="builder",
        system=_with_lang(builder_v1.SYSTEM_SECTION, lang),
        user=user_prompt,
        schema=SectionDraftOutput,
        user_id=user_id,
        session=session,
        input_meta={
            "plan_id": str(plan.get("id")) if plan.get("id") else None,
            "section_title": section_title,
            "mode": "section_regenerate",
            "content_language": lang,
            "tool_trace": tool_trace,
        },
    )
    return replace(result, tool_trace=tool_trace)
