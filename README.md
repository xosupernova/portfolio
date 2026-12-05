# n0va.dev — Nova Bowley's Portfolio

[![CI Tests](https://github.com/xosupernova/portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/xosupernova/portfolio/actions/workflows/ci.yml)
[![Lighthouse CI](https://github.com/xosupernova/portfolio/actions/workflows/lighthouse.yml/badge.svg)](https://github.com/xosupernova/portfolio/actions/workflows/lighthouse.yml)

Personal portfolio for **Nova Bowley**, live at **[n0va.dev](https://n0va.dev)**. Built with **Astro 7**, **Tailwind CSS v4**, and **Cloudflare Workers**.

> Looking for the previous TanStack Start + React version? It is archived on the [`v1`](https://github.com/xosupernova/portfolio/tree/v1) branch (`v1-tanstack` tag).

## Features

- **Terminal-inspired UI & interactive shell** — press `` ` ``, `Ctrl+K`, or click `>_` to open the terminal overlay (`help`, `ls`, `cat`, `goto`, `ping` to `n0va.dev`, theme toggle, and `sessionStorage`-persisted scrollback + command history).
- **Spotify Now Playing** — live track widget backed by `/api/now-playing`, Cloudflare KV caching (`spotify:last-track`), browser `localStorage` fallback, and square studio-album cover resolution for Spotify Music Videos.
- **Hardened contact form** — Zod-validated `/api/contact` endpoint protected by Cloudflare Turnstile and Cloudflare KV rate limiting, forwarding submissions to a Discord webhook.
- **Security & performance first** — Astro 7 CSP with hashed inline scripts and Trusted Types, strict security headers (`public/_headers`), static prerendering for content pages, and self-hosted preloaded WOFF2 fonts.
- **MDX content collections** — project write-ups under `src/content/projects/` with client-side tag filtering on `/projects`.

## Tech Stack

- **Framework:** [Astro 7](https://astro.build) (`@astrojs/cloudflare`, `@astrojs/mdx`, `@astrojs/sitemap`)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com) (`@tailwindcss/vite`)
- **Runtime & Storage:** [Cloudflare Workers](https://workers.cloudflare.com), Cloudflare KV (`RATE_LIMIT_KV`, `COMMIT_KV`), [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/)
- **Testing & Quality:** [Vitest](https://vitest.dev) (unit & API tests), [Playwright](https://playwright.dev) (Chromium, Firefox, WebKit, Mobile Chrome, Mobile Safari), [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci), ESLint, Prettier, TypeScript

## Project Structure

```text
.
├── .github/workflows/       # CI Tests (Vitest + Playwright) and Lighthouse CI
├── public/                  # Static assets, preloaded fonts, and _headers
├── scripts/                 # Build-time OG image generator & PageSpeed Insights CLI
├── src/
│   ├── components/          # Astro UI components (ShellModal, NowPlaying, ContactForm, ...)
│   ├── content/             # MDX content collection (projects)
│   ├── data/                # Site config, socials, focus areas, and skill groups
│   ├── layouts/             # BaseLayout (CSP, theme init, header, footer, shell modal)
│   ├── lib/                 # Iconify & custom SVG icon loaders
│   ├── pages/
│   │   ├── api/             # Server endpoints (/api/now-playing, /api/contact, /api/commit, /api/placement)
│   │   ├── projects/        # Projects index & dynamic [slug] pages
│   │   └── *.astro          # Home, About, Contact, 404, robots.txt
│   └── styles/              # Tailwind v4 entry & custom styles
├── tests/
│   ├── e2e/                 # Playwright cross-browser & mobile specs
│   ├── mocks/               # Cloudflare Workers & in-memory KV mocks
│   └── unit/                # Vitest unit & API route tests
├── astro.config.mjs         # Astro, Cloudflare adapter, and CSP config
└── wrangler.toml            # Worker bindings, observability, and public [vars]
```

## API Endpoints

| Route              | Method | Description                                                                                     |
| :----------------- | :----- | :---------------------------------------------------------------------------------------------- |
| `/api/now-playing` | `GET`  | Fetches current/recent Spotify track with KV cache fallback (`COMMIT_KV`)                       |
| `/api/contact`     | `POST` | Validates payload, checks Turnstile + KV rate limit (`RATE_LIMIT_KV`), posts to Discord webhook |
| `/api/commit`      | `GET`  | Returns latest GitHub commit metadata cached in `COMMIT_KV`                                     |
| `/api/placement`   | `GET`  | Returns Cloudflare Worker colo/placement info (used by the shell `ping` command)                |

## Local Development

### Prerequisites

- **Node.js** `>= 22.23.4`
- **pnpm** `12.26.0` (managed via `packageManager` / `mise.toml`)

### Setup

1. Install dependencies:

   ```sh
   pnpm install
   ```

2. Create local Worker secrets from the example file (never commit `.dev.vars`):

   ```sh
   cp .dev.vars.example .dev.vars
   ```

   Populate the secrets you need locally:
   - `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` — Spotify Now Playing widget
   - `DISCORD_WEBHOOK`, `TURNSTILE_SECRET` — `/api/contact` submissions
   - `GITHUB_TOKEN` — optional higher GitHub API rate limit for `/api/commit`

   Non-secret public variables live under `[vars]` in `wrangler.toml`.

3. Start the dev server:

   ```sh
   pnpm run dev
   ```

## Commands

| Command                                                         | Action                                                                      |
| :-------------------------------------------------------------- | :-------------------------------------------------------------------------- |
| `pnpm run dev`                                                  | Start the local Astro dev server (`http://localhost:4321`)                  |
| `pnpm run og`                                                   | Generate per-page 1200×630 Open Graph PNGs into `public/img/meta/`          |
| `pnpm run build`                                                | Generate OG images & Wrangler types, run `astro check`, and build `./dist/` |
| `pnpm run preview`                                              | Preview the production Cloudflare Workers build locally                     |
| `pnpm run deploy`                                               | Build and deploy to Cloudflare Workers via Wrangler                         |
| `pnpm run check`                                                | Run `wrangler types` and `astro check`                                      |
| `pnpm run lint` / `pnpm run lint:fix`                           | Run ESLint across the repository                                            |
| `pnpm run format` / `pnpm run format:check`                     | Format or verify formatting with Prettier                                   |
| `pnpm run test`                                                 | Run all Vitest unit/API tests and Playwright E2E tests                      |
| `pnpm run test:unit` / `pnpm run test:unit:watch`               | Run Vitest unit & API tests                                                 |
| `pnpm run test:e2e` / `pnpm run test:e2e:ui`                    | Run Playwright E2E tests (filter with `--project=chromium`)                 |
| `pnpm run test:lighthouse` / `pnpm run test:lighthouse:desktop` | Run Lighthouse CI locally (mobile or desktop preset)                        |
| `pnpm run test:pagespeed`                                       | Query live PageSpeed Insights scores for `n0va.dev`                         |

> First-time Playwright setup: install browser binaries once with `pnpm exec playwright install chromium firefox webkit`.

## Deployment

Production deploys to **Cloudflare Workers** using `wrangler.toml`:

- Configure Worker secrets in Cloudflare (`wrangler secret put <NAME>`) for the keys listed in `.dev.vars.example`.
- Ensure the `RATE_LIMIT_KV` and `COMMIT_KV` KV namespaces exist and match `wrangler.toml`.
- Deploy with `pnpm run deploy`.

## License

- **Source code:** Licensed under the [MIT License](./LICENSE.md).
- **Personal content & media:** All Rights Reserved — see [LICENSE-CONTENT.md](./LICENSE-CONTENT.md).
- **Third-party software:** See [NOTICE.md](./NOTICE.md).
- **Security policy:** See [SECURITY.md](./SECURITY.md).
