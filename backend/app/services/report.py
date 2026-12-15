"""Report generation, chat, export, saved analyses."""

from __future__ import annotations

import base64
import csv
import io
import logging
import re
import zipfile
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.reconciliation import (
    reconcile_chat,
    reconcile_report,
    strip_ungrounded_statements,
    ungrounded_numbers_in_text,
)
from app.ai.schemas import ReportGenerationOutput, ReportSectionAI
from app.ai.client import StructuredCallResult
from app.ai.services.report import (
    generate_report,
    iter_answer_report_chat,
    iter_generate_report,
)
from app.analytics.engine import (
    distribution_question_ids,
    percent_distribution,
)
from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.rbac import require_org_editor
from app.models.report import (
    ExportRecord,
    Report,
    ReportChatMessage,
    ReportStatus,
    SavedAnalysis,
)
from app.models.user import User
from app.repositories.report import (
    ExportRepository,
    ReportChatRepository,
    ReportRepository,
    SavedAnalysisRepository,
)
from app.repositories.survey import SurveyRepository
from app.schemas.report import (
    ExportPublic,
    ExportRequest,
    ReportChatMessagePublic,
    ReportChatRequest,
    ReportChatResponse,
    ReportCreateRequest,
    ReportIntegrityPublic,
    ReportPublic,
    ReportSectionPublic,
    ReportStatsPublic,
    ReportUpdateRequest,
    SavedAnalysisCreate,
    SavedAnalysisPublic,
)
from app.services.analytics import AnalyticsService
from app.services.report_docx import build_report_docx
from app.services.report_pdf import build_report_pdf

logger = logging.getLogger(__name__)

_SAFE_FILENAME = re.compile(r"[^\w\-]+")

_SECTION_ORDER = [
    ("executive_summary", "Executive Summary"),
    ("methodology", "Methodology"),
    ("respondent_profile", "Respondent Profile"),
    ("key_findings", "Key Findings"),
    ("detailed_analysis", "Detailed Analysis"),
    ("cross_cutting_insights", "Cross-Cutting Insights"),
    ("limitations", "Limitations"),
    ("recommendations", "Recommendations"),
    ("implications_and_next_steps", "Implications and Next Steps"),
    ("conclusion", "Conclusion"),
]


def _require_org(user: User) -> UUID:
    if user.organization_id is None:
        raise ForbiddenError("Organization account required")
    return user.organization_id


def _section_to_public(key: str, title: str, sec: ReportSectionAI) -> ReportSectionPublic:
    lines = [s.text.strip() for s in (sec.statements or []) if s.text.strip()]
    refs = [
        s.metric_ref.strip()
        for s in (sec.statements or [])
        if (s.metric_ref or "").strip()
    ]
    return ReportSectionPublic(
        id=key,
        title=sec.heading.strip() or title,
        content="\n\n".join(lines),
        metric_refs=list(dict.fromkeys(refs)),
    )


def _output_to_sections(output: ReportGenerationOutput) -> list[dict[str, Any]]:
    mapping = {
        key: getattr(output, key)
        for key, _ in _SECTION_ORDER
        if hasattr(output, key)
    }
    out: list[dict[str, Any]] = []
    for key, default_title in _SECTION_ORDER:
        sec = mapping.get(key)
        if sec is None:
            continue
        pub = _section_to_public(key, default_title, sec)
        out.append(pub.model_dump())
    return out


