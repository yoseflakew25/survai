"""Persist compact AgentRun summaries to ai_generation_logs.

Shape/summary only — no prompts, chunk bodies, or PII. Safe to call after
every light-agent loop without a schema migration.
"""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.harness import AgentRun
from app.models.ai_generation_log import AiGenerationLog

logger = logging.getLogger(__name__)

_PROMPT_VERSION = "agent_run_v1"


def log_agent_run(run: AgentRun) -> None:
    """Structured application log for dashboards / grep."""
    summary = run.summary()
    logger.info(
        "agent_run surface=%s run_id=%s finish=%s steps=%s/%s tools=%s ok=%s fail=%s latency_ms=%s",
        summary["surface"],
        summary["run_id"],
        summary["finish_reason"],
        summary["steps_decided"],
        summary["max_steps"],
        ",".join(summary["tools_dispatched"]) or "-",
        summary["tool_ok"],
        summary["tool_fail"],
        summary["latency_ms"],
    )


async def persist_agent_run(
    session: AsyncSession | None,
    *,
    run: AgentRun,
    user_id: UUID | None = None,
    extra_meta: dict[str, Any] | None = None,
) -> None:
    """Write one ai_generation_logs row for the whole tool loop."""
    log_agent_run(run)
    # Tests sometimes pass a stub session; only persist on a real SQLAlchemy session.
    if session is None or not hasattr(session, "add") or not hasattr(session, "flush"):
        return
    meta = run.summary()
    if extra_meta:
        meta = {**meta, **extra_meta}
    session.add(
        AiGenerationLog(
            feature=f"agent_run_{run.surface}",
            user_id=user_id,
            prompt_version=_PROMPT_VERSION,
            model="harness",
            input_meta=meta,
            tokens_input=None,
            tokens_output=None,
            latency_ms=run.latency_ms,
            status="success" if run.tool_fail == 0 else "partial",
            error_message=None,
        )
    )
    await session.flush()
