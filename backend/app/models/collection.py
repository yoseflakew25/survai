"""Survey versions + respondents + answers — collection domain (plan.md §6 / COL)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.db.base import Base

JsonType = JSON().with_variant(JSONB(), "postgresql")


class SurveyVersion(Base):
    __tablename__ = "survey_versions"
    __table_args__ = (
        UniqueConstraint("survey_id", "version_number", name="uq_survey_versions_survey_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    survey_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("surveys.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    structure_snapshot: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False)
    published_by: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Respondent(Base):
    __tablename__ = "respondents"
    __table_args__ = (
        UniqueConstraint(
            "survey_version_id",
            "idempotency_key",
            name="uq_respondents_version_idempotency",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    survey_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("surveys.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    survey_version_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("survey_versions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    session_token: Mapped[uuid.UUID] = mapped_column(
        Uuid, nullable=False, default=uuid.uuid4, unique=True, index=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    idempotency_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ip_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)

    answers: Mapped[list[ResponseAnswer]] = relationship(
        "ResponseAnswer",
        back_populates="respondent",
        cascade="all, delete-orphan",
    )


class ResponseAnswer(Base):
    __tablename__ = "response_answers"
    __table_args__ = (
        UniqueConstraint(
            "respondent_id",
            "question_id",
            name="uq_response_answers_respondent_question",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    respondent_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("respondents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # No FK to questions.id — answers belong to a frozen survey_version
    # snapshot. Draft regenerate may delete/replace live question rows while
    # published versions (and their answers) must keep working (PRD §10.2).
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        nullable=False,
        index=True,
    )
    survey_version_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("survey_versions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    answer_value: Mapped[Any | None] = mapped_column(JsonType, nullable=True)
    answered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    respondent: Mapped[Respondent] = relationship(
        "Respondent", back_populates="answers"
    )