class ReportService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.surveys = SurveyRepository(session)
        self.reports = ReportRepository(session)
        self.chats = ReportChatRepository(session)
        self.exports = ExportRepository(session)
        self.saved = SavedAnalysisRepository(session)
        self.analytics = AnalyticsService(session)

    async def get_latest(
        self, *, user: User, survey_id: UUID
    ) -> ReportPublic | None:
        survey = await self._owned_survey(user, survey_id)
        if survey.current_version_id is None:
            return None
        # Same scope as analytics/respondents — current published version only.
        report = await self.reports.latest_for_version(
            survey_id=survey.id,
            survey_version_id=survey.current_version_id,
        )
        if report is None:
            return None
        return await self._to_public_with_integrity(
            report, survey_title=survey.title, survey=survey, user=user
        )

    async def get_report(
        self, *, user: User, report_id: UUID
    ) -> ReportPublic:
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        survey = await self._owned_survey(user, report.survey_id)
        return await self._to_public_with_integrity(
            report, survey_title=survey.title, survey=survey, user=user
        )

    async def create_report(
        self, *, user: User, survey_id: UUID, body: ReportCreateRequest
    ) -> ReportPublic:
        result: ReportPublic | None = None
        async for event, payload in self.iter_create_report(
            user=user, survey_id=survey_id, body=body
        ):
            if event == "done":
                assert isinstance(payload, ReportPublic)
                result = payload
        if result is None:
            raise BadRequestError("Report generate could not complete")
        return result

    async def iter_create_report(
        self, *, user: User, survey_id: UUID, body: ReportCreateRequest
    ) -> AsyncIterator[tuple[str, Any]]:
        """SSE-friendly report generate: status stages then done(ReportPublic)."""
        require_org_editor(user)
        from app.core.feature_flags import assert_org_flag

        await assert_org_flag(
            self.session, organization_id=user.organization_id, key="ai_report"
        )
        survey = await self._owned_survey(user, survey_id)
        if survey.current_version_id is None:
            raise BadRequestError("Publish the survey and collect responses first.")

        yield ("status", {"stage": "preparing"})
        snapshot = await self._build_metrics_snapshot(
            user=user,
            survey_id=survey.id,
            saved_analysis_id=body.saved_analysis_id,
        )
        snap_version = UUID(str(snapshot["survey_version_id"]))
        if snap_version != survey.current_version_id:
            raise BadRequestError(
                "Analytics snapshot version does not match the survey's "
                "current published version."
            )
        if int(snapshot.get("response_count") or 0) < 1:
            raise BadRequestError(
                "Need at least one completed response before generating a report."
            )

        audience = body.audience
        title = (body.title or f"{survey.title} — Report").strip()

        content_language = (
            getattr(survey, "content_language", None)
            or snapshot.get("content_language")
            or "en"
        )
        if isinstance(snapshot, dict) and "content_language" not in snapshot:
            snapshot = {**snapshot, "content_language": content_language}

        yield ("status", {"stage": "planning"})
        call: StructuredCallResult | None = None
        async for event, payload in iter_generate_report(
            survey_title=survey.title,
            audience=audience,
            snapshot=snapshot,
            user_id=user.id,
            session=self.session,
            content_language=content_language,
            survey_id=survey.id,
            user=user,
        ):
            if event == "result":
                assert isinstance(payload, StructuredCallResult)
                call = payload
            else:
                yield (event, payload)

        if call is None:
            raise BadRequestError("Report generate produced no draft")
        output = call.value
        assert isinstance(output, ReportGenerationOutput)

        yield ("status", {"stage": "applying"})
        metrics = list(snapshot.get("metrics") or [])
        violations = reconcile_report(output, metrics)
        if violations:
            logger.warning("Report reconciliation violations: %s", violations[:5])
            output = strip_ungrounded_statements(output, metrics)

        sections = _output_to_sections(output)
        report = Report(
            survey_id=survey.id,
            survey_version_id=survey.current_version_id,
            created_by=user.id,
            title=title,
            audience=audience,
            status=ReportStatus.draft.value,
            sections=sections,
            metrics_snapshot=snapshot,
            ai_generation_meta={
                "model": call.model,
                "prompt_version": call.prompt_version,
                "request_id": call.request_id,
                "latency_ms": call.latency_ms,
                "reconciliation_stripped": bool(violations),
                "survey_version_id": str(survey.current_version_id),
                "tool_trace": call.tool_trace or [],
            },
        )
        self.session.add(report)
        org_id = _require_org(user)
        survey_title = survey.title
        await self.session.commit()
        await self.session.refresh(report)

        from app.services.knowledge_index import KnowledgeIndexService
        from app.services.notification import NotificationService

        try:
            await NotificationService(self.session).notify_report_ready(
                organization_id=org_id,
                survey_id=survey.id,
                survey_title=survey_title,
                report_id=report.id,
            )
        except Exception:
            logger.exception(
                "report_ready notification failed survey=%s", survey.id
            )

        try:
            await KnowledgeIndexService(self.session).index_report(
                organization_id=org_id,
                report_id=report.id,
                survey_id=survey.id,
                title=report.title,
                sections=list(report.sections or []),
            )
            await self.session.commit()
        except Exception:
            logger.exception(
                "knowledge index on report failed survey=%s", survey.id
            )

        public = await self._to_public_with_integrity(
            report, survey_title=survey.title, survey=survey, user=user
        )
        yield ("done", public)

    async def update_report(
        self, *, user: User, report_id: UUID, body: ReportUpdateRequest
    ) -> ReportPublic:
        require_org_editor(user)
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        survey = await self.surveys.get_for_org_meta(
            survey_id=report.survey_id, organization_id=org_id
        )
        assert survey is not None

        data = body.model_dump(exclude_unset=True)
        if "title" in data and data["title"] is not None:
            report.title = data["title"].strip()
        if "status" in data and data["status"] is not None:
            report.status = data["status"]
        if "sections" in data and data["sections"] is not None:
            metrics = list((report.metrics_snapshot or {}).get("metrics") or [])
            for sec in body.sections or []:
                bad = ungrounded_numbers_in_text(sec.content, metrics)
                if bad:
                    raise BadRequestError(
                        "Edited text includes numbers that are not in this "
                        f"report's metrics snapshot ({', '.join(bad[:8])}). "
                        "Remove them or regenerate from analytics."
                    )
            # Preserve frozen metrics_snapshot — edits may change prose only.
            report.sections = [s.model_dump() for s in body.sections or []]
        await self.session.commit()
        await self.session.refresh(report)
        return await self._to_public_with_integrity(
            report, survey_title=survey.title, survey=survey, user=user
        )

    async def regenerate_section(
        self, *, user: User, report_id: UUID, section_id: str
    ) -> ReportPublic:
        """Re-run full report generation but keep same metrics_snapshot (§9)."""
        require_org_editor(user)
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        survey = await self.surveys.get_for_org(
            survey_id=report.survey_id, organization_id=org_id
        )
        assert survey is not None

        valid_ids = {k for k, _ in _SECTION_ORDER}
        if section_id not in valid_ids:
            raise BadRequestError(f"Unknown section_id: {section_id}")

        snapshot = report.metrics_snapshot or {}
        content_language = (
            getattr(survey, "content_language", None)
            or snapshot.get("content_language")
            or "en"
        )
        call = await generate_report(
            survey_title=survey.title,
            audience=report.audience,
            snapshot=snapshot,
            user_id=user.id,
            session=self.session,
            content_language=content_language,
            survey_id=survey.id,
            user=user,
        )
        output = call.value
        assert isinstance(output, ReportGenerationOutput)
        metrics = list(snapshot.get("metrics") or [])
        if reconcile_report(output, metrics):
            output = strip_ungrounded_statements(output, metrics)

        new_sections = _output_to_sections(output)
        by_id = {s["id"]: s for s in new_sections}
        updated = []
        for sec in report.sections or []:
            sid = str(sec.get("id") or "")
            if sid == section_id and section_id in by_id:
                updated.append(by_id[section_id])
            else:
                updated.append(sec)
        report.sections = updated
        meta = dict(report.ai_generation_meta or {})
        meta["last_section_regen"] = {
            "section_id": section_id,
            "model": call.model,
            "request_id": call.request_id,
            "tool_trace": call.tool_trace or [],
        }
        report.ai_generation_meta = meta
        # metrics_snapshot intentionally unchanged — §9 / RPT-05.
        await self.session.commit()
        await self.session.refresh(report)
        return await self._to_public_with_integrity(
            report, survey_title=survey.title, survey=survey, user=user
        )

    async def chat(
        self, *, user: User, report_id: UUID, body: ReportChatRequest
    ) -> ReportChatResponse:
        result: ReportChatResponse | None = None
        async for event, payload in self.iter_chat(
            user=user, report_id=report_id, body=body
        ):
            if event == "done":
                assert isinstance(payload, ReportChatResponse)
                result = payload
        if result is None:
            raise BadRequestError("Report chat could not complete")
        return result

    async def iter_chat(
        self, *, user: User, report_id: UUID, body: ReportChatRequest
    ) -> AsyncIterator[tuple[str, Any]]:
        """SSE-friendly chat: status stages then done(ReportChatResponse)."""
        require_org_editor(user)
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")

        question = body.message.strip()
        if not question:
            raise BadRequestError("Message cannot be empty.")

        prior = await self.chats.list_for_report(report_id=report.id)
        history = [
            {"role": m.role, "content": m.content}
            for m in prior[-8:]
            if m.content
        ]

        yield ("status", {"stage": "saving"})
        user_msg = ReportChatMessage(
            report_id=report.id,
            role="user",
            content=question,
            created_by=user.id,
        )
        self.session.add(user_msg)
        await self.session.flush()

        yield ("status", {"stage": "planning"})
        call: StructuredCallResult | None = None
        async for event, payload in iter_answer_report_chat(
            question=question,
            sections=list(report.sections or []),
            snapshot=report.metrics_snapshot or {},
            history=history,
            user_id=user.id,
            session=self.session,
            ui_locale=getattr(user, "ui_locale", None),
            survey_id=report.survey_id,
            user=user,
        ):
            if event == "result":
                assert isinstance(payload, StructuredCallResult)
                call = payload
            else:
                yield (event, payload)

        if call is None:
            raise BadRequestError("Report chat produced no answer")
        chat_out = call.value
        metrics = list((report.metrics_snapshot or {}).get("metrics") or [])
        violations = reconcile_chat(chat_out, metrics)
        answer = chat_out.answer
        confidence = chat_out.confidence
        refs = list(chat_out.metric_refs or [])
        if violations:
            logger.warning(
                "Chat reconciliation violations report_id=%s: %s",
                report.id,
                violations,
            )
            answer = (
                "I could not ground that answer fully in the stored metrics. "
                "Please rephrase, or ask about a specific metric key from the report."
            )
            confidence = "insufficient_data"
            refs = []

        assistant = ReportChatMessage(
            report_id=report.id,
            role="assistant",
            content=answer,
            metric_refs=refs,
            confidence=confidence,
            created_by=user.id,
        )
        self.session.add(assistant)
        await self.session.commit()

        yield (
            "done",
            ReportChatResponse(
                messages=[
                    *[self._chat_public(m) for m in prior],
                    self._chat_public(user_msg),
                    self._chat_public(assistant),
                ],
                tool_trace=call.tool_trace or [],
            ),
        )

    async def chat_history(
        self, *, user: User, report_id: UUID
    ) -> ReportChatResponse:
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        messages = await self.chats.list_for_report(report_id=report.id)
        return ReportChatResponse(
            messages=[self._chat_public(m) for m in messages]
        )

    async def export_report(
        self, *, user: User, report_id: UUID, body: ExportRequest
    ) -> ExportPublic:
        require_org_editor(user)
        org_id = _require_org(user)
        from app.core.feature_flags import assert_org_flag

        await assert_org_flag(self.session, organization_id=org_id, key="exports")
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        survey = await self.surveys.get_for_org_meta(
            survey_id=report.survey_id, organization_id=org_id
        )
        survey_title = survey.title if survey is not None else "Survey"
        content_language = (
            getattr(survey, "content_language", None)
            if survey is not None
            else None
        ) or (report.metrics_snapshot or {}).get("content_language") or "en"

        md = self._report_markdown(report)
        safe_name = _SAFE_FILENAME.sub("_", (report.title or "report")).strip("_")[
            :60
        ] or "report"
        content_b64: str | None = None
        filename: str | None = None
        mime: str | None = None
        content_text: str | None = md

        generated_label = (
            report.created_at.strftime("%d %b %Y") if report.created_at else None
        )
        sections = list(report.sections or [])

        if body.type == "pdf":
            pdf_bytes = build_report_pdf(
                title=report.title,
                survey_title=survey_title,
                sections=sections,
                generated_label=generated_label,
                content_language=content_language,
            )
            content_b64 = base64.b64encode(pdf_bytes).decode("ascii")
            filename = f"{safe_name}.pdf"
            mime = "application/pdf"
            # Keep a short note in content_text for audit; binary lives in base64.
            content_text = f"PDF export ({len(pdf_bytes)} bytes)"
        elif body.type == "docx":
            docx_bytes = build_report_docx(
                title=report.title,
                survey_title=survey_title,
                sections=sections,
                generated_label=generated_label,
                content_language=content_language,
            )
            content_b64 = base64.b64encode(docx_bytes).decode("ascii")
            filename = f"{safe_name}.docx"
            mime = (
                "application/vnd.openxmlformats-officedocument."
                "wordprocessingml.document"
            )
            content_text = f"DOCX export ({len(docx_bytes)} bytes)"
        else:
            filename = f"{safe_name}.md"
            mime = "text/markdown;charset=utf-8"

        export = ExportRecord(
            report_id=report.id,
            survey_id=report.survey_id,
            type=body.type,
            status="completed",
            content_text=content_text,
            requested_by=user.id,
            completed_at=datetime.now(UTC),
        )
        self.session.add(export)
        await self.session.commit()
        await self.session.refresh(export)
        return ExportPublic(
            id=export.id,
            type=export.type,  # type: ignore[arg-type]
            status=export.status,
            content_text=export.content_text,
            content_base64=content_b64,
            filename=filename,
            mime_type=mime,
            file_url=export.file_url,
            created_at=export.created_at,
        )

    async def export_pack(
        self, *, user: User, report_id: UUID
    ) -> ExportPublic:
        """ZIP: PDF + DOCX + analytics CSV for donor handoff."""
        require_org_editor(user)
        org_id = _require_org(user)
        report = await self.reports.get_for_org(
            report_id=report_id, organization_id=org_id
        )
        if report is None:
            raise NotFoundError("Report not found")
        survey = await self.surveys.get_for_org_meta(
            survey_id=report.survey_id, organization_id=org_id
        )
        survey_title = survey.title if survey is not None else "Survey"
        content_language = (
            getattr(survey, "content_language", None)
            if survey is not None
            else None
        ) or (report.metrics_snapshot or {}).get("content_language") or "en"
        safe_name = _SAFE_FILENAME.sub("_", (report.title or "report")).strip("_")[
            :60
        ] or "report"
        generated_label = (
            report.created_at.strftime("%d %b %Y") if report.created_at else None
        )
        sections = list(report.sections or [])

        pdf_bytes = build_report_pdf(
            title=report.title,
            survey_title=survey_title,
            sections=sections,
            generated_label=generated_label,
            content_language=content_language,
        )
        docx_bytes = build_report_docx(
            title=report.title,
            survey_title=survey_title,
            sections=sections,
            generated_label=generated_label,
            content_language=content_language,
        )
        csv_export = await self.export_analytics_csv(
            user=user, survey_id=report.survey_id
        )
        csv_text = csv_export.content_text or ""

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr(f"{safe_name}-report.pdf", pdf_bytes)
            zf.writestr(f"{safe_name}-report.docx", docx_bytes)
            zf.writestr(f"{safe_name}-analytics.csv", csv_text.encode("utf-8"))
        zip_bytes = buf.getvalue()

        export = ExportRecord(
            report_id=report.id,
            survey_id=report.survey_id,
            type="zip",
            status="completed",
            content_text=f"ZIP export pack ({len(zip_bytes)} bytes)",
            requested_by=user.id,
            completed_at=datetime.now(UTC),
        )
        self.session.add(export)
        await self.session.commit()
        await self.session.refresh(export)
        return ExportPublic(
            id=export.id,
            type="zip",
            status=export.status,
            content_text=export.content_text,
            content_base64=base64.b64encode(zip_bytes).decode("ascii"),
            filename=f"{safe_name}-donor-pack.zip",
            mime_type="application/zip",
            file_url=export.file_url,
            created_at=export.created_at,
        )

    async def export_analytics_csv(
        self, *, user: User, survey_id: UUID
    ) -> ExportPublic:
        require_org_editor(user)
        survey = await self._owned_survey(user, survey_id)
        if survey.current_version_id is None:
            raise BadRequestError("Publish the survey before exporting analytics.")

        frame = await self.analytics._load_frame(  # noqa: SLF001
            user=user, survey_id=survey.id, filters=[]
        )
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            ["question_id", "question_text", "question_type", "label", "count", "percent"]
        )
        qids = distribution_question_ids(frame.questions, only=None)
        for qid in qids:
            dist = percent_distribution(frame, qid)
            for b in dist.buckets:
                writer.writerow(
                    [
                        str(dist.question_id),
                        dist.question_text,
                        dist.question_type,
                        b.label,
                        b.value,
                        b.percent,
                    ]
                )
        export = ExportRecord(
            survey_id=survey.id,
            type="csv",
            status="completed",
            content_text=buf.getvalue(),
            requested_by=user.id,
            completed_at=datetime.now(UTC),
        )
        self.session.add(export)
        await self.session.commit()
        await self.session.refresh(export)
        return ExportPublic(
            id=export.id,
            type="csv",
            status=export.status,
            content_text=export.content_text,
            file_url=None,
            created_at=export.created_at,
        )

    async def list_saved_analyses(
        self, *, user: User, survey_id: UUID
    ) -> list[SavedAnalysisPublic]:
        survey = await self._owned_survey(user, survey_id)
        rows = await self.saved.list_for_survey(survey_id=survey.id)
        return [
            SavedAnalysisPublic(
                id=r.id,
                survey_id=r.survey_id,
                name=r.name,
                filters=list(r.filters or []),
                chart_config=dict(r.chart_config)
                if isinstance(r.chart_config, dict)
                else None,
                created_at=r.created_at,
            )
            for r in rows
        ]

    async def create_saved_analysis(
        self, *, user: User, survey_id: UUID, body: SavedAnalysisCreate
    ) -> SavedAnalysisPublic:
        require_org_editor(user)
        survey = await self._owned_survey(user, survey_id)
        row = SavedAnalysis(
            survey_id=survey.id,
            created_by=user.id,
            name=body.name.strip(),
            filters=body.filters,
            chart_config=body.chart_config,
        )
        self.session.add(row)
        await self.session.commit()
        await self.session.refresh(row)
        return SavedAnalysisPublic(
            id=row.id,
            survey_id=row.survey_id,
            name=row.name,
            filters=list(row.filters or []),
            chart_config=dict(row.chart_config)
            if isinstance(row.chart_config, dict)
            else None,
            created_at=row.created_at,
        )

    async def delete_saved_analysis(
        self, *, user: User, survey_id: UUID, analysis_id: UUID
    ) -> None:
        require_org_editor(user)
        survey = await self._owned_survey(user, survey_id)
        row = await self.saved.get_by_id(analysis_id)
        if row is None or row.survey_id != survey.id:
            raise NotFoundError("Saved analysis view not found")
        await self.saved.delete(row)
        await self.session.commit()

    async def _resolve_saved_filters(
        self, *, survey_id: UUID, saved_analysis_id: UUID | None
    ) -> list[Any]:
        if saved_analysis_id is None:
            return []
        from app.schemas.analytics import AnalyticsFilter

        row = await self.saved.get_by_id(saved_analysis_id)
        if row is None or row.survey_id != survey_id:
            raise BadRequestError("Saved analysis view not found for this survey")
        filters: list[AnalyticsFilter] = []
        for raw in row.filters or []:
            if not isinstance(raw, dict):
                continue
            qid = raw.get("question_id") or raw.get("questionId")
            op = raw.get("op")
            if not qid or not op:
                continue
            try:
                filters.append(
                    AnalyticsFilter(
                        question_id=UUID(str(qid)),
                        op=op,
                        value=raw.get("value"),
                    )
                )
            except Exception:
                continue
        return filters

    async def _build_metrics_snapshot(
        self,
        *,
        user: User,
        survey_id: UUID,
        saved_analysis_id: UUID | None = None,
    ) -> dict[str, Any]:
        filters = await self._resolve_saved_filters(
            survey_id=survey_id, saved_analysis_id=saved_analysis_id
        )
        # Same filtered frame for KPIs and distributions — no mix of
        # unfiltered totals with filtered charts.
        summary = await self.analytics.summary(
            user=user, survey_id=survey_id, filters=filters
        )
        frame = await self.analytics._load_frame(  # noqa: SLF001
            user=user, survey_id=survey_id, filters=filters
        )
        qids = distribution_question_ids(frame.questions, only=None)
        distributions = []
        for qid in qids[:20]:
            dist = percent_distribution(frame, qid)
            distributions.append(
                {
                    "question_id": str(dist.question_id),
                    "question_text": dist.question_text,
                    "question_type": dist.question_type,
                    "total_responses": dist.total_responses,
                    "buckets": [
                        {
                            "label": b.label,
                            "value": b.value,
                            "percent": b.percent,
                            "filter_key": getattr(b, "filter_key", None),
                        }
                        for b in dist.buckets
                    ],
                }
            )
        metrics = [m.model_dump() for m in summary.metrics]
        for dist in distributions:
            for i, b in enumerate(dist["buckets"][:6]):
                key = f"q_{dist['question_id'][:8]}_b{i}"
                metrics.append(
                    {
                        "key": key,
                        "label": f"{dist['question_text'][:80]} — {b['label']}",
                        "value": b["percent"],
                        "unit": "percent",
                    }
                )
                metrics.append(
                    {
                        "key": f"{key}_count",
                        "label": f"{dist['question_text'][:80]} — {b['label']} (n)",
                        "value": b["value"],
                        "unit": "count",
                    }
                )

        snapshot: dict[str, Any] = {
            "survey_id": str(summary.survey_id),
            "survey_version_id": str(summary.survey_version_id),
            "generated_at": datetime.now(UTC).isoformat(),
            "response_count": summary.response_count,
            "metrics": metrics,
            "distributions": distributions,
            "qualitative_excerpts": [],
            "saved_analysis_id": str(saved_analysis_id)
            if saved_analysis_id
            else None,
            "filter_count": len(filters),
        }
        # Only surface completion/duration when summary metrics include them
        # (one-shot submits otherwise look like 100% / 0 min).
        metric_keys = {m.key for m in summary.metrics}
        if "completion_rate" in metric_keys:
            snapshot["completion_rate"] = summary.completion_rate
        if "avg_time" in metric_keys and summary.avg_completion_minutes is not None:
            snapshot["avg_completion_minutes"] = summary.avg_completion_minutes
        return snapshot

    async def _owned_survey(self, user: User, survey_id: UUID):
        org_id = _require_org(user)
        survey = await self.surveys.get_for_org(
            survey_id=survey_id, organization_id=org_id
        )
        if survey is None:
            # meta-only fallback for title when tree not needed
            survey = await self.surveys.get_for_org_meta(
                survey_id=survey_id, organization_id=org_id
            )
        if survey is None:
            raise NotFoundError("Survey not found")
        return survey

    async def _to_public_with_integrity(
        self,
        report: Report,
        *,
        survey_title: str,
        survey: Any,
        user: User,
    ) -> ReportPublic:
        snap = report.metrics_snapshot or {}
        meta = report.ai_generation_meta or {}
        sections = [
            ReportSectionPublic(
                id=str(s.get("id") or ""),
                title=str(s.get("title") or ""),
                content=str(s.get("content") or ""),
                metric_refs=list(s.get("metric_refs") or []),
            )
            for s in (report.sections or [])
        ]
        q_count = len(snap.get("distributions") or [])
        snapshot_n = int(snap.get("response_count") or 0)
        current_vid = getattr(survey, "current_version_id", None)
        matches_current = (
            current_vid is not None and report.survey_version_id == current_vid
        )

        live_n: int | None = None
        is_stale = False
        if matches_current and current_vid is not None:
            try:
                summary = await self.analytics.summary(
                    user=user, survey_id=report.survey_id
                )
                live_n = summary.response_count
                is_stale = live_n != snapshot_n
            except Exception:
                logger.debug(
                    "Could not compute live response count for report integrity",
                    exc_info=True,
                )

        integrity = ReportIntegrityPublic(
            matches_current_version=matches_current,
            is_stale=is_stale,
            snapshot_response_count=snapshot_n,
            live_response_count=live_n,
            snapshot_survey_version_id=report.survey_version_id,
            current_survey_version_id=current_vid,
        )

        return ReportPublic(
            id=report.id,
            survey_id=report.survey_id,
            survey_version_id=report.survey_version_id,
            survey_title=survey_title,
            title=report.title,
            audience=report.audience,  # type: ignore[arg-type]
            status=report.status,  # type: ignore[arg-type]
            model=meta.get("model"),
            stats=ReportStatsPublic(
                response_count=snapshot_n,
                completion_rate=float(snap.get("completion_rate") or 0),
                avg_completion_minutes=snap.get("avg_completion_minutes"),
                questions_count=q_count,
            ),
            sections=sections,
            integrity=integrity,
            created_at=report.created_at,
            updated_at=report.updated_at,
        )

    @staticmethod
    def _chat_public(m: ReportChatMessage) -> ReportChatMessagePublic:
        return ReportChatMessagePublic(
            id=m.id,
            role=m.role,  # type: ignore[arg-type]
            content=m.content,
            metric_refs=list(m.metric_refs or []),
            confidence=m.confidence,  # type: ignore[arg-type]
            created_at=m.created_at,
        )

    @staticmethod
    def _report_markdown(report: Report) -> str:
        parts = [f"# {report.title}", ""]
        for sec in report.sections or []:
            parts.append(f"## {sec.get('title') or ''}")
            parts.append("")
            parts.append(str(sec.get("content") or ""))
            parts.append("")
        return "\n".join(parts).strip() + "\n"
