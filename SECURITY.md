# Security Policy

## Supported Versions

Security fixes are applied only to the live deployment on the `master` branch (`https://n0va.dev`).

| Version / Branch                             | Supported |
| :------------------------------------------- | :-------: |
| `master` (v2 — Astro 7 + Cloudflare Workers) |    Yes    |
| `v1` / `v1-tanstack` (archived legacy site)  |    No     |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues, pull requests, or discussions.

Instead, report them privately via either:

1. **GitHub Private Vulnerability Reporting (preferred):** [Open a security advisory](https://github.com/xosupernova/portfolio/security/advisories/new)
2. **Email:** `me@n0va.dev` with the subject line `[Security] <short summary>` (optionally encrypted with [OpenPGP key `6AAB3566B01C8DB3`](https://n0va.dev/pgp.asc) — fingerprint `3216 DC48 7156 0B2E CAA1 11F7 6AAB 3566 B01C 8DB3`, also listed at `https://n0va.dev/keys`)

Please include:

- A clear description of the vulnerability and its potential impact.
- Step-by-step reproduction instructions, affected URL/endpoint, or a minimal proof of concept.
- Any relevant browser, request/response headers, or environment details.

## Response & Disclosure

- **Acknowledgement:** You can expect an initial response within **72 hours**.
- **Triage & Updates:** Validated issues will be prioritized and patched as quickly as practical, with status updates as the fix progresses.
- **Coordinated Disclosure:** Please allow reasonable time for a fix to be deployed to `n0va.dev` before publishing details. Credit will be given in the advisory if desired.

## Security Controls

This site maintains several defense-in-depth measures:

- Content Security Policy (CSP) with hashed inline scripts and Trusted Types (`astro.config.mjs`).
- Strict transport and framing headers (`Strict-Transport-Security`, `Cross-Origin-Opener-Policy`, `X-Frame-Options`, `frame-ancestors 'none'`) via `public/_headers`.
- Cloudflare Turnstile verification and Cloudflare KV rate limiting on `POST /api/contact`.
- Automated dependency auditing (Dependabot / `pnpm audit`) and CI verification on every push.

## Out of Scope

- Rate-limit testing, stress testing, or denial-of-service attacks against `n0va.dev`.
- Issues originating solely from third-party services (e.g., Cloudflare Turnstile, Spotify Web API, Discord webhooks, GitHub API) without a flaw in this repository.
- Findings requiring physical access, social engineering, or compromised user browser extensions.
