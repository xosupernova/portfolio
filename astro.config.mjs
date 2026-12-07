// @ts-check
import { execSync } from 'node:child_process';
import process from 'node:process';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

function resolveBuildCommitSha() {
  const fromEnv =
    process.env.WORKERS_CI_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    '';
  if (/^[0-9a-f]{7,40}$/i.test(fromEnv.trim())) {
    return fromEnv.trim();
  }
  try {
    return execSync('git rev-parse HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

const buildCommitSha = resolveBuildCommitSha();

// https://astro.build/config
export default defineConfig({
  site: 'https://n0va.dev',
  // Remove if you want Astro Sessions backed by Cloudflare KV
  session: false,
  markdown: {
    syntaxHighlight: 'prism',
  },
  security: {
    csp: {
      scriptDirective: {
        resources: ["'self'", 'https://challenges.cloudflare.com'],
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
      directives: [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "img-src 'self' https://i.scdn.co https://opengraph.githubassets.com https://http.dog https://i.redd.it https://preview.redd.it https://i.imgur.com data:",
        "font-src 'self'",
        "connect-src 'self' https://challenges.cloudflare.com",
        'frame-src https://challenges.cloudflare.com',
        "form-action 'self'",
        "require-trusted-types-for 'script'",
        'trusted-types default',
      ],
    },
  },
  adapter: cloudflare({
    imageService: 'compile',
  }),
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !/\/(404|500)\/?$/.test(page),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    define: {
      __BUILD_COMMIT_SHA__: JSON.stringify(buildCommitSha),
    },
  },
});
