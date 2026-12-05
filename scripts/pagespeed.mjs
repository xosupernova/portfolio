#!/usr/bin/env node
import process from 'node:process';

try {
  process.loadEnvFile?.('.env');
} catch {
  // .env is optional
}

const DEFAULT_ORIGIN = 'https://n0va.dev';
const DEFAULT_PATHS = ['/', '/about', '/projects', '/contact'];
const THRESHOLDS = {
  performance: 90,
  accessibility: 95,
  'best-practices': 95,
  seo: 95,
};

const args = process.argv.slice(2);
let origin = DEFAULT_ORIGIN;
let strategies = ['mobile', 'desktop'];
const customPaths = [];

for (const arg of args) {
  if (arg.startsWith('--url=')) {
    origin = arg.slice('--url='.length).replace(/\/+$/, '');
  } else if (arg.startsWith('--strategy=')) {
    const val = arg.slice('--strategy='.length).toLowerCase();
    if (val === 'mobile' || val === 'desktop') strategies = [val];
    else if (val === 'all') strategies = ['mobile', 'desktop'];
  } else if (arg.startsWith('/')) {
    customPaths.push(arg);
  }
}

const paths = customPaths.length > 0 ? customPaths : DEFAULT_PATHS;
const apiKey = process.env.PAGESPEED_API_KEY?.trim() || '';

async function auditPage(url, strategy) {
  const endpoint = new URL(
    'https://www.googleapis.com/pagespeedonline/v5/runPagespeed',
  );
  endpoint.searchParams.set('url', url);
  endpoint.searchParams.set('strategy', strategy);
  for (const cat of ['performance', 'accessibility', 'best-practices', 'seo']) {
    endpoint.searchParams.append('category', cat);
  }
  if (apiKey) {
    endpoint.searchParams.set('key', apiKey);
  }

  const res = await fetch(endpoint);
  if (res.status === 429) {
    throw new Error(
      'Google PageSpeed Insights API returned 429 (rate limited). Set PAGESPEED_API_KEY to raise the quota.',
    );
  }
  if (!res.ok) {
    throw new Error(`PageSpeed API error ${res.status} for ${url}`);
  }

  const data = await res.json();
  const lr = data.lighthouseResult;
  const scores = {};
  for (const key of Object.keys(THRESHOLDS)) {
    scores[key] = Math.round((lr?.categories?.[key]?.score ?? 0) * 100);
  }

  const audits = lr?.audits ?? {};
  const failedAudits = [];
  for (const catKey of Object.keys(THRESHOLDS)) {
    const cat = lr?.categories?.[catKey];
    if (!cat || (cat.score ?? 1) >= 1) continue;
    for (const ref of cat.auditRefs ?? []) {
      const a = audits[ref.id];
      if (
        a &&
        a.score !== null &&
        a.score < 1 &&
        a.scoreDisplayMode !== 'notApplicable' &&
        a.scoreDisplayMode !== 'informative'
      ) {
        failedAudits.push({
          category: catKey,
          id: a.id,
          title: a.title,
          displayValue: a.displayValue ?? '',
          items: (a.details?.items ?? []).slice(0, 5),
        });
      }
    }
  }

  return {
    url,
    scores,
    failedAudits,
    fcp: audits['first-contentful-paint']?.displayValue ?? 'n/a',
    lcp: audits['largest-contentful-paint']?.displayValue ?? 'n/a',
    tbt: audits['total-blocking-time']?.displayValue ?? 'n/a',
    cls: audits['cumulative-layout-shift']?.displayValue ?? 'n/a',
  };
}

let failed = false;

for (const strategy of strategies) {
  console.log(
    `\nRunning PageSpeed Insights (${strategy}) against ${origin} (${paths.length} page${paths.length === 1 ? '' : 's'})...\n`,
  );

  for (const path of paths) {
    const fullUrl = `${origin}${path}`;
    try {
      const result = await auditPage(fullUrl, strategy);
      const { scores } = result;
      const breaches = Object.entries(THRESHOLDS).filter(
        ([key, min]) => scores[key] < min,
      );
      const status = breaches.length === 0 ? 'PASS' : 'FAIL';
      if (breaches.length > 0) failed = true;

      console.log(
        `[${status}] (${strategy}) ${result.url}\n` +
          `       Perf: ${scores.performance} | A11y: ${scores.accessibility} | BP: ${scores['best-practices']} | SEO: ${scores.seo}\n` +
          `       FCP: ${result.fcp} | LCP: ${result.lcp} | TBT: ${result.tbt} | CLS: ${result.cls}`,
      );
      if (breaches.length > 0) {
        console.log(
          `       Below threshold: ${breaches.map(([k, min]) => `${k} (${scores[k]} < ${min})`).join(', ')}`,
        );
      }
      for (const fa of result.failedAudits) {
        const extra = fa.displayValue ? ` (${fa.displayValue})` : '';
        console.log(`       - [${fa.category}] ${fa.id}: ${fa.title}${extra}`);
        for (const item of fa.items) {
          const snippet =
            item.text ??
            item.href ??
            item.url ??
            item.node?.snippet ??
            JSON.stringify(item);
          console.log(`           • ${snippet}`);
        }
      }
    } catch (err) {
      failed = true;
      console.error(
        `[ERROR] (${strategy}) ${fullUrl}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

if (failed) {
  process.exitCode = 1;
}
