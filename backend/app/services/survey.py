"""Survey builder use-cases: CRUD + Gemini draft / section regenerate."""

from __future__ import annotations

import re
import uuid
from collections.abc import AsyncIterator
from typing import Any
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import StructuredCallResult
from app.ai.schemas import (
    DraftQuestion,
    DraftSection,
    SectionDraftOutput,
    SurveyDraftOutput,
)
from app.ai.services.builder import iter_generate_survey_draft, regenerate_section
from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.rbac import require_org_editor
from app.models.survey import Question, QuestionSource, QuestionType, Section, Survey, SurveyStatus
from app.models.survey_plan import SurveyPlan
from app.models.user import User
from app.repositories.reviewer import ReviewerReportRepository
from app.repositories.survey import QuestionRepository, SectionRepository, SurveyRepository
from app.repositories.survey_plan import SurveyPlanRepository
from app.schemas.survey import (
    QuestionCreate,
    QuestionPublic,
    QuestionReorder,
    QuestionUpdate,
    SectionCreate,
    SectionPublic,
    SectionReorder,
    SectionUpdate,
    SurveyCreate,
    SurveyCreateFromPlan,
    SurveyGenerateResponse,
    SurveyListResponse,
    SurveyPublic,
    SurveyUpdate,
)
from app.services.survey_identity import (
    assert_can_delete_question,
    assert_can_delete_section,
    assert_identity_question_immutable,
    assert_identity_required_flags,
    assert_identity_section_immutable,
    assert_no_anonymous,
    ensure_required_identity_fields,
    is_identity_section,
    survey_has_required_identity,
)

_QUESTIONS_LOCKED_MSG = (
    "This survey is published (or closed). Questions can no longer be added, "
    "edited, or regenerated."
)

_QUESTIONS_LOCKED_STATUSES = frozenset(
    {
        SurveyStatus.published.value,
        SurveyStatus.closed.value,
        SurveyStatus.archived.value,
    }
)


def _require_org(user: User) -> None:
    if user.organization_id is None:
        raise ForbiddenError("Organization account required")


def _assert_questions_editable(survey: Survey) -> None:
    if survey.status in _QUESTIONS_LOCKED_STATUSES:
        raise BadRequestError(_QUESTIONS_LOCKED_MSG)


