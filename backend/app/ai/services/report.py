"""Report + report-chat — light agent loops then structured generation."""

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
from app.ai.prompts import chat_v1, report_agent_v1, report_v1
from app.ai.schemas import ReportChatOutput, ReportGenerationOutput
from app.core.i18n import normalize_locale, with_content_language
from app.repositories.report import SavedAnalysisRepository
from app.repositories.survey import SurveyRepository

_MAX_TOOL_STEPS = 3


def _generate_max_steps(snapshot: dict[str, Any]) -> int:
    """Fewer tool steps when the snapshot is already rich (latency win)."""
    metrics = snapshot.get("metrics") or []
    if len(metrics) >= 10 and int(snapshot.get("response_count") or 0) >= 1:
        return 1
    return _MAX_TOOL_STEPS


def _chat_max_steps(question: str) -> int:
    """Numeric questions get a fuller tool budget; qualitative stay cheap."""
    q = question.lower()
    needles = (
        "%",
        "percent",
        "rate",
        "count",
        "how many",
        "average",
        "mean",
        "n=",
        "response",
        "metric",
        "number",
    )
    if any(n in q for n in needles):
        return _MAX_TOOL_STEPS
    return 1


def _generate_step_decision(
    step: report_agent_v1.ReportGenerateAgentStepOutput,
) -> AgentStepDecision:
    if step.action == "finish":
        return AgentStepDecision(finish=True)
    if step.tool is None:
        return AgentStepDecision(finish=False, tool=None)
    return AgentStepDecision(
        finish=False,
        tool=AgentToolRequest(tool=step.tool, rationale=step.rationale),
    )


def _chat_step_decision(
    step: report_agent_v1.ReportChatAgentStepOutput,
) -> AgentStepDecision:
    if step.action == "finish":
        return AgentStepDecision(finish=True)
    if step.tool is None:
        return AgentStepDecision(finish=False, tool=None)
    return AgentStepDecision(
        finish=False,
        tool=AgentToolRequest(
            tool=step.tool,
            args={"section_id": step.section_id, "query": step.query},
            rationale=step.rationale,
        ),
    )


async def _dispatch_shared_analytics(
    *,
    session: AsyncSession,
    user_id: UUID | None,
    survey_id: UUID,
    obs: dict[str, Any],
    trace: list[dict[str, Any]],
    called: set[str],
    step_n: int,
    user: Any | None = None,
) -> None:
    tool = "get_analytics_summary"
    if tool in called:
        trace.append(
            {
                "tool": tool,
                "ok": False,
                "error": "duplicate tool call",
                "step": step_n,
            }
        )
        return
    try:
        from app.models.user import User
        from app.services.analytics import AnalyticsService

        if user is None:
            # AnalyticsService.summary needs a User; skip if unavailable.
            trace.append(
                {
                    "tool": tool,
                    "ok": False,
                    "error": "user context required",
                    "step": step_n,
                }
            )
            return
        assert isinstance(user, User)
        summary = await AnalyticsService(session).summary(
            user=user, survey_id=survey_id
        )
        obs["analytics_summary"] = {
            "survey_id": str(survey_id),
            "response_count": summary.response_count,
            "completion_rate": summary.completion_rate,
            "metrics": [m.model_dump() for m in (summary.metrics or [])[:24]],
        }
        called.add(tool)
        trace.append({"tool": tool, "ok": True, "step": step_n})
    except Exception as exc:
        trace.append(
            {
                "tool": tool,
                "ok": False,
                "error": str(exc)[:200],
                "step": step_n,
            }
        )


