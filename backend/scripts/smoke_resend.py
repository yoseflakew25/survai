#!/usr/bin/env python3
"""Send one test email via Resend using backend/.env settings.

Usage:
  cd backend && source .venv/bin/activate
  # Ensure RESEND_API_KEY is set in .env
  python scripts/smoke_resend.py you@example.com

Exits 0 on success. Uses EMAILS_FROM_* from settings.
Until survai.site is Verified in Resend, use EMAILS_FROM_EMAIL=onboarding@resend.dev
and send only to the email on your Resend account.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

# Allow `python scripts/smoke_resend.py` from backend/
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.services.email import EmailDeliveryError, email_delivery_configured, send_email


async def main(to_email: str) -> None:
    get_settings.cache_clear()
    settings = get_settings()
    if not email_delivery_configured():
        print(
            "FAIL: RESEND_API_KEY is empty (and SMTP is not enabled).\n"
            "Paste your re_… key into backend/.env as RESEND_API_KEY=… then retry.",
            file=sys.stderr,
        )
        sys.exit(1)

    from_addr = (settings.emails_from_email or "").strip()
    print(f"From: {settings.emails_from_name} <{from_addr}>")
    print(f"To:   {to_email}")
    print(f"Via:  Resend" if (settings.resend_api_key or "").strip() else "Via:  SMTP")

    try:
        await send_email(
            to_email=to_email,
            subject="SurvAI Resend smoke test",
            html_body=(
                "<p>SurvAI local Resend smoke test succeeded.</p>"
                "<p>If you received this, outbound mail is wired correctly.</p>"
            ),
            text_body=(
                "SurvAI local Resend smoke test succeeded.\n"
                "If you received this, outbound mail is wired correctly.\n"
            ),
        )
    except EmailDeliveryError as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        if "domain" in str(exc).lower() or "from" in str(exc).lower():
            print(
                "Hint: domain may still be verifying. Temporarily set\n"
                "  EMAILS_FROM_EMAIL=onboarding@resend.dev\n"
                "and send only to your Resend account email.",
                file=sys.stderr,
            )
        sys.exit(1)

    print("OK   Email accepted by Resend. Check the inbox (and spam).")


if __name__ == "__main__":
    if len(sys.argv) != 2 or "@" not in sys.argv[1]:
        print("Usage: python scripts/smoke_resend.py you@example.com", file=sys.stderr)
        sys.exit(2)
    asyncio.run(main(sys.argv[1].strip()))
