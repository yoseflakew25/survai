"""Shared light agent harness — structured step loop + host tool dispatch.

Surfaces (assistant, builder, report) supply decide/dispatch/answer callbacks.
Model I/O stays on call_structured; this module only orchestrates the loop.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

DEFAULT_MAX_TOOL_STEPS = 3


@dataclass
class AgentToolRequest:
    tool: str
    args: dict[str, Any] = field(default_factory=dict)
    rationale: str = ""


@dataclass
class AgentStepDecision:
    """Host-normalized step after parsing a surface-specific structured call."""

    finish: bool
    tool: AgentToolRequest | None = None


@dataclass
class AgentRun:
    """Compact observability for one tool-loop invocation (no prompt bodies)."""

    run_id: str
    surface: str
    max_steps: int
    steps_decided: int = 0
    tools_dispatched: list[str] = field(default_factory=list)
    finish_reason: str = "max_steps"  # finish | max_steps | empty_max | no_tool
    latency_ms: int = 0
    tool_ok: int = 0
    tool_fail: int = 0

    def summary(self) -> dict[str, Any]:
        return {
            "run_id": self.run_id,
            "surface": self.surface,
            "max_steps": self.max_steps,
            "steps_decided": self.steps_decided,
            "tools_dispatched": list(self.tools_dispatched),
            "finish_reason": self.finish_reason,
            "latency_ms": self.latency_ms,
            "tool_ok": self.tool_ok,
            "tool_fail": self.tool_fail,
        }


@dataclass
class AgentLoopResult:
    observations: dict[str, Any]
    tool_trace: list[dict[str, Any]]
    run: AgentRun | None = None


DecideStep = Callable[
    [int, int, dict[str, Any], list[dict[str, Any]]],
    Awaitable[AgentStepDecision],
]
DispatchTool = Callable[
    [AgentToolRequest, int, dict[str, Any], list[dict[str, Any]]],
    Awaitable[None],
]


def _count_trace_outcomes(trace: list[dict[str, Any]]) -> tuple[int, int]:
    ok = 0
    fail = 0
    for row in trace:
        if not isinstance(row, dict):
            continue
        if row.get("ok") is True:
            ok += 1
        elif row.get("ok") is False:
            fail += 1
    return ok, fail


async def iter_tool_loop(
    *,
    max_steps: int = DEFAULT_MAX_TOOL_STEPS,
    observations: dict[str, Any] | None = None,
    tool_trace: list[dict[str, Any]] | None = None,
    decide_step: DecideStep,
    dispatch_tool: DispatchTool,
    planning_stage: str = "planning",
    tools_stage: str = "tools",
    surface: str = "agent",
    run_id: str | None = None,
) -> AsyncIterator[tuple[str, Any]]:
    """Run up to max_steps tool decisions, then yield done with observations.

    Events:
      ("status", {"stage": planning_stage}) once before the loop
      ("status", {"stage": tools_stage, "step", "tool"}) per successful dispatch intent
      ("done", AgentLoopResult) — includes AgentRun summary
    """
    obs = observations if observations is not None else {}
    trace = tool_trace if tool_trace is not None else []
    steps = max(0, int(max_steps))
    started = time.monotonic()
    run = AgentRun(
        run_id=run_id or str(uuid.uuid4()),
        surface=surface,
        max_steps=steps,
    )

    if steps <= 0:
        run.finish_reason = "empty_max"
        run.latency_ms = int((time.monotonic() - started) * 1000)
        yield ("done", AgentLoopResult(observations=obs, tool_trace=trace, run=run))
        return

    yield ("status", {"stage": planning_stage})
    for step_n in range(1, steps + 1):
        remaining = steps - step_n + 1
        decision = await decide_step(step_n, remaining, obs, trace)
        run.steps_decided += 1
        if decision.finish:
            run.finish_reason = "finish"
            break
        req = decision.tool
        if req is None or not req.tool:
            trace.append(
                {
                    "tool": None,
                    "ok": False,
                    "error": "call_tool without tool name",
                    "step": step_n,
                }
            )
            run.finish_reason = "no_tool"
            continue
        run.tools_dispatched.append(req.tool)
        yield (
            "status",
            {"stage": tools_stage, "step": step_n, "tool": req.tool},
        )
        await dispatch_tool(req, step_n, obs, trace)
    else:
        run.finish_reason = "max_steps"

    run.tool_ok, run.tool_fail = _count_trace_outcomes(trace)
    run.latency_ms = int((time.monotonic() - started) * 1000)
    yield ("done", AgentLoopResult(observations=obs, tool_trace=trace, run=run))
