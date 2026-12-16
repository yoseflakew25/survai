"""Email provider selection — Resend preferred over SMTP."""

from __future__ import annotations

from email.message import EmailMessage
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services import email as email_svc


@pytest.mark.asyncio
async def test_send_email_prefers_resend_when_key_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = MagicMock()
    settings.emails_from_email = "noreply@survai.site"
    settings.emails_from_name = "Survai"
    settings.resend_api_key = "re_test_key"
    settings.smtp_enabled = True
    settings.smtp_user = "smtp@example.com"
    settings.smtp_password = "secret"
    settings.smtp_host = "smtp.example.com"
    settings.smtp_port = 587
    settings.smtp_tls = True

    def _settings():
        return settings

    _settings.cache_clear = lambda: None  # type: ignore[attr-defined]
    monkeypatch.setattr(email_svc, "get_settings", _settings)

    resend = AsyncMock()
    smtp = AsyncMock()
    monkeypatch.setattr(email_svc, "_send_via_resend", resend)
    monkeypatch.setattr(email_svc, "_send_via_smtp", smtp)
    monkeypatch.setattr(email_svc, "_attach_logo", lambda _m: None)

    await email_svc.send_email(
        to_email="user@example.com",
        subject="Test",
        html_body="<p>Hi</p>",
        text_body="Hi",
    )

    resend.assert_awaited_once()
    smtp.assert_not_awaited()
    assert resend.await_args.kwargs["from_email"] == "Survai <noreply@survai.site>"
    assert resend.await_args.kwargs["api_key"] == "re_test_key"


@pytest.mark.asyncio
async def test_send_email_uses_smtp_when_resend_absent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = MagicMock()
    settings.emails_from_email = "dev@example.com"
    settings.emails_from_name = "Survai"
    settings.resend_api_key = ""
    settings.smtp_enabled = True
    settings.smtp_user = "smtp@example.com"
    settings.smtp_password = "secret"
    settings.smtp_host = "smtp.example.com"
    settings.smtp_port = 587
    settings.smtp_tls = True

    def _settings():
        return settings

    _settings.cache_clear = lambda: None  # type: ignore[attr-defined]
    monkeypatch.setattr(email_svc, "get_settings", _settings)

    resend = AsyncMock()
    smtp = AsyncMock()
    monkeypatch.setattr(email_svc, "_send_via_resend", resend)
    monkeypatch.setattr(email_svc, "_send_via_smtp", smtp)
    monkeypatch.setattr(email_svc, "_attach_logo", lambda _m: None)

    await email_svc.send_email(
        to_email="user@example.com",
        subject="Test",
        html_body="<p>Hi</p>",
        text_body="Hi",
    )

    smtp.assert_awaited_once()
    resend.assert_not_awaited()
    assert isinstance(smtp.await_args.args[0], EmailMessage)


def test_email_delivery_configured_resend(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = MagicMock()
    settings.resend_api_key = "re_x"
    settings.smtp_enabled = False
    settings.smtp_user = ""
    settings.smtp_password = ""
    settings.smtp_host = ""
    monkeypatch.setattr(email_svc, "get_settings", lambda: settings)
    assert email_svc.email_delivery_configured() is True


def test_email_delivery_configured_smtp_requires_enabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = MagicMock()
    settings.resend_api_key = ""
    settings.smtp_enabled = False
    settings.smtp_user = "u@example.com"
    settings.smtp_password = "secret"
    settings.smtp_host = "smtp.example.com"
    monkeypatch.setattr(email_svc, "get_settings", lambda: settings)
    assert email_svc.email_delivery_configured() is False
