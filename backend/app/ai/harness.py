"""Shared light agent harness — structured step loop + host tool dispatch.

Surfaces (assistant, builder, report) supply decide/dispatch/answer callbacks.
Model I/O stays on call_structured; this module only orchestrates the loop.
"""

from __future__ import annotations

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
class AgentLoopResult:
    observations: dict[str, Any]
    tool_trace: list[dict[str, Any]]


DecideStep = Callable[
    [int, int, dict[str, Any], list[dict[str, Any]]],
    Awaitable[AgentStepDecision],
]
DispatchTool = Callable[
    [AgentToolRequest, int, dict[str, Any], list[dict[str, Any]]],
    Awaitable[None],
]


async def iter_tool_loop(
    *,
    max_steps: int = DEFAULT_MAX_TOOL_STEPS,
    observations: dict[str, Any] | None = None,
    tool_trace: list[dict[str, Any]] | None = None,
    decide_step: DecideStep,
    dispatch_tool: DispatchTool,
    planning_stage: str = "planning",
    tools_stage: str = "tools",
) -> AsyncIterator[tuple[str, Any]]:
    """Run up to max_steps tool decisions, then yield done with observations.

    Events:
      ("status", {"stage": planning_stage}) once before the loop
      ("status", {"stage": tools_stage, "step", "tool"}) per successful dispatch intent
      ("done", AgentLoopResult)
    """
    obs = observations if observations is not None else {}
    trace = tool_trace if tool_trace is not None else []
    steps = max(0, int(max_steps))

    if steps <= 0:
        yield ("done", AgentLoopResult(observations=obs, tool_trace=trace))
        return

    yield ("status", {"stage": planning_stage})
    for step_n in range(1, steps + 1):
        remaining = steps - step_n + 1
        decision = await decide_step(step_n, remaining, obs, trace)
        if decision.finish:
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
            continue
        yield (
            "status",
            {"stage": tools_stage, "step": step_n, "tool": req.tool},
        )
        await dispatch_tool(req, step_n, obs, trace)

    yield ("done", AgentLoopResult(observations=obs, tool_trace=trace))
