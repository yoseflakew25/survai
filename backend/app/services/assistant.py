"""Org assistant — threads + RAG retrieve + light structured tool-loop agent."""

from __future__ import annotations

import logging
import re
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.agent_run import persist_agent_run
from app.ai.client import call_structured, iter_stream_structured
from app.ai.harness import (
    AgentLoopResult,
    AgentStepDecision,
    AgentToolRequest,
    iter_tool_loop,
)
from app.ai.prompts import assistant_v1
from app.ai.prompts.assistant_v1 import (
    AssistantAgentStepOutput,
    AssistantAnswerOutput,
)
from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.i18n import content_language_instruction, normalize_locale
from app.core.rbac import require_org_editor
from app.models.assistant import (
    AssistantMessage,
    AssistantMessageRole,
    AssistantThread,
)
from app.models.user import User
from app.repositories.assistant import (
    AssistantMessageRepository,
    AssistantThreadRepository,
)
from app.repositories.organization import OrganizationRepository
from app.repositories.report import ReportRepository, SavedAnalysisRepository
from app.repositories.survey import SurveyRepository
from app.schemas.assistant import (
    AssistantMessageListResponse,
    AssistantMessagePublic,
    AssistantSendResponse,
    AssistantThreadListResponse,
    AssistantThreadPublic,
    AssistantThreadUpdate,
    KnowledgeReindexResponse,
)
from app.services.analytics import AnalyticsService
from app.services.cso_profile_knowledge import organization_context_payload
from app.services.knowledge_index import KnowledgeIndexService

logger = logging.getLogger(__name__)

_TITLE_MAX = 80
_MAX_TOOL_STEPS = 3
_TOOL_ANALYTICS = "get_survey_analytics_summary"
_TOOL_SAVED_VIEWS = "list_saved_views"
_TOOL_REPORT = "get_report"


def _assistant_step_decision(step: AssistantAgentStepOutput) -> AgentStepDecision:
    if step.action == "answer":
        return AgentStepDecision(finish=True)
    if step.tool is None:
        return AgentStepDecision(finish=False, tool=None)
    return AgentStepDecision(
        finish=False,
        tool=AgentToolRequest(
            tool=step.tool,
            args={
                "survey_id": step.survey_id,
                "report_id": step.report_id,
            },
            rationale=step.rationale,
        ),
    )


def _require_org(user: User) -> UUID:
    if user.organization_id is None:
        raise ForbiddenError("Organization account required")
    return user.organization_id


def _thread_public(row: AssistantThread) -> AssistantThreadPublic:
    return AssistantThreadPublic.model_validate(row)


def _message_public(row: AssistantMessage) -> AssistantMessagePublic:
    return AssistantMessagePublic(
        id=row.id,
        role=row.role,  # type: ignore[arg-type]
        content=row.content,
        citations=row.citations if isinstance(row.citations, list) else None,
        tool_trace=row.tool_trace,
        created_at=row.created_at,
    )


def _title_from_question(question: str) -> str:
    cleaned = re.sub(r"\s+", " ", question.strip())
    if len(cleaned) <= _TITLE_MAX:
        return cleaned or "New chat"
    return cleaned[: _TITLE_MAX - 1].rstrip() + "…"


