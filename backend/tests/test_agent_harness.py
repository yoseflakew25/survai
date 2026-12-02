"""Shared structured agent harness + builder/report agent wiring."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.ai.client import StructuredCallResult
from app.ai.harness import (
    AgentLoopResult,
    AgentStepDecision,
    AgentToolRequest,
    iter_tool_loop,
)
from app.ai.prompts.builder_agent_v1 import BuilderAgentStepOutput
from app.ai.prompts.report_agent_v1 import ReportChatAgentStepOutput
from app.ai.schemas import (
    DraftQuestion,
    DraftSection,
    ReportChatOutput,
    ReportGenerationOutput,
    SurveyDraftOutput,
)
from app.ai.services import builder as builder_ai
from app.ai.services import report as report_ai


def _statement(text: str = "Paragraph of grounded prose.") -> dict:
    return {"text": text, "metric_ref": ""}


def _section(heading: str = "Section") -> dict:
    return {
        "heading": heading,
        "statements": [_statement(), _statement()],
    }


def _full_report() -> ReportGenerationOutput:
    section = _section()
    return ReportGenerationOutput.model_validate(
        {
            "executive_summary": section,
            "methodology": section,
            "respondent_profile": section,
            "key_findings": section,
            "detailed_analysis": section,
            "cross_cutting_insights": section,
            "limitations": section,
            "recommendations": section,
            "implications_and_next_steps": section,
            "conclusion": section,
        }
    )


@pytest.mark.asyncio
async def test_iter_tool_loop_finish_immediately() -> None:
    async def decide(_n, _rem, _obs, _trace):
        return AgentStepDecision(finish=True)

    async def dispatch(_req, _n, _obs, _trace):
        raise AssertionError("dispatch should not run")

    events = []
    async for event, payload in iter_tool_loop(
        max_steps=3,
        observations={"seed": 1},
        tool_trace=[],
        decide_step=decide,
        dispatch_tool=dispatch,
    ):
        events.append((event, payload))

    assert events[0][0] == "status"
    assert events[0][1]["stage"] == "planning"
    assert events[-1][0] == "done"
    result = events[-1][1]
    assert isinstance(result, AgentLoopResult)
    assert result.observations == {"seed": 1}
    assert result.tool_trace == []


@pytest.mark.asyncio
async def test_iter_tool_loop_runs_tool_then_finishes() -> None:
    calls = {"n": 0}

    async def decide(_n, _rem, _obs, _trace):
        calls["n"] += 1
        if calls["n"] == 1:
            return AgentStepDecision(
                finish=False,
                tool=AgentToolRequest(tool="demo", args={"x": 1}),
            )
        return AgentStepDecision(finish=True)

    async def dispatch(req, step_n, obs, trace):
        obs["demo"] = req.args
        trace.append({"tool": req.tool, "ok": True, "step": step_n})

    statuses = []
    result = None
    async for event, payload in iter_tool_loop(
        max_steps=3,
        observations={},
        tool_trace=[],
        decide_step=decide,
        dispatch_tool=dispatch,
    ):
        if event == "status":
            statuses.append(payload)
        else:
            result = payload

    assert any(s.get("stage") == "tools" and s.get("tool") == "demo" for s in statuses)
    assert isinstance(result, AgentLoopResult)
    assert result.observations["demo"] == {"x": 1}
    assert result.tool_trace[0]["ok"] is True


@pytest.mark.asyncio
async def test_iter_tool_loop_max_steps_zero() -> None:
    async def decide(_n, _rem, _obs, _trace):
        raise AssertionError("no decide")

    async def dispatch(_req, _n, _obs, _trace):
        raise AssertionError("no dispatch")

    events = []
    async for event, payload in iter_tool_loop(
        max_steps=0,
        decide_step=decide,
        dispatch_tool=dispatch,
    ):
        events.append((event, payload))
    assert len(events) == 1
    assert events[0][0] == "done"


@pytest.mark.asyncio
async def test_builder_generate_without_org_skips_agent(monkeypatch) -> None:
    async def fake_structured(**kwargs):
        assert kwargs["feature"] == "builder"
        return StructuredCallResult(
            value=SurveyDraftOutput(
                sections=[
                    DraftSection(
                        title="Demographics",
                        questions=[
                            DraftQuestion(
                                prompt_text="Age?",
                                type="number",
                                options=[],
                                is_required=False,
                                help_text="",
                            )
                        ],
                    )
                ],
                notes="",
            ),
            model="m",
            prompt_version="v",
            request_id="r",
            latency_ms=1,
        )

    monkeypatch.setattr(builder_ai, "call_structured", fake_structured)
    result = await builder_ai.generate_survey_draft(
        plan={"research_goal": "Test", "content_language": "en"},
        user_id=None,
        session=None,
        organization_id=None,
    )
    assert result.tool_trace == []
    assert len(result.value.sections) == 1


@pytest.mark.asyncio
async def test_builder_generate_agent_finish_then_draft(monkeypatch) -> None:
    features: list[str] = []

    async def fake_structured(**kwargs):
        feature = kwargs["feature"]
        features.append(feature)
        if feature == "builder_agent_step":
            return SimpleNamespace(
                value=BuilderAgentStepOutput(action="finish", rationale="enough")
            )
        return StructuredCallResult(
            value=SurveyDraftOutput(
                sections=[
                    DraftSection(
                        title="Access",
                        questions=[
                            DraftQuestion(
                                prompt_text="Water source?",
                                type="short_text",
                            )
                        ],
                    )
                ],
            ),
            model="m",
            prompt_version="v",
            request_id="r",
            latency_ms=2,
        )

    monkeypatch.setattr(builder_ai, "call_structured", fake_structured)

    # Fake session/org to enter the agent loop; tools never run because finish.
    session = object()
    result = await builder_ai.generate_survey_draft(
        plan={"research_goal": "Water access", "content_language": "en"},
        user_id=uuid4_safe(),
        session=session,  # type: ignore[arg-type]
        organization_id=uuid4_safe(),
    )
    assert features == ["builder_agent_step", "builder"]
    assert result.tool_trace == []
    assert result.value.sections[0].title == "Access"


def uuid4_safe():
    from uuid import uuid4

    return uuid4()


@pytest.mark.asyncio
async def test_report_generate_without_session(monkeypatch) -> None:
    async def fake_structured(**kwargs):
        assert kwargs["feature"] == "report"
        return StructuredCallResult(
            value=_full_report(),
            model="m",
            prompt_version="v",
            request_id="r",
            latency_ms=1,
        )

    monkeypatch.setattr(report_ai, "call_structured", fake_structured)
    result = await report_ai.generate_report(
        survey_title="S",
        audience="internal",
        snapshot={"metrics": [], "response_count": 1},
        session=None,
    )
    assert result.tool_trace == []


@pytest.mark.asyncio
async def test_report_chat_without_session(monkeypatch) -> None:
    async def fake_structured(**kwargs):
        assert kwargs["feature"] == "report_chat"
        return StructuredCallResult(
            value=ReportChatOutput(
                answer="Grounded reply.",
                confidence="partial",
                metric_refs=[],
            ),
            model="m",
            prompt_version="v",
            request_id="r",
            latency_ms=1,
        )

    monkeypatch.setattr(report_ai, "call_structured", fake_structured)
    result = await report_ai.answer_report_chat(
        question="What?",
        sections=[{"id": "key_findings", "title": "Findings", "content": "x"}],
        snapshot={"metrics": []},
        session=None,
    )
    assert result.value.answer == "Grounded reply."
    assert result.tool_trace == []


@pytest.mark.asyncio
async def test_report_chat_agent_finish(monkeypatch) -> None:
    features: list[str] = []

    async def fake_structured(**kwargs):
        feature = kwargs["feature"]
        features.append(feature)
        if feature == "report_chat_agent_step":
            return SimpleNamespace(
                value=ReportChatAgentStepOutput(
                    action="finish", rationale="enough"
                )
            )
        return StructuredCallResult(
            value=ReportChatOutput(answer="Ok", confidence="partial"),
            model="m",
            prompt_version="v",
            request_id="r",
            latency_ms=1,
        )

    monkeypatch.setattr(report_ai, "call_structured", fake_structured)
    result = await report_ai.answer_report_chat(
        question="Summarize",
        sections=[{"id": "key_findings", "content": "Hi"}],
        snapshot={"survey_id": str(uuid4_safe()), "metrics": []},
        session=object(),  # type: ignore[arg-type]
        survey_id=uuid4_safe(),
    )
    assert features == ["report_chat_agent_step", "report_chat"]
    assert result.value.answer == "Ok"
