# Outbound email with Resend (`survai.site`)

Survai sends **all transactional email** through `backend/app/services/email.py`:

| Activity | Function |
| --- | --- |
| Signup verification OTP | `send_email_verification_otp` |
| Password reset OTP | `send_password_reset_otp` |
| Org team invite | `send_org_invite_email` |
| Lifecycle notifications (publish, close, responses, review, report) | `send_lifecycle_notification_email` |

**Delivery order**

1. **Resend** if `RESEND_API_KEY` is set (preferred for https://www.survai.site / Render)  
2. **SMTP** only if `SMTP_ENABLED=true` and SMTP credentials exist (local fallback)  
3. Otherwise: log the message to the API console (`dev_code` still returned in non-production)

Render’s free tier commonly **blocks outbound SMTP** (ports 25/465/587). Use Resend’s HTTPS API for production.

---

## 1. Create Resend account + API key

1. Sign up at [resend.com](https://resend.com).  
2. **API Keys** → Create → copy `re_…`.  
3. Store as `RESEND_API_KEY` in Render (and optionally local `.env`). Never commit the key.

---

## 2. Verify the `survai.site` domain

1. Resend → **Domains** → Add `survai.site`.  
2. Add the DNS records Resend shows (typically):

| Type | Name / host | Purpose |
| --- | --- | --- |
| MX | (as shown) | Receiving / bounce handling for the domain |
| TXT | (SPF) | Authorize Resend to send |
| TXT / CNAME | (DKIM) | Sign messages |
| TXT | (DMARC, recommended) | Policy for spoofing |

3. Wait until the domain status is **Verified**.  
4. Set the from address to a mailbox on that domain, e.g. `noreply@survai.site`.

Until the domain is verified you may send only to **your own Resend account email** using `EMAILS_FROM_EMAIL=onboarding@resend.dev`.

---

## 3. Production env (Render API)

Set these on the **API** service (not the frontend):

```bash
ENVIRONMENT=production
FRONTEND_URL=https://www.survai.site
CORS_ORIGINS=https://www.survai.site

RESEND_API_KEY=re_xxxxxxxx
EMAILS_FROM_EMAIL=noreply@survai.site
EMAILS_FROM_NAME=Survai
SMTP_ENABLED=false
```

Optional but recommended with split FE/API hosts:

```bash
COOKIE_SECURE=true
COOKIE_SAMESITE=none
COOKIE_DOMAIN=.survai.site
```

Frontend (Vercel or equivalent):

```bash
NEXT_PUBLIC_API_BASE_URL=https://<your-api-host>/api/v1
NEXT_PUBLIC_APP_URL=https://www.survai.site
```

Deep links in emails (verify, reset, invite) are built from `FRONTEND_URL` — it must be the public site origin, not localhost.

---

## 4. Local development

**Option A — no mail (default)**  
Leave `RESEND_API_KEY` empty. OTP appears in API logs / `dev_code` in JSON.

**Option B — Resend locally (preferred before Render)**  
1. Paste `RESEND_API_KEY=re_…` into `backend/.env`.  
2. After `survai.site` is **Verified** in Resend:
   `EMAILS_FROM_EMAIL=noreply@survai.site`  
   Until then: `EMAILS_FROM_EMAIL=onboarding@resend.dev` (only delivers to your Resend account email).  
3. Unit tests:
   ```bash
   cd backend && .venv/bin/pytest tests/test_email_delivery.py -q
   ```
4. Live smoke (one message):
   ```bash
   cd backend && .venv/bin/python scripts/smoke_resend.py you@example.com
   ```
5. Optional: start API + frontend and complete signup / forgot-password with a real inbox.

**Option C — SMTP fallback**  
`SMTP_ENABLED=true` plus host/user/password. Only used when `RESEND_API_KEY` is empty.

---

## 5. Smoke test

1. Deploy API with Resend vars.  
2. Register a new user with a real inbox you control.  
3. Confirm verification email arrives from `Survai <noreply@survai.site>`.  
4. Request password reset → OTP email.  
5. Invite a teammate → invite email with accept link on `https://www.survai.site/...`.

If Resend returns 403 domain / from errors: domain not verified, or `EMAILS_FROM_EMAIL` is not on that domain.

---

## 6. Code references

| Piece | Path |
| --- | --- |
| Send + Resend HTTP | `backend/app/services/email.py` |
| Settings | `backend/app/core/config.py` (`resend_api_key`, `emails_from_*`) |
| Auth OTP / reset | `backend/app/services/auth.py` |
| Invites | `backend/app/services/team.py` (or org invite service) |
| Lifecycle mail | `backend/app/services/notification.py` |
| Env templates | `backend/.env.example`, `backend/.env.production.example` |