class AssistantService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.threads = AssistantThreadRepository(session)
        self.messages = AssistantMessageRepository(session)
        self.surveys = SurveyRepository(session)
        self.reports = ReportRepository(session)
        self.saved = SavedAnalysisRepository(session)
        self.analytics = AnalyticsService(session)
        self.knowledge = KnowledgeIndexService(session)

    async def list_threads(self, *, user: User) -> AssistantThreadListResponse:
        org_id = _require_org(user)
        rows = await self.threads.list_for_user(
            user_id=user.id, organization_id=org_id
        )
        return AssistantThreadListResponse(
            threads=[_thread_public(r) for r in rows],
            total=len(rows),
        )

    async def create_thread(
        self, *, user: User, title: str | None = None
    ) -> AssistantThreadPublic:
        org_id = _require_org(user)
        row = AssistantThread(
            organization_id=org_id,
            user_id=user.id,
            title=(title or "New chat").strip()[:255] or "New chat",
        )
        self.session.add(row)
        await self.session.commit()
        await self.session.refresh(row)
        return _thread_public(row)

    async def get_thread(
        self, *, user: User, thread_id: UUID
    ) -> AssistantThreadPublic:
        org_id = _require_org(user)
        row = await self.threads.get_for_user(
            thread_id=thread_id, user_id=user.id, organization_id=org_id
        )
        if row is None:
            raise NotFoundError("Thread not found")
        return _thread_public(row)

    async def update_thread(
        self, *, user: User, thread_id: UUID, body: AssistantThreadUpdate
    ) -> AssistantThreadPublic:
        org_id = _require_org(user)
        row = await self.threads.get_for_user(
            thread_id=thread_id, user_id=user.id, organization_id=org_id
        )
        if row is None:
            raise NotFoundError("Thread not found")
        row.title = body.title.strip()[:255]
        row.updated_at = datetime.now(UTC)
        await self.session.commit()
        await self.session.refresh(row)
        return _thread_public(row)

    async def delete_thread(self, *, user: User, thread_id: UUID) -> None:
        org_id = _require_org(user)
        row = await self.threads.get_for_user(
            thread_id=thread_id, user_id=user.id, organization_id=org_id
        )
        if row is None:
            raise NotFoundError("Thread not found")
        await self.session.delete(row)
        await self.session.commit()

    async def list_messages(
        self, *, user: User, thread_id: UUID
    ) -> AssistantMessageListResponse:
        org_id = _require_org(user)
        thread = await self.threads.get_for_user(
            thread_id=thread_id, user_id=user.id, organization_id=org_id
        )
        if thread is None:
            raise NotFoundError("Thread not found")
        rows = await self.messages.list_for_thread(thread_id=thread.id)
        return AssistantMessageListResponse(
            messages=[_message_public(m) for m in rows]
        )

    async def send_message(
        self, *, user: User, thread_id: UUID, content: str
    ) -> AssistantSendResponse:
        result: AssistantSendResponse | None = None
        async for event, payload in self.iter_send_message(
            user=user, thread_id=thread_id, content=content, stream_deltas=False
        ):
            if event == "done":
                assert isinstance(payload, AssistantSendResponse)
                result = payload
        if result is None:
            raise BadRequestError("Assistant could not complete the reply")
        return result

    async def iter_send_message(
        self,
        *,
        user: User,
        thread_id: UUID,
        content: str,
        stream_deltas: bool = True,
    ) -> AsyncIterator[tuple[str, Any]]:
        """Yield (event, payload) for SSE or a single done event for JSON send.

        Events: status → optional delta chunks → done (AssistantSendResponse).
        Structured Gemini calls stay non-streaming; deltas are progressive UI only.
        """
        org_id = _require_org(user)
        from app.core.feature_flags import assert_org_flag

        await assert_org_flag(
            self.session, organization_id=org_id, key="ai_assistant"
        )
        question = content.strip()
        if not question:
            raise BadRequestError("Message cannot be empty")

        thread = await self.threads.get_for_user(
            thread_id=thread_id, user_id=user.id, organization_id=org_id
        )
        if thread is None:
            raise NotFoundError("Thread not found")

        yield ("status", {"stage": "saving"})

        prior = await self.messages.list_for_thread(thread_id=thread.id)
        if not prior and thread.title == "New chat":
            thread.title = _title_from_question(question)

        user_msg = AssistantMessage(
            thread_id=thread.id,
            role=AssistantMessageRole.user.value,
            content=question,
        )
        self.session.add(user_msg)
        await self.session.flush()

        history = [
            {"role": m.role, "content": m.content[:400]}
            for m in prior[-6:]
        ]

        org_row = await OrganizationRepository(self.session).get_by_id(org_id)
        organization_profile = organization_context_payload(org_row)

        yield ("status", {"stage": "retrieving"})
        retrieved = await self.knowledge.retrieve(
            organization_id=org_id, query=question, top_k=8
        )
        chunk_payload = [
            {
                "id": str(chunk.id),
                "source_type": chunk.source_type,
                "source_id": str(chunk.source_id),
                "survey_id": str(chunk.survey_id) if chunk.survey_id else None,
                "title": chunk.title,
                # Org profile chunks are denser knowledge — keep more of the body.
                "body": chunk.body[
                    :3500 if chunk.source_type == "cso_profile" else 1200
                ],
                "score": round(score, 4),
            }
            for chunk, score in retrieved
        ]

        surveys = await self.surveys.list_for_org(
            organization_id=org_id,
            require_plan=False,
            with_tree=False,
            limit=100,
        )
        counts = await self.surveys.completed_response_counts(
            survey_ids=[s.id for s in surveys]
        )
        catalog = [
            {
                "id": str(s.id),
                "title": s.title,
                "status": s.status,
                "responses": counts.get(s.id, 0),
            }
            for s in surveys
        ]

        ui_locale = normalize_locale(getattr(user, "ui_locale", None))
        reply_lang = content_language_instruction(ui_locale)

        allowed_survey_ids = {
            s["id"] for s in catalog if isinstance(s.get("id"), str)
        }
        allowed_report_ids: set[str] = set()
        for chunk in chunk_payload:
            sid = chunk.get("survey_id")
            if isinstance(sid, str) and sid:
                allowed_survey_ids.add(sid)
            if chunk.get("source_type") == "report":
                rid = chunk.get("source_id")
                if isinstance(rid, str) and rid:
                    allowed_report_ids.add(rid)

        observations: dict[str, Any] = {
            "list_surveys": catalog,
            "analytics_summaries": [],
            "saved_views": [],
            "reports": [],
        }
        tool_trace: list[dict[str, Any]] = [
            {"tool": "list_surveys", "ok": True, "count": len(catalog)}
        ]
        called: set[tuple[str, str]] = set()

        async def decide_step(
            step_n: int,
            remaining: int,
            obs: dict[str, Any],
            trace: list[dict[str, Any]],
        ) -> AgentStepDecision:
            try:
                step_call = await call_structured(
                    feature="assistant_agent_step",
                    system=(
                        f"{assistant_v1.SYSTEM_AGENT_STEP.strip()}\n\n"
                        f"User UI locale guidance (for rationale phrasing):\n{reply_lang}"
                    ),
                    user=assistant_v1.build_agent_step_user_prompt(
                        question=question,
                        chunks=chunk_payload,
                        surveys=catalog,
                        history=history,
                        observations=obs,
                        tool_trace=trace,
                        allowed_ids={
                            "survey_ids": sorted(allowed_survey_ids),
                            "report_ids": sorted(allowed_report_ids),
                        },
                        remaining_tool_steps=remaining,
                        organization_profile=organization_profile,
                    ),
                    schema=AssistantAgentStepOutput,
                    user_id=user.id,
                    session=self.session,
                    input_meta={
                        "thread_id": str(thread.id),
                        "org_id": str(org_id),
                        "ui_locale": ui_locale,
                        "step": step_n,
                    },
                )
            except BadRequestError:
                logger.warning(
                    "assistant agent step failed; answering without more tools "
                    "thread_id=%s step=%s",
                    thread.id,
                    step_n,
                )
                return AgentStepDecision(finish=True)
            step = step_call.value
            assert isinstance(step, AssistantAgentStepOutput)
            return _assistant_step_decision(step)

        async def dispatch_tool(
            req: AgentToolRequest,
            step_n: int,
            obs: dict[str, Any],
            trace: list[dict[str, Any]],
        ) -> None:
            await self._dispatch_tool(
                user=user,
                org_id=org_id,
                tool=req.tool,
                survey_id=req.args.get("survey_id"),
                report_id=req.args.get("report_id"),
                allowed_survey_ids=allowed_survey_ids,
                allowed_report_ids=allowed_report_ids,
                observations=obs,
                tool_trace=trace,
                called=called,
                step_n=step_n,
            )

        loop_result: AgentLoopResult | None = None
        async for event, payload in iter_tool_loop(
            max_steps=_MAX_TOOL_STEPS,
            observations=observations,
            tool_trace=tool_trace,
            decide_step=decide_step,
            dispatch_tool=dispatch_tool,
            surface="assistant",
        ):
            if event == "done":
                assert isinstance(payload, AgentLoopResult)
                loop_result = payload
            else:
                yield (event, payload)
        assert loop_result is not None
        observations = loop_result.observations
        tool_trace = loop_result.tool_trace
        agent_run_id: str | None = None
        if loop_result.run is not None:
            agent_run_id = loop_result.run.run_id
            await persist_agent_run(
                self.session,
                run=loop_result.run,
                user_id=user.id,
                extra_meta={"thread_id": str(thread.id), "org_id": str(org_id)},
            )

        yield ("status", {"stage": "answering"})
        answer_system = (
            f"{assistant_v1.SYSTEM_ANSWER.strip()}\n\n"
            f"Reply language (UI locale):\n{reply_lang}\n"
            "Keep grounded numbers and metric keys locale-invariant. "
            "When quoting survey question text, keep the original content language."
        )
        answer_user = assistant_v1.build_answer_user_prompt(
            question=question,
            chunks=chunk_payload,
            tool_payload=observations,
            history=history,
            organization_profile=organization_profile,
        )
        answer_meta = {
            "thread_id": str(thread.id),
            "org_id": str(org_id),
            "ui_locale": ui_locale,
            "agent_run_id": agent_run_id,
        }

        answer: AssistantAnswerOutput | None = None
        if stream_deltas:
            async for kind, payload in iter_stream_structured(
                feature="assistant_answer",
                system=answer_system,
                user=answer_user,
                schema=AssistantAnswerOutput,
                stream_field="answer",
                user_id=user.id,
                session=self.session,
                input_meta=answer_meta,
            ):
                if kind == "delta":
                    text = payload if isinstance(payload, str) else str(payload)
                    if text:
                        yield ("delta", {"text": text})
                elif kind == "result":
                    value = getattr(payload, "value", None)
                    assert isinstance(value, AssistantAnswerOutput)
                    answer = value
        else:
            answer_call = await call_structured(
                feature="assistant_answer",
                system=answer_system,
                user=answer_user,
                schema=AssistantAnswerOutput,
                user_id=user.id,
                session=self.session,
                input_meta=answer_meta,
            )
            value = answer_call.value
            assert isinstance(value, AssistantAnswerOutput)
            answer = value

        assert answer is not None
        reply = (
            answer.answer.strip()
            or "I could not find enough grounded data to answer that."
        )

        # Soft ground digits against analytics metrics pulled by tools.
        from app.ai.reconciliation import ungrounded_numbers_in_text

        metrics_pool: list[dict[str, Any]] = []
        for obs in observations.get("analytics_summaries") or []:
            if not isinstance(obs, dict):
                continue
            if obs.get("response_count") is not None:
                metrics_pool.append(
                    {
                        "key": f"response_count_{obs.get('survey_id')}",
                        "value": obs["response_count"],
                        "unit": "count",
                    }
                )
            for m in obs.get("metrics") or []:
                if isinstance(m, dict) and "value" in m:
                    metrics_pool.append(m)
        if re.search(r"\d", reply) and metrics_pool:
            bad = ungrounded_numbers_in_text(reply, metrics_pool)
            if bad:
                reply = (
                    "I could not fully ground those numbers in the analytics "
                    "snapshot. Please ask about a specific metric from the "
                    "survey summary."
                )

        citations = self._build_citations(
            answer=answer, chunks=chunk_payload, tool_trace=tool_trace
        )
        assistant_msg = AssistantMessage(
            thread_id=thread.id,
            role=AssistantMessageRole.assistant.value,
            content=reply,
            citations=citations,
            tool_trace=tool_trace,
        )
        self.session.add(assistant_msg)
        thread.updated_at = datetime.now(UTC)
        await self.session.commit()

        rows = await self.messages.list_for_thread(thread_id=thread.id)
        await self.session.refresh(thread)
        yield (
            "done",
            AssistantSendResponse(
                thread=_thread_public(thread),
                messages=[_message_public(m) for m in rows],
            ),
        )

    async def reindex_org(self, *, user: User) -> KnowledgeReindexResponse:
        require_org_editor(user)
        org_id = _require_org(user)
        stats = await self.knowledge.reindex_organization(organization_id=org_id)
        return KnowledgeReindexResponse(**stats)

    async def _dispatch_tool(
        self,
        *,
        user: User,
        org_id: UUID,
        tool: str,
        survey_id: str | None,
        report_id: str | None,
        allowed_survey_ids: set[str],
        allowed_report_ids: set[str],
        observations: dict[str, Any],
        tool_trace: list[dict[str, Any]],
        called: set[tuple[str, str]],
        step_n: int,
    ) -> None:
        if tool == _TOOL_ANALYTICS:
            await self._tool_analytics_summary(
                user=user,
                org_id=org_id,
                survey_id=survey_id,
                allowed_survey_ids=allowed_survey_ids,
                observations=observations,
                tool_trace=tool_trace,
                called=called,
                step_n=step_n,
            )
            return
        if tool == _TOOL_SAVED_VIEWS:
            await self._tool_list_saved_views(
                org_id=org_id,
                survey_id=survey_id,
                allowed_survey_ids=allowed_survey_ids,
                observations=observations,
                tool_trace=tool_trace,
                called=called,
                step_n=step_n,
            )
            return
        if tool == _TOOL_REPORT:
            await self._tool_get_report(
                org_id=org_id,
                report_id=report_id,
                allowed_report_ids=allowed_report_ids,
                observations=observations,
                tool_trace=tool_trace,
                called=called,
                step_n=step_n,
            )
            return
        tool_trace.append(
            {
                "tool": tool,
                "ok": False,
                "error": "unknown tool",
                "step": step_n,
            }
        )

    @staticmethod
    def _parse_allowed_uuid(
        raw: str | None, *, allowed: set[str]
    ) -> UUID | None:
        if not raw:
            return None
        text = str(raw).strip()
        if text not in allowed:
            return None
        try:
            return UUID(text)
        except ValueError:
            return None

    async def _tool_analytics_summary(
        self,
        *,
        user: User,
        org_id: UUID,
        survey_id: str | None,
        allowed_survey_ids: set[str],
        observations: dict[str, Any],
        tool_trace: list[dict[str, Any]],
        called: set[tuple[str, str]],
        step_n: int,
    ) -> None:
        sid = self._parse_allowed_uuid(survey_id, allowed=allowed_survey_ids)
        if sid is None:
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": survey_id,
                    "ok": False,
                    "error": "survey_id missing or not allowlisted",
                    "step": step_n,
                }
            )
            return
        key = (_TOOL_ANALYTICS, str(sid))
        if key in called:
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "duplicate tool call",
                    "step": step_n,
                }
            )
            return
        if len(observations["analytics_summaries"]) >= 3:
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "analytics cap reached",
                    "step": step_n,
                }
            )
            return
        survey = await self.surveys.get_for_org_meta(
            survey_id=sid, organization_id=org_id
        )
        if survey is None:
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "survey not found",
                    "step": step_n,
                }
            )
            return
        try:
            summary = await self.analytics.summary(user=user, survey_id=sid)
            observations["analytics_summaries"].append(
                {
                    "survey_id": str(sid),
                    "title": survey.title,
                    "response_count": summary.response_count,
                    "completion_rate": summary.completion_rate,
                    "metrics": [
                        m.model_dump() for m in (summary.metrics or [])[:20]
                    ],
                }
            )
            called.add(key)
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": str(sid),
                    "ok": True,
                    "step": step_n,
                }
            )
        except Exception as exc:
            tool_trace.append(
                {
                    "tool": _TOOL_ANALYTICS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": str(exc)[:200],
                    "step": step_n,
                }
            )

    async def _tool_list_saved_views(
        self,
        *,
        org_id: UUID,
        survey_id: str | None,
        allowed_survey_ids: set[str],
        observations: dict[str, Any],
        tool_trace: list[dict[str, Any]],
        called: set[tuple[str, str]],
        step_n: int,
    ) -> None:
        sid = self._parse_allowed_uuid(survey_id, allowed=allowed_survey_ids)
        if sid is None:
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": survey_id,
                    "ok": False,
                    "error": "survey_id missing or not allowlisted",
                    "step": step_n,
                }
            )
            return
        key = (_TOOL_SAVED_VIEWS, str(sid))
        if key in called:
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "duplicate tool call",
                    "step": step_n,
                }
            )
            return
        if len(observations["saved_views"]) >= 3:
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "saved_views cap reached",
                    "step": step_n,
                }
            )
            return
        survey = await self.surveys.get_for_org_meta(
            survey_id=sid, organization_id=org_id
        )
        if survey is None:
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": "survey not found",
                    "step": step_n,
                }
            )
            return
        try:
            rows = await self.saved.list_for_survey(survey_id=sid)
            views = [
                {
                    "id": str(row.id),
                    "name": row.name,
                    "filter_count": len(row.filters or []),
                    "filters": list(row.filters or [])[:12],
                    "chart_config": row.chart_config
                    if isinstance(row.chart_config, dict)
                    else None,
                }
                for row in rows[:12]
            ]
            observations["saved_views"].append(
                {
                    "survey_id": str(sid),
                    "title": survey.title,
                    "views": views,
                }
            )
            called.add(key)
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": str(sid),
                    "ok": True,
                    "count": len(views),
                    "step": step_n,
                }
            )
        except Exception as exc:
            tool_trace.append(
                {
                    "tool": _TOOL_SAVED_VIEWS,
                    "survey_id": str(sid),
                    "ok": False,
                    "error": str(exc)[:200],
                    "step": step_n,
                }
            )

    async def _tool_get_report(
        self,
        *,
        org_id: UUID,
        report_id: str | None,
        allowed_report_ids: set[str],
        observations: dict[str, Any],
        tool_trace: list[dict[str, Any]],
        called: set[tuple[str, str]],
        step_n: int,
    ) -> None:
        rid = self._parse_allowed_uuid(report_id, allowed=allowed_report_ids)
        if rid is None:
            tool_trace.append(
                {
                    "tool": _TOOL_REPORT,
                    "report_id": report_id,
                    "ok": False,
                    "error": "report_id missing or not allowlisted",
                    "step": step_n,
                }
            )
            return
        key = (_TOOL_REPORT, str(rid))
        if key in called:
            tool_trace.append(
                {
                    "tool": _TOOL_REPORT,
                    "report_id": str(rid),
                    "ok": False,
                    "error": "duplicate tool call",
                    "step": step_n,
                }
            )
            return
        if len(observations["reports"]) >= 3:
            tool_trace.append(
                {
                    "tool": _TOOL_REPORT,
                    "report_id": str(rid),
                    "ok": False,
                    "error": "reports cap reached",
                    "step": step_n,
                }
            )
            return
        report = await self.reports.get_for_org(
            report_id=rid, organization_id=org_id
        )
        if report is None:
            tool_trace.append(
                {
                    "tool": _TOOL_REPORT,
                    "report_id": str(rid),
                    "ok": False,
                    "error": "report not found",
                    "step": step_n,
                }
            )
            return
        snap = (
            report.metrics_snapshot
            if isinstance(report.metrics_snapshot, dict)
            else {}
        )
        sections = []
        for sec in (report.sections or [])[:8]:
            if not isinstance(sec, dict):
                continue
            content = str(sec.get("content") or "")
            sections.append(
                {
                    "id": sec.get("id"),
                    "title": sec.get("title"),
                    "content": content[:500],
                }
            )
        observations["reports"].append(
            {
                "report_id": str(report.id),
                "survey_id": str(report.survey_id),
                "title": report.title,
                "sections": sections,
                "snapshot_response_count": snap.get("response_count"),
                "snapshot_metrics": (snap.get("metrics") or [])[:16],
            }
        )
        called.add(key)
        tool_trace.append(
            {
                "tool": _TOOL_REPORT,
                "report_id": str(report.id),
                "ok": True,
                "step": step_n,
            }
        )

    @staticmethod
    def _build_citations(
        *,
        answer: AssistantAnswerOutput,
        chunks: list[dict[str, Any]],
        tool_trace: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        by_id = {c["id"]: c for c in chunks}
        out: list[dict[str, Any]] = []
        for cid in answer.citation_chunk_ids:
            chunk = by_id.get(str(cid))
            if chunk is None:
                continue
            href = None
            if chunk.get("source_type") == "cso_profile":
                href = "/dashboard/profile"
            elif chunk.get("survey_id"):
                if chunk.get("source_type") == "report":
                    href = f"/dashboard/surveys/{chunk['survey_id']}/reports"
                elif chunk.get("source_type") == "review":
                    href = f"/dashboard/surveys/{chunk['survey_id']}/review"
                else:
                    href = f"/dashboard/surveys/{chunk['survey_id']}/plan"
            out.append(
                {
                    "chunk_id": chunk["id"],
                    "source_type": chunk["source_type"],
                    "source_id": chunk["source_id"],
                    "survey_id": chunk.get("survey_id"),
                    "title": chunk["title"],
                    "href": href,
                }
            )
        if not out and chunks:
            # Fallback: top retrieved chunk
            top = chunks[0]
            out.append(
                {
                    "chunk_id": top["id"],
                    "source_type": top["source_type"],
                    "source_id": top["source_id"],
                    "survey_id": top.get("survey_id"),
                    "title": top["title"],
                    "href": (
                        f"/dashboard/surveys/{top['survey_id']}/plan"
                        if top.get("survey_id")
                        else None
                    ),
                }
            )
        if answer.metric_refs:
            out.append(
                {
                    "chunk_id": None,
                    "source_type": "metrics",
                    "title": "Metrics",
                    "metric_refs": list(answer.metric_refs)[:12],
                    "tools": [t.get("tool") for t in tool_trace if t.get("ok")],
                }
            )
        return out
