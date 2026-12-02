"""Golden-set evals for light-agent step schemas (Nova coercion class).

These catch the failure mode where Bedrock/Nova puts the tool name in
`action` instead of `call_tool` / `finish` / `answer`.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.ai.agent_run import log_agent_run, persist_agent_run
from app.ai.harness import (
    AgentLoopResult,
    AgentRun,
    AgentStepDecision,
    AgentToolRequest,
    iter_tool_loop,
)
from app.ai.prompts.assistant_v1 import AssistantAgentStepOutput
from app.ai.prompts.builder_agent_v1 import BuilderAgentStepOutput
from app.ai.prompts.report_agent_v1 import (
    ReportChatAgentStepOutput,
    ReportGenerateAgentStepOutput,
)
from app.ai.services import builder as builder_ai
from app.ai.services import report as report_ai
from app.services.assistant import _assistant_step_decision

_FIXTURE = Path(__file__).parent / "fixtures" / "agent_step_golden.json"


def _cases(surface: str) -> list[dict]:
    data = json.loads(_FIXTURE.read_text())
    return data[surface]


def _assert_expect(step, expect: dict, *, finish: bool) -> None:
    assert step.action == expect["action"]
    assert step.tool == expect["tool"]
    assert finish is expect["finish"]


@pytest.mark.parametrize("case", _cases("assistant"), ids=lambda c: c["id"])
def test_golden_assistant_step(case: dict) -> None:
    step = AssistantAgentStepOutput.model_validate(case["raw"])
    decision = _assistant_step_decision(step)
    _assert_expect(step, case["expect"], finish=decision.finish)
    if not decision.finish:
        assert decision.tool is not None
        assert decision.tool.tool == case["expect"]["tool"]


@pytest.mark.parametrize("case", _cases("builder"), ids=lambda c: c["id"])
def test_golden_builder_step(case: dict) -> None:
    step = BuilderAgentStepOutput.model_validate(case["raw"])
    decision = builder_ai._step_decision(step)
    _assert_expect(step, case["expect"], finish=decision.finish)


@pytest.mark.parametrize("case", _cases("report_generate"), ids=lambda c: c["id"])
def test_golden_report_generate_step(case: dict) -> None:
    step = ReportGenerateAgentStepOutput.model_validate(case["raw"])
    decision = report_ai._generate_step_decision(step)
    _assert_expect(step, case["expect"], finish=decision.finish)


@pytest.mark.parametrize("case", _cases("report_chat"), ids=lambda c: c["id"])
def test_golden_report_chat_step(case: dict) -> None:
    step = ReportChatAgentStepOutput.model_validate(case["raw"])
    decision = report_ai._chat_step_decision(step)
    _assert_expect(step, case["expect"], finish=decision.finish)


@pytest.mark.asyncio
async def test_agent_run_summary_on_tool_loop() -> None:
    calls = {"n": 0}

    async def decide(_n, _rem, _obs, _trace):
        calls["n"] += 1
        if calls["n"] == 1:
            return AgentStepDecision(
                finish=False,
                tool=AgentToolRequest(tool="demo"),
            )
        return AgentStepDecision(finish=True)

    async def dispatch(req, step_n, obs, trace):
        obs["hit"] = True
        trace.append({"tool": req.tool, "ok": True, "step": step_n})

    result = None
    async for event, payload in iter_tool_loop(
        max_steps=3,
        observations={},
        tool_trace=[],
        decide_step=decide,
        dispatch_tool=dispatch,
        surface="eval_demo",
        run_id="run-eval-1",
    ):
        if event == "done":
            result = payload

    assert isinstance(result, AgentLoopResult)
    assert result.run is not None
    assert result.run.run_id == "run-eval-1"
    assert result.run.surface == "eval_demo"
    assert result.run.finish_reason == "finish"
    assert result.run.tools_dispatched == ["demo"]
    assert result.run.steps_decided == 2
    assert result.run.tool_ok == 1
    summary = result.run.summary()
    assert summary["latency_ms"] >= 0
    log_agent_run(result.run)


@pytest.mark.asyncio
async def test_persist_agent_run_without_session_only_logs() -> None:
    run = AgentRun(
        run_id="r1",
        surface="assistant",
        max_steps=3,
        steps_decided=1,
        finish_reason="finish",
        latency_ms=12,
    )
    await persist_agent_run(None, run=run, user_id=None)