async def iter_generate_tools(
    *,
    session: AsyncSession,
    survey_id: UUID,
    survey_title: str,
    audience: str,
    snapshot: dict[str, Any],
    user_id: UUID | None,
    user: Any | None,
    max_steps: int | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    called: set[str] = set()
    steps = _MAX_TOOL_STEPS if max_steps is None else max(0, int(max_steps))

    async def decide_step(
        step_n: int,
        remaining: int,
        obs: dict[str, Any],
        trace: list[dict[str, Any]],
    ) -> AgentStepDecision:
        call = await call_structured(
            feature="report_agent_step",
            system=report_agent_v1.SYSTEM_GENERATE_STEP.strip(),
            user=report_agent_v1.build_generate_step_user_prompt(
                survey_title=survey_title,
                audience=audience,
                snapshot=snapshot,
                observations=obs,
                tool_trace=trace,
                remaining_tool_steps=remaining,
            ),
            schema=report_agent_v1.ReportGenerateAgentStepOutput,
            user_id=user_id,
            session=session,
            input_meta={
                "survey_id": str(survey_id),
                "step": step_n,
                "mode": "report_generate",
            },
        )
        step = call.value
        assert isinstance(step, report_agent_v1.ReportGenerateAgentStepOutput)
        return _generate_step_decision(step)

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
            if req.tool == "get_survey_outline":
                from sqlalchemy import select
                from sqlalchemy.orm import selectinload

                from app.models.survey import Section, Survey

                survey = None
                org_id = getattr(user, "organization_id", None)
                if org_id is not None:
                    survey = await SurveyRepository(session).get_for_org(
                        survey_id=survey_id, organization_id=org_id
                    )
                if survey is None:
                    result = await session.execute(
                        select(Survey)
                        .where(Survey.id == survey_id)
                        .options(
                            selectinload(Survey.sections).selectinload(
                                Section.questions
                            )
                        )
                    )
                    survey = result.scalar_one_or_none()
                if survey is None:
                    trace.append(
                        {
                            "tool": req.tool,
                            "ok": False,
                            "error": "survey not found",
                            "step": step_n,
                        }
                    )
                    return
                sections = sorted(
                    survey.sections or [], key=lambda s: s.order_index
                )
                obs["survey_outline"] = {
                    "title": survey.title,
                    "sections": [
                        {
                            "title": sec.title,
                            "questions": [
                                {
                                    "prompt": (q.prompt_text or "")[:120],
                                    "type": q.question_type,
                                }
                                for q in sorted(
                                    sec.questions or [],
                                    key=lambda x: x.order_index,
                                )[:12]
                            ],
                        }
                        for sec in sections[:16]
                    ],
                }
                called.add(req.tool)
                trace.append({"tool": req.tool, "ok": True, "step": step_n})
                return
            if req.tool == "list_saved_views":
                rows = await SavedAnalysisRepository(session).list_for_survey(
                    survey_id=survey_id
                )
                views = [
                    {
                        "id": str(row.id),
                        "name": row.name,
                        "filter_count": len(row.filters or []),
                    }
                    for row in rows[:12]
                ]
                obs["saved_views"] = views
                called.add(req.tool)
                trace.append(
                    {
                        "tool": req.tool,
                        "ok": True,
                        "count": len(views),
                        "step": step_n,
                    }
                )
                return
            if req.tool == "get_analytics_summary":
                await _dispatch_shared_analytics(
                    session=session,
                    user_id=user_id,
                    survey_id=survey_id,
                    obs=obs,
                    trace=trace,
                    called=called,
                    step_n=step_n,
                    user=user,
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
        max_steps=steps,
        observations=observations,
        tool_trace=tool_trace,
        decide_step=decide_step,
        dispatch_tool=dispatch_tool,
        surface="report_generate",
    ):
        if event == "done":
            assert isinstance(payload, AgentLoopResult)
            if payload.run is not None:
                await persist_agent_run(
                    session,
                    run=payload.run,
                    user_id=user_id,
                    extra_meta={"survey_id": str(survey_id)},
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


async def iter_chat_tools(
    *,
    session: AsyncSession,
    survey_id: UUID,
    question: str,
    sections: list[dict[str, Any]],
    snapshot: dict[str, Any],
    history: list[dict[str, Any]] | None,
    user_id: UUID | None,
    user: Any | None,
    max_steps: int | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    called: set[tuple[str, str]] = set()
    steps = _MAX_TOOL_STEPS if max_steps is None else max(0, int(max_steps))

    async def decide_step(
        step_n: int,
        remaining: int,
        obs: dict[str, Any],
        trace: list[dict[str, Any]],
    ) -> AgentStepDecision:
        call = await call_structured(
            feature="report_chat_agent_step",
            system=report_agent_v1.SYSTEM_CHAT_STEP.strip(),
            user=report_agent_v1.build_chat_step_user_prompt(
                question=question,
                sections=sections,
                snapshot=snapshot,
                history=history,
                observations=obs,
                tool_trace=trace,
                remaining_tool_steps=remaining,
            ),
            schema=report_agent_v1.ReportChatAgentStepOutput,
            user_id=user_id,
            session=session,
            input_meta={
                "survey_id": str(survey_id),
                "step": step_n,
                "mode": "report_chat",
            },
        )
        step = call.value
        assert isinstance(step, report_agent_v1.ReportChatAgentStepOutput)
        return _chat_step_decision(step)

    async def dispatch_tool(
        req: AgentToolRequest,
        step_n: int,
        obs: dict[str, Any],
        trace: list[dict[str, Any]],
    ) -> None:
        try:
            if req.tool == "lookup_metrics":
                query = (req.args.get("query") or question or "").strip().lower()
                key = ("lookup_metrics", query[:80])
                if key in called:
                    trace.append(
                        {
                            "tool": req.tool,
                            "ok": False,
                            "error": "duplicate tool call",
                            "step": step_n,
                        }
                    )
                    return
                metrics = [
                    m
                    for m in (snapshot.get("metrics") or [])
                    if isinstance(m, dict)
                ]
                matched = []
                for m in metrics:
                    blob = " ".join(
                        str(m.get(k) or "")
                        for k in ("key", "label", "question_prompt", "name")
                    ).lower()
                    if not query or query in blob:
                        matched.append(m)
                matched = matched[:16] if query else metrics[:16]
                obs["looked_up_metrics"] = matched
                called.add(key)
                trace.append(
                    {
                        "tool": req.tool,
                        "ok": True,
                        "count": len(matched),
                        "query": query[:120],
                        "step": step_n,
                    }
                )
                return
            if req.tool == "get_report_section":
                section_id = str(req.args.get("section_id") or "").strip()
                key = ("get_report_section", section_id)
                if not section_id:
                    trace.append(
                        {
                            "tool": req.tool,
                            "ok": False,
                            "error": "section_id required",
                            "step": step_n,
                        }
                    )
                    return
                if key in called:
                    trace.append(
                        {
                            "tool": req.tool,
                            "ok": False,
                            "error": "duplicate tool call",
                            "step": step_n,
                        }
                    )
                    return
                found = None
                for sec in sections:
                    if isinstance(sec, dict) and str(sec.get("id") or "") == section_id:
                        found = sec
                        break
                if found is None:
                    trace.append(
                        {
                            "tool": req.tool,
                            "section_id": section_id,
                            "ok": False,
                            "error": "section not found",
                            "step": step_n,
                        }
                    )
                    return
                content = str(found.get("content") or "")
                obs.setdefault("report_sections", []).append(
                    {
                        "id": section_id,
                        "title": found.get("title"),
                        "content": content[:1200],
                    }
                )
                called.add(key)
                trace.append(
                    {
                        "tool": req.tool,
                        "section_id": section_id,
                        "ok": True,
                        "step": step_n,
                    }
                )
                return
            if req.tool == "get_analytics_summary":
                simple_key = "get_analytics_summary"
                called_simple = {t for t, _ in called}
                if simple_key in called_simple:
                    trace.append(
                        {
                            "tool": req.tool,
                            "ok": False,
                            "error": "duplicate tool call",
                            "step": step_n,
                        }
                    )
                    return
                fake_called: set[str] = set(called_simple)
                await _dispatch_shared_analytics(
                    session=session,
                    user_id=user_id,
                    survey_id=survey_id,
                    obs=obs,
                    trace=trace,
                    called=fake_called,
                    step_n=step_n,
                    user=user,
                )
                if simple_key in fake_called:
                    called.add((simple_key, ""))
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
        max_steps=steps,
        observations=observations,
        tool_trace=tool_trace,
        decide_step=decide_step,
        dispatch_tool=dispatch_tool,
        surface="report_chat",
    ):
        if event == "done":
            assert isinstance(payload, AgentLoopResult)
            if payload.run is not None:
                await persist_agent_run(
                    session,
                    run=payload.run,
                    user_id=user_id,
                    extra_meta={"survey_id": str(survey_id)},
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


async def iter_generate_report(
    *,
    survey_title: str,
    audience: str,
    snapshot: dict[str, Any],
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    content_language: str | None = None,
    survey_id: UUID | None = None,
    user: Any | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    lang = content_language or snapshot.get("content_language") or "en"
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    sid = survey_id
    if sid is None and snapshot.get("survey_id"):
        try:
            sid = UUID(str(snapshot["survey_id"]))
        except ValueError:
            sid = None
    if session is not None and sid is not None:
        async for event, payload in iter_generate_tools(
            session=session,
            survey_id=sid,
            survey_title=survey_title,
            audience=audience,
            snapshot=snapshot,
            user_id=user_id,
            user=user,
            max_steps=_generate_max_steps(snapshot),
        ):
            if event == "done" and isinstance(payload, dict):
                observations = payload.get("observations") or {}
                tool_trace = payload.get("tool_trace") or []
            else:
                yield (event, payload)

    yield ("status", {"stage": "generating"})
    system = with_content_language(report_v1.SYSTEM, lang)
    user_prompt = report_v1.user_prompt_report(
        survey_title=survey_title,
        audience=audience,
        snapshot=snapshot,
    ) + report_agent_v1.observations_block(observations)

    result = await call_structured(
        feature="report",
        system=system,
        user=user_prompt,
        schema=ReportGenerationOutput,
        user_id=user_id,
        session=session,
        input_meta={
            "survey_id": snapshot.get("survey_id"),
            "survey_version_id": snapshot.get("survey_version_id"),
            "response_count": snapshot.get("response_count"),
            "audience": audience,
            "content_language": lang,
            "tool_trace": tool_trace,
        },
    )
    yield ("result", replace(result, tool_trace=tool_trace))


async def generate_report(
    *,
    survey_title: str,
    audience: str,
    snapshot: dict[str, Any],
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    content_language: str | None = None,
    survey_id: UUID | None = None,
    user: Any | None = None,
) -> StructuredCallResult:
    result: StructuredCallResult | None = None
    async for event, payload in iter_generate_report(
        survey_title=survey_title,
        audience=audience,
        snapshot=snapshot,
        user_id=user_id,
        session=session,
        content_language=content_language,
        survey_id=survey_id,
        user=user,
    ):
        if event == "result":
            assert isinstance(payload, StructuredCallResult)
            result = payload
    if result is None:
        raise RuntimeError("Report generate produced no result")
    return result


async def iter_answer_report_chat(
    *,
    question: str,
    sections: list[dict[str, Any]],
    snapshot: dict[str, Any],
    history: list[dict[str, Any]] | None = None,
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    ui_locale: str | None = None,
    survey_id: UUID | None = None,
    user: Any | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    locale = normalize_locale(ui_locale)
    observations: dict[str, Any] = {}
    tool_trace: list[dict[str, Any]] = []
    sid = survey_id
    if sid is None and snapshot.get("survey_id"):
        try:
            sid = UUID(str(snapshot["survey_id"]))
        except ValueError:
            sid = None
    if session is not None and sid is not None:
        async for event, payload in iter_chat_tools(
            session=session,
            survey_id=sid,
            question=question,
            sections=sections,
            snapshot=snapshot,
            history=history,
            user_id=user_id,
            user=user,
            max_steps=_chat_max_steps(question),
        ):
            if event == "done" and isinstance(payload, dict):
                observations = payload.get("observations") or {}
                tool_trace = payload.get("tool_trace") or []
            else:
                yield (event, payload)

    yield ("status", {"stage": "answering"})
    system = with_content_language(chat_v1.SYSTEM, locale)
    user_prompt = chat_v1.user_prompt_chat(
        question=question,
        sections=sections,
        snapshot=snapshot,
        history=history,
    ) + report_agent_v1.observations_block(observations)

    result = await call_structured(
        feature="report_chat",
        system=system,
        user=user_prompt,
        schema=ReportChatOutput,
        user_id=user_id,
        session=session,
        input_meta={
            "survey_id": snapshot.get("survey_id"),
            "question_chars": len(question),
            "history_turns": len(history or []),
            "ui_locale": locale,
            "tool_trace": tool_trace,
        },
    )
    yield ("result", replace(result, tool_trace=tool_trace))


async def answer_report_chat(
    *,
    question: str,
    sections: list[dict[str, Any]],
    snapshot: dict[str, Any],
    history: list[dict[str, Any]] | None = None,
    user_id: UUID | None = None,
    session: AsyncSession | None = None,
    ui_locale: str | None = None,
    survey_id: UUID | None = None,
    user: Any | None = None,
) -> StructuredCallResult:
    result: StructuredCallResult | None = None
    async for event, payload in iter_answer_report_chat(
        question=question,
        sections=sections,
        snapshot=snapshot,
        history=history,
        user_id=user_id,
        session=session,
        ui_locale=ui_locale,
        survey_id=survey_id,
        user=user,
    ):
        if event == "result":
            assert isinstance(payload, StructuredCallResult)
            result = payload
    if result is None:
        raise RuntimeError("Report chat produced no result")
    return result
