# Security policy

## Supported versions

Security fixes are accepted against the default branch (`main` / `master`).
If you are self-hosting an older commit, please reproduce against the latest
default branch before reporting.

## Reporting a vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Please report privately via one of:

1. **GitHub Security Advisories** — use *Report a vulnerability* on this
   repository (preferred when enabled).
2. **Email** — contact the maintainers listed in the repository profile /
   organization, with subject `[Survai security]`.

Include, when possible:

- Affected component (`backend/`, `frontend/`, auth, AI gateway, etc.)
- Steps to reproduce or a proof of concept
- Impact (data access, privilege escalation, SSRF, secret exposure, …)
- Your preferred credit name (or request anonymity)

## What to expect

- We aim to acknowledge valid reports within **7 days**.
- We will work with you on a fix timeline before any public disclosure.
- Please give us a reasonable window (typically **90 days**) before publishing
  details, unless we agree otherwise.

## Out of scope (usually)

- Denial of service from unbounded legitimate traffic
- Reports that require physical access or a compromised workstation
- Missing security headers without a demonstrated exploit path
- Vulnerabilities only present with intentionally insecure local defaults
  (e.g. weak `JWT_SECRET_KEY` in `ENVIRONMENT=development`)

## Hardening notes for self-hosters

- Set `ENVIRONMENT=production` and strong `JWT_SECRET_KEY` /
  `FIRST_SUPERUSER_PASSWORD` (the API refuses weak defaults in production).
- Use HTTPS public `FRONTEND_URL` / `CORS_ORIGINS` (no localhost in production).
- Keep `CFA_SANDBOX_API_KEY`, `GEMINI_API_KEY`, SMTP/Resend, and DB credentials
  in a secret store — never commit `.env` files.
- Treat org assistant / report AI features as untrusted LLM output; enforce
  allowlists and do not grant write tools without review.