def _slug_value(label: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")
    return slug or "option"


def _options_from_labels(labels: list[str] | None) -> list[dict[str, str]] | None:
    if not labels:
        return None
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for label in labels:
        text = str(label).strip()
        if not text:
            continue
        base = _slug_value(text)
        value = base
        n = 2
        while value in seen:
            value = f"{base}_{n}"
            n += 1
        seen.add(value)
        out.append({"id": str(uuid.uuid4()), "label": text, "value": value})
    return out or None


def _default_validation(qtype: str) -> dict[str, Any] | None:
    if qtype == QuestionType.rating_scale.value:
        return {"min": 1, "max": 5}
    return None


def _question_public(q: Question) -> QuestionPublic:
    return QuestionPublic(
        id=q.id,
        section_id=q.section_id,
        survey_id=q.survey_id,
        type=q.type,  # type: ignore[arg-type]
        prompt_text=q.prompt_text,
        help_text=q.help_text,
        is_required=q.is_required,
        order_index=q.order_index,
        options=q.options,
        validation_rules=q.validation_rules,
        conditional_logic=q.conditional_logic,
        source=q.source,  # type: ignore[arg-type]
        ai_generation_meta=q.ai_generation_meta,
        created_at=q.created_at,
        updated_at=q.updated_at,
    )


def _section_public(s: Section) -> SectionPublic:
    questions = sorted(s.questions or [], key=lambda q: q.order_index)
    return SectionPublic(
        id=s.id,
        survey_id=s.survey_id,
        title=s.title,
        description=s.description,
        order_index=s.order_index,
        questions=[_question_public(q) for q in questions],
        created_at=s.created_at,
        updated_at=s.updated_at,
    )


def _survey_public(
    survey: Survey,
    *,
    sections_count: int | None = None,
    questions_count: int | None = None,
    responses_count: int | None = None,
    include_tree: bool = True,
) -> SurveyPublic:
    sections = (
        sorted(survey.sections or [], key=lambda s: s.order_index)
        if include_tree
        else []
    )
    if sections_count is None and include_tree:
        sections_count = len(sections)
    if questions_count is None and include_tree:
        questions_count = sum(len(s.questions or []) for s in sections)
    return SurveyPublic(
        id=survey.id,
        plan_id=survey.plan_id,
        organization_id=survey.organization_id,
        created_by=survey.created_by,
        title=survey.title,
        description=survey.description,
        status=survey.status,  # type: ignore[arg-type]
        content_language=getattr(survey, "content_language", None) or "en",
        anonymous_collection=survey.anonymous_collection,
        current_version_id=survey.current_version_id,
        response_quota=survey.response_quota,
        closes_at=survey.closes_at,
        instrument_family_id=survey.instrument_family_id,
        wave_label=survey.wave_label,
        sections=[_section_public(s) for s in sections],
        sections_count=sections_count,
        questions_count=questions_count,
        responses_count=responses_count,
        created_at=survey.created_at,
        updated_at=survey.updated_at,
    )


def _plan_to_prompt_dict(plan: SurveyPlan) -> dict[str, Any]:
    return {
        "id": str(plan.id),
        "research_goal": plan.research_goal,
        "content_language": getattr(plan, "content_language", None) or "en",
        "objectives": list(plan.objectives or []),
        "research_questions": list(plan.research_questions or []),
        "target_respondents": list(plan.target_respondents or []),
        "proposed_sections": list(plan.proposed_sections or []),
        "estimated_length_minutes": plan.estimated_length_minutes,
    }


def _validate_draft_tree(sections: list[DraftSection]) -> None:
    """Enforce shape Gemini structured-output no longer constrains via JSON Schema."""
    if not sections:
        raise BadRequestError("AI returned no survey sections")
    if len(sections) > 12:
        raise BadRequestError("AI returned too many sections")
    for section in sections:
        if not section.title.strip():
            raise BadRequestError("AI returned a section with an empty title")
        if not section.questions:
            raise BadRequestError(f"Section '{section.title}' has no questions")
        if len(section.questions) > 20:
            raise BadRequestError(f"Section '{section.title}' has too many questions")
        for q in section.questions:
            if not q.prompt_text.strip():
                raise BadRequestError("AI returned a question with empty prompt text")
            if len(q.options) > 20:
                raise BadRequestError("AI returned a question with too many options")


def _build_question(
    *,
    survey_id: UUID,
    section_id: UUID,
    draft: DraftQuestion,
    order_index: int,
    meta: dict[str, Any] | None,
) -> Question:
    qtype = draft.type
    if qtype not in {t.value for t in QuestionType}:
        raise BadRequestError(f"Unsupported question type: {qtype}")

    choice_types = {
        QuestionType.single_choice.value,
        QuestionType.multiple_choice.value,
        QuestionType.dropdown.value,
    }
    options = _options_from_labels(draft.options)
    if qtype in choice_types and not options:
        raise BadRequestError(
            f"Choice question requires options: {draft.prompt_text[:80]}"
        )

    return Question(
        survey_id=survey_id,
        section_id=section_id,
        type=qtype,
        prompt_text=draft.prompt_text.strip(),
        help_text=draft.help_text.strip() if draft.help_text else None,
        is_required=bool(draft.is_required),
        order_index=order_index,
        options=options,
        validation_rules=_default_validation(qtype),
        conditional_logic=None,
        source=QuestionSource.ai_generated.value,
        ai_generation_meta=meta,
    )


class SurveyService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.surveys = SurveyRepository(session)
        self.sections = SectionRepository(session)
        self.questions = QuestionRepository(session)
        self.plans = SurveyPlanRepository(session)
        self.review_reports = ReviewerReportRepository(session)

    async def list_surveys(
        self,
        *,
        user: User,
        page: int = 1,
        limit: int = 10,
        search: str | None = None,
        status: str | None = None,
        sort: str | None = None,
    ) -> SurveyListResponse:
        _require_org(user)
        assert user.organization_id is not None
        page = max(page, 1)
        limit = min(max(limit, 1), 100)
        skip = (page - 1) * limit
        # Skip loading full section/question trees — one counts query instead.
        rows = await self.surveys.list_for_org(
            organization_id=user.organization_id,
            with_tree=False,
            skip=skip,
            limit=limit,
            search=search,
            status=status,
            sort=sort,
        )
        total = await self.surveys.count_for_org(
            organization_id=user.organization_id,
            search=search,
            status=status,
        )
        survey_ids = [s.id for s in rows]
        counts = await self.surveys.section_question_counts(survey_ids=survey_ids)
        responses = await self.surveys.completed_response_counts(survey_ids=survey_ids)
        return SurveyListResponse(
            surveys=[
                _survey_public(
                    s,
                    include_tree=False,
                    sections_count=counts.get(s.id, (0, 0))[0],
                    questions_count=counts.get(s.id, (0, 0))[1],
                    responses_count=responses.get(s.id, 0),
                )
                for s in rows
            ],
            total=total,
        )

    async def get_survey(self, *, user: User, survey_id: UUID) -> SurveyPublic:
        survey = await self._get_owned(user, survey_id)
        # Always identified — heal legacy anonymous rows + missing identity.
        dirty = False
        if survey.anonymous_collection:
            survey.anonymous_collection = False
            dirty = True
        if (
            survey.status == SurveyStatus.draft.value
            and not survey_has_required_identity(survey)
        ):
            await ensure_required_identity_fields(
                self.session, survey_id=survey.id
            )
            dirty = True
        if dirty:
            await self.session.commit()
            survey = await self._get_owned(user, survey_id)
        return _survey_public(survey)

    async def create_survey(self, *, user: User, body: SurveyCreate) -> SurveyPublic:
        require_org_editor(user)
        _require_org(user)
        assert user.organization_id is not None
        plan_id = body.plan_id
        if plan_id is not None:
            await self._get_owned_plan(user, plan_id)
            existing = await self.surveys.get_by_plan_id(
                plan_id=plan_id, organization_id=user.organization_id
            )
            if existing is not None:
                raise BadRequestError(
                    "This plan already has a survey. Open that survey and "
                    "regenerate questions instead of creating another."
                )

        assert_no_anonymous(anonymous_collection=body.anonymous_collection)
        survey = Survey(
            created_by=user.id,
            organization_id=user.organization_id,
            plan_id=plan_id,
            title=body.title.strip(),
            description=body.description.strip() if body.description else None,
            content_language=body.content_language,
            status=SurveyStatus.draft.value,
            anonymous_collection=False,
        )
        await self.surveys.add(survey)
        try:
            await self.session.flush()
        except IntegrityError as exc:
            await self.session.rollback()
            if plan_id is not None:
                raced = await self.surveys.get_by_plan_id(
                    plan_id=plan_id, organization_id=user.organization_id
                )
                if raced is not None:
                    raise BadRequestError(
                        "This plan already has a survey. Open that survey and "
                        "regenerate questions instead of creating another."
                    ) from exc
            raise
        await ensure_required_identity_fields(
            self.session, survey_id=survey.id
        )
        await self.session.commit()
        await self._index_survey_safe(survey)
        return await self.get_survey(user=user, survey_id=survey.id)

    async def create_from_plan(
        self, *, user: User, body: SurveyCreateFromPlan
    ) -> tuple[SurveyGenerateResponse, bool]:
        """Get-or-create the single survey for a plan; optionally hard-replace draft.

        One plan → one survey id forever. Re-running generate deletes prior
        sections/questions and writes a fresh tree (no merge / no leak).

        Returns (payload, created_new).
        """
        require_org_editor(user)
        _require_org(user)
        assert user.organization_id is not None
        plan = await self._get_owned_plan(user, body.plan_id)
        title = (body.title or plan.research_goal[:80]).strip()
        if not title:
            title = "Untitled survey"

        existing = await self.surveys.get_by_plan_id(
            plan_id=plan.id, organization_id=user.organization_id
        )
        if existing is not None:
            if body.generate:
                _assert_questions_editable(existing)
            # Keep the same survey id — update title/description if provided.
            if body.title is not None and title:
                existing.title = title
            if body.description is not None:
                existing.description = (
                    body.description.strip() if body.description else None
                )
            if body.content_language is not None:
                existing.content_language = body.content_language
            await self.session.commit()
            survey_id = existing.id
            if not body.generate:
                return (
                    SurveyGenerateResponse(
                        survey=await self.get_survey(
                            user=user, survey_id=survey_id
                        ),
                        notes=None,
                    ),
                    False,
                )
            return await self.generate(user=user, survey_id=survey_id), False

        lang = body.content_language or getattr(plan, "content_language", None) or "en"
        try:
            created = await self.create_survey(
                user=user,
                body=SurveyCreate(
                    title=title,
                    description=body.description,
                    plan_id=plan.id,
                    content_language=lang,  # type: ignore[arg-type]
                ),
            )
        except BadRequestError:
            # Concurrent from-plan: unique plan_id won the race — reuse it.
            raced = await self.surveys.get_by_plan_id(
                plan_id=plan.id, organization_id=user.organization_id
            )
            if raced is None:
                raise
            if body.generate:
                _assert_questions_editable(raced)
                return await self.generate(user=user, survey_id=raced.id), False
            return (
                SurveyGenerateResponse(
                    survey=await self.get_survey(user=user, survey_id=raced.id),
                    notes=None,
                ),
                False,
            )
        if not body.generate:
            return SurveyGenerateResponse(survey=created, notes=None), True
        return await self.generate(user=user, survey_id=created.id), True

    async def update_survey(
        self, *, user: User, survey_id: UUID, body: SurveyUpdate
    ) -> SurveyPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        data = body.model_dump(exclude_unset=True)
        if "title" in data and data["title"] is not None:
            survey.title = data["title"].strip()
        if "description" in data:
            desc = data["description"]
            survey.description = desc.strip() if isinstance(desc, str) else desc
        if "status" in data and data["status"] is not None:
            # Publish/close must go through CollectionService (creates a version).
            if data["status"] in {
                SurveyStatus.published.value,
                SurveyStatus.closed.value,
            }:
                raise BadRequestError(
                    "Use POST /surveys/{id}/publish or /close to change status."
                )
            # Do not unlock a live/terminal survey via raw status write —
            # that would re-enable question edits while a frozen version is live.
            if survey.status in _QUESTIONS_LOCKED_STATUSES:
                raise BadRequestError(
                    "Cannot change status of a published, closed, or archived "
                    "survey via PATCH. Use POST /close to end collection."
                )
            survey.status = data["status"]
        if "anonymous_collection" in data and data["anonymous_collection"] is not None:
            assert_no_anonymous(
                anonymous_collection=bool(data["anonymous_collection"])
            )
            survey.anonymous_collection = False
        if "content_language" in data and data["content_language"] is not None:
            survey.content_language = data["content_language"]
            if survey.plan_id is not None:
                plan = await self.plans.get_by_id(survey.plan_id)
                if plan is not None:
                    plan.content_language = data["content_language"]
        if data.get("clear_response_quota"):
            survey.response_quota = None
        elif "response_quota" in data:
            survey.response_quota = data["response_quota"]
        if data.get("clear_closes_at"):
            survey.closes_at = None
        elif "closes_at" in data:
            survey.closes_at = data["closes_at"]
        await self.session.commit()
        await self._index_survey_safe(survey)
        return await self.get_survey(user=user, survey_id=survey_id)

    async def delete_survey(self, *, user: User, survey_id: UUID) -> None:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        if survey.status in _QUESTIONS_LOCKED_STATUSES:
            raise BadRequestError(
                "Published, closed, or archived surveys cannot be deleted. "
                "Close or archive them to stop collection instead."
            )
        await self.surveys.delete(survey)
        await self.session.commit()

    async def generate(
        self, *, user: User, survey_id: UUID
    ) -> SurveyGenerateResponse:
        """Hard-replace all sections/questions from the linked approved plan (BLD-01)."""
        result: SurveyGenerateResponse | None = None
        async for event, payload in self.iter_generate(
            user=user, survey_id=survey_id
        ):
            if event == "done":
                assert isinstance(payload, SurveyGenerateResponse)
                result = payload
        if result is None:
            raise BadRequestError("Survey generate could not complete")
        return result

    async def iter_generate(
        self, *, user: User, survey_id: UUID
    ) -> AsyncIterator[tuple[str, Any]]:
        """SSE-friendly generate: status stages then done(SurveyGenerateResponse)."""
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        if survey.plan_id is None:
            raise BadRequestError("Survey has no linked plan to generate from.")

        from app.core.feature_flags import assert_org_flag

        await assert_org_flag(
            self.session, organization_id=user.organization_id, key="ai_builder"
        )

        plan = await self._get_owned_plan(user, survey.plan_id)
        self._assert_plan_ready(plan)

        plan_payload = _plan_to_prompt_dict(plan)
        survey_lang = getattr(survey, "content_language", None)
        if survey_lang in {"en", "am"}:
            plan_payload["content_language"] = survey_lang

        yield ("status", {"stage": "planning"})
        call: StructuredCallResult | None = None
        async for event, payload in iter_generate_survey_draft(
            plan=plan_payload,
            user_id=user.id,
            session=self.session,
            organization_id=user.organization_id,
        ):
            if event == "result":
                assert isinstance(payload, StructuredCallResult)
                call = payload
            else:
                yield (event, payload)

        if call is None:
            raise BadRequestError("Survey generate produced no draft")
        output = call.value
        assert isinstance(output, SurveyDraftOutput)
        _validate_draft_tree(output.sections)

        yield ("status", {"stage": "applying"})
        meta = {
            "model": call.model,
            "prompt_version": call.prompt_version,
            "request_id": call.request_id,
            "latency_ms": call.latency_ms,
            "tool_trace": call.tool_trace or [],
        }

        owned_survey_id = survey.id
        # Re-check under row lock: a publish during the model call must not
        # be wiped / forced back to draft.
        locked = await self.surveys.lock_by_id(owned_survey_id)
        if locked is None:
            raise NotFoundError("Survey not found")
        if locked.status != SurveyStatus.draft.value:
            raise BadRequestError(
                "Survey changed while generating. The draft was not applied "
                "because the survey is no longer editable."
            )

        await self.review_reports.delete_for_survey(survey_id=owned_survey_id)
        await self.surveys.delete_all_sections(survey_id=owned_survey_id)

        for s_idx, draft_section in enumerate(output.sections):
            title = draft_section.title.strip()
            if title.lower() in {
                "respondent details",
                "contact details",
                "contact information",
            }:
                continue
            section = Section(
                survey_id=owned_survey_id,
                title=title,
                description=None,
                order_index=s_idx + 1,
            )
            self.session.add(section)
            await self.session.flush()
            for q_idx, draft_q in enumerate(draft_section.questions):
                prompt = (draft_q.prompt_text or "").strip().lower()
                if prompt in {"first name", "last name", "email", "e-mail"}:
                    continue
                self.session.add(
                    _build_question(
                        survey_id=owned_survey_id,
                        section_id=section.id,
                        draft=draft_q,
                        order_index=q_idx,
                        meta=meta,
                    )
                )

        locked.anonymous_collection = False
        await ensure_required_identity_fields(
            self.session, survey_id=owned_survey_id
        )

        await self.session.commit()
        self.session.expire(survey)
        public = await self.get_survey(user=user, survey_id=owned_survey_id)
        yield (
            "done",
            SurveyGenerateResponse(
                survey=public,
                notes=output.notes,
                tool_trace=call.tool_trace or [],
            ),
        )

    async def regenerate_section_ai(
        self, *, user: User, survey_id: UUID, section_id: UUID
    ) -> SurveyGenerateResponse:
        """Hard-replace questions in one section; leave others untouched (BLD-02)."""
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        if survey.plan_id is None:
            raise BadRequestError("Survey has no linked plan to regenerate from.")

        plan = await self._get_owned_plan(user, survey.plan_id)
        self._assert_plan_ready(plan)

        section = await self.sections.get_for_survey(
            section_id=section_id, survey_id=survey.id
        )
        if section is None:
            raise NotFoundError("Section not found")
        if is_identity_section(section):
            raise BadRequestError(
                "The Respondent details section (First Name, Last Name, Email) "
                "cannot be AI-regenerated."
            )

        other_titles = [
            s.title
            for s in sorted(survey.sections or [], key=lambda x: x.order_index)
            if s.id != section.id
        ]

        plan_payload = _plan_to_prompt_dict(plan)
        survey_lang = getattr(survey, "content_language", None)
        if survey_lang in {"en", "am"}:
            plan_payload["content_language"] = survey_lang

        call = await regenerate_section(
            plan=plan_payload,
            section_title=section.title,
            section_description=section.description,
            other_section_titles=other_titles,
            user_id=user.id,
            session=self.session,
            organization_id=user.organization_id,
        )
        output = call.value
        assert isinstance(output, SectionDraftOutput)
        _validate_draft_tree(
            [DraftSection(title=output.title, questions=output.questions)]
        )

        meta = {
            "model": call.model,
            "prompt_version": call.prompt_version,
            "request_id": call.request_id,
            "latency_ms": call.latency_ms,
            "tool_trace": call.tool_trace or [],
        }

        survey_id = survey.id
        section_id = section.id
        locked = await self.surveys.lock_by_id(survey_id)
        if locked is None:
            raise NotFoundError("Survey not found")
        if locked.status != SurveyStatus.draft.value:
            raise BadRequestError(
                "Survey changed while regenerating. The section was not "
                "replaced because the survey is no longer editable."
            )
        # Questionnaire changed — drop advisory review until re-run.
        await self.review_reports.delete_for_survey(survey_id=survey_id)
        await self.sections.delete_questions(section_id=section_id)
        section.title = output.title.strip()
        for q_idx, draft_q in enumerate(output.questions):
            self.session.add(
                _build_question(
                    survey_id=survey_id,
                    section_id=section_id,
                    draft=draft_q,
                    order_index=q_idx,
                    meta=meta,
                )
            )

        await self.session.commit()
        self.session.expire(survey)
        self.session.expire(section)
        public = await self.get_survey(user=user, survey_id=survey_id)
        return SurveyGenerateResponse(
            survey=public,
            notes=output.notes,
            tool_trace=call.tool_trace or [],
        )

    # ---- Manual section CRUD (BLD-05–08) ----

    async def add_section(
        self, *, user: User, survey_id: UUID, body: SectionCreate
    ) -> SectionPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        order = body.order_index
        if order is None:
            order = len(survey.sections or [])
        section = Section(
            survey_id=survey.id,
            title=body.title.strip(),
            description=body.description.strip() if body.description else None,
            order_index=order,
        )
        await self.sections.add(section)
        await self.session.commit()
        loaded = await self.sections.get_for_survey(
            section_id=section.id, survey_id=survey.id
        )
        assert loaded is not None
        return _section_public(loaded)

    async def update_section(
        self,
        *,
        user: User,
        survey_id: UUID,
        section_id: UUID,
        body: SectionUpdate,
    ) -> SectionPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        section = await self.sections.get_for_survey(
            section_id=section_id, survey_id=survey_id
        )
        if section is None:
            raise NotFoundError("Section not found")
        assert_identity_section_immutable(section)
        data = body.model_dump(exclude_unset=True)
        if "title" in data and data["title"] is not None:
            section.title = data["title"].strip()
        if "description" in data:
            desc = data["description"]
            section.description = desc.strip() if isinstance(desc, str) else desc
        if "order_index" in data and data["order_index"] is not None:
            section.order_index = data["order_index"]
        await self.session.commit()
        loaded = await self.sections.get_for_survey(
            section_id=section_id, survey_id=survey_id
        )
        assert loaded is not None
        return _section_public(loaded)

    async def delete_section(
        self, *, user: User, survey_id: UUID, section_id: UUID
    ) -> None:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        section = await self.sections.get_for_survey(
            section_id=section_id, survey_id=survey_id
        )
        if section is None:
            raise NotFoundError("Section not found")
        assert_can_delete_section(section)
        await self.sections.delete(section)
        await self.session.commit()

    async def reorder_sections(
        self, *, user: User, survey_id: UUID, body: SectionReorder
    ) -> SurveyPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        by_id = {s.id: s for s in (survey.sections or [])}
        if set(body.section_ids) != set(by_id.keys()):
            raise BadRequestError("section_ids must include every section exactly once")
        # Respondent details must stay first.
        identity_ids = [
            sid for sid in body.section_ids if is_identity_section(by_id[sid])
        ]
        if identity_ids and body.section_ids[0] not in identity_ids:
            raise BadRequestError(
                "The Respondent details section must remain the first section."
            )
        for idx, sid in enumerate(body.section_ids):
            by_id[sid].order_index = idx
        await self.session.commit()
        return await self.get_survey(user=user, survey_id=survey_id)

    async def add_question(
        self, *, user: User, survey_id: UUID, body: QuestionCreate
    ) -> QuestionPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        section = await self.sections.get_for_survey(
            section_id=body.section_id, survey_id=survey_id
        )
        if section is None:
            raise NotFoundError("Section not found")
        if is_identity_section(section):
            raise BadRequestError(
                "Cannot add questions to the Respondent details section. "
                "First Name, Last Name, and Email are fixed system fields."
            )
        order = body.order_index
        if order is None:
            order = len(section.questions or [])
        options = None
        if body.options is not None:
            options = [o.model_dump() for o in body.options]
        question = Question(
            survey_id=survey_id,
            section_id=body.section_id,
            type=body.type,
            prompt_text=body.prompt_text.strip(),
            help_text=body.help_text.strip() if body.help_text else None,
            is_required=body.is_required,
            order_index=order,
            options=options,
            validation_rules=body.validation_rules or _default_validation(body.type),
            conditional_logic=body.conditional_logic,
            source=QuestionSource.manual.value,
        )
        await self.questions.add(question)
        await self.session.commit()
        await self.session.refresh(question)
        return _question_public(question)

    async def update_question(
        self,
        *,
        user: User,
        survey_id: UUID,
        question_id: UUID,
        body: QuestionUpdate,
    ) -> QuestionPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        question = await self.questions.get_for_survey(
            question_id=question_id, survey_id=survey_id
        )
        if question is None:
            raise NotFoundError("Question not found")
        data = body.model_dump(exclude_unset=True)
        # Identity fields are system-owned — reject any mutation.
        mutable_keys = {
            "type",
            "prompt_text",
            "help_text",
            "is_required",
            "order_index",
            "options",
            "validation_rules",
            "conditional_logic",
            "source",
        }
        if any(k in data for k in mutable_keys):
            assert_identity_question_immutable(question)
        if "type" in data and data["type"] is not None:
            question.type = data["type"]
        if "prompt_text" in data and data["prompt_text"] is not None:
            question.prompt_text = data["prompt_text"].strip()
        if "help_text" in data:
            ht = data["help_text"]
            question.help_text = ht.strip() if isinstance(ht, str) else ht
        if "is_required" in data and data["is_required"] is not None:
            assert_identity_required_flags(
                question, is_required=bool(data["is_required"])
            )
            question.is_required = data["is_required"]
        if "order_index" in data and data["order_index"] is not None:
            question.order_index = data["order_index"]
        if "options" in data:
            opts = data["options"]
            if opts is None:
                question.options = None
            else:
                question.options = [
                    o if isinstance(o, dict) else o.model_dump() for o in opts
                ]
        if "validation_rules" in data:
            question.validation_rules = data["validation_rules"]
        if "conditional_logic" in data:
            question.conditional_logic = data["conditional_logic"]
        if "source" in data and data["source"] is not None:
            question.source = data["source"]
        elif question.source == QuestionSource.ai_generated.value:
            # Manual edit of an AI question → mark as ai_edited (BLD-03 editable)
            question.source = QuestionSource.ai_edited.value
        await self.session.commit()
        await self.session.refresh(question)
        return _question_public(question)

    async def delete_question(
        self, *, user: User, survey_id: UUID, question_id: UUID
    ) -> None:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        question = await self.questions.get_for_survey(
            question_id=question_id, survey_id=survey_id
        )
        if question is None:
            raise NotFoundError("Question not found")
        assert_can_delete_question(question)
        await self.questions.delete(question)
        await self.session.commit()

    async def reorder_questions(
        self, *, user: User, survey_id: UUID, body: QuestionReorder
    ) -> SurveyPublic:
        require_org_editor(user)
        survey = await self._get_owned(user, survey_id)
        _assert_questions_editable(survey)
        section = await self.sections.get_for_survey(
            section_id=body.section_id, survey_id=survey_id
        )
        if section is None:
            raise NotFoundError("Section not found")
        if is_identity_section(section):
            raise BadRequestError(
                "First Name, Last Name, and Email cannot be reordered."
            )
        by_id = {q.id: q for q in (section.questions or [])}
        if set(body.question_ids) != set(by_id.keys()):
            raise BadRequestError(
                "question_ids must include every question in the section exactly once"
            )
        for idx, qid in enumerate(body.question_ids):
            by_id[qid].order_index = idx
        await self.session.commit()
        return await self.get_survey(user=user, survey_id=survey_id)

    # ---- helpers ----

    def _assert_plan_ready(self, plan: SurveyPlan) -> None:
        if not (plan.objectives and plan.research_questions and plan.proposed_sections):
            raise BadRequestError(
                "Plan needs objectives, research questions, and proposed sections "
                "before generating a survey draft."
            )
        if len((plan.research_goal or "").strip()) < 10:
            raise BadRequestError("Plan research goal is too short.")

    async def _get_owned(self, user: User, survey_id: UUID) -> Survey:
        _require_org(user)
        assert user.organization_id is not None
        survey = await self.surveys.get_for_org(
            survey_id=survey_id, organization_id=user.organization_id
        )
        if survey is None:
            raise NotFoundError("Survey not found")
        return survey

    async def _get_owned_plan(self, user: User, plan_id: UUID) -> SurveyPlan:
        _require_org(user)
        assert user.organization_id is not None
        plan = await self.plans.get_for_org(
            plan_id=plan_id, organization_id=user.organization_id
        )
        if plan is None:
            raise NotFoundError("Plan not found")
        return plan

    async def _index_survey_safe(self, survey: Survey) -> None:
        """Best-effort RAG index update — never block survey mutations."""
        try:
            from app.services.knowledge_index import KnowledgeIndexService

            await KnowledgeIndexService(self.session).index_survey(survey)
            await self.session.commit()
        except Exception:
            import logging

            logging.getLogger(__name__).exception(
                "knowledge index on survey write failed survey=%s", survey.id
            )
