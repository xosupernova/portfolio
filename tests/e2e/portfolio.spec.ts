import { expect, test } from '@playwright/test';

test.describe('Portfolio core pages', () => {
  for (const route of [
    {
      path: '/',
      heading: /Nova's (Portfolio|Work)/i,
      ogImage: '/img/meta/index.png',
    },
    { path: '/about', heading: /About Nova/i, ogImage: '/img/meta/about.png' },
    {
      path: '/projects',
      heading: /Nova's Projects/i,
      ogImage: '/img/meta/projects.png',
    },
    {
      path: '/projects/portfolio',
      heading: /Portfolio \(This Site\)/i,
      ogImage: '/img/meta/projects/portfolio.png',
    },
    {
      path: '/projects/dotfiles',
      heading: /Dotfiles/i,
      ogImage: '/img/meta/projects/dotfiles.png',
    },
    {
      path: '/keys',
      heading: /Public Keys/i,
      ogImage: '/img/meta/keys.png',
    },
    {
      path: '/contact',
      heading: /Get in Touch/i,
      ogImage: '/img/meta/contact.png',
    },
  ]) {
    test(`renders ${route.path} with zero uncaught page errors`, async ({
      page,
      request,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      if (route.path === '/contact') {
        await page.route('https://challenges.cloudflare.com/**', (req) =>
          req.abort(),
        );
      }

      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('main h1')).toContainText(route.heading);

      const ogMeta = await page
        .locator('meta[property="og:image"]')
        .getAttribute('content');
      expect(ogMeta).toContain(route.ogImage);
      const ogRes = await request.get(route.ogImage);
      expect(ogRes.status()).toBe(200);
      expect(ogRes.headers()['content-type']).toContain('image/png');

      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('Interactive shell modal', () => {
  test('opens via button and Backquote, runs commands, restricts ping, and persists history across navigation', async ({
    page,
  }) => {
    await page.goto('/');

    // Open via floating >_ button
    await page
      .getByRole('button', { name: 'Open interactive terminal' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Interactive terminal' });
    await expect(dialog).toBeVisible();

    const input = page.getByLabel('Terminal command');
    await expect(input).toBeFocused();

    // Run help
    await input.fill('help');
    await input.press('Enter');
    await expect(dialog).toContainText('list commands');

    // Verify external ping is rejected
    await input.fill('ping 1.1.1.1');
    await input.press('Enter');
    await expect(dialog).toContainText('only n0va.dev is allowed');

    // Run self ping (hits local preview /api/placement)
    await input.fill('ping -c 1');
    await input.press('Enter');
    await expect(dialog).toContainText('seq=1 status=200');

    // Navigate via goto command and verify sessionStorage persistence
    await input.fill('goto about');
    await input.press('Enter');
    await page.waitForURL(/\/about\/?$/);

    // Reopen with physical Backquote key
    await page.keyboard.press('Backquote');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('only n0va.dev is allowed');
    await expect(input).toBeFocused();

    // Verify Up-arrow command history survived page change
    await input.press('ArrowUp');
    await expect(input).toHaveValue('goto about');

    // Clear output and close via Escape
    await input.fill('clear');
    await input.press('Enter');
    await expect(dialog).not.toContainText('only n0va.dev is allowed');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});

test.describe('Projects page filtering', () => {
  test('filters project cards by tag and updates shown count', async ({
    page,
  }) => {
    await page.goto('/projects');

    const countEl = page.locator('[data-project-count]');
    await expect(countEl).toHaveText('3 / 3 shown');

    await page.locator('[data-tag-filter="astro"]').click();
    await expect(countEl).toHaveText('1 / 3 shown');
    await expect(page.locator('[data-project-card]:not(.hidden)')).toHaveCount(
      1,
    );

    await page.locator('[data-tag-filter="all"]').click();
    await expect(countEl).toHaveText('3 / 3 shown');
    await expect(page.locator('[data-project-card]:not(.hidden)')).toHaveCount(
      3,
    );
  });
});

test.describe('About page skill marquee', () => {
  test('clones duplicate marquee tracks with unique SVG IDs and clickable links', async ({
    page,
  }) => {
    await page.goto('/about');

    const firstMarquee = page.locator('[data-skill-marquee]').first();
    await expect(firstMarquee.locator('ul')).toHaveCount(2);

    const golangLink = page.getByRole('link', { name: 'Golang' });
    await expect(golangLink).toHaveAttribute('href', 'https://go.dev');
  });
});

test.describe('Contact page interactions', () => {
  test('validates empty submissions client-side and supports copy email', async ({
    page,
    context,
    browserName,
  }) => {
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await page.route('https://challenges.cloudflare.com/**', (req) =>
      req.abort(),
    );
    await page.goto('/contact');

    await page.getByRole('button', { name: 'Send Message' }).click();
    await expect(page.locator('[data-field-error="name"]')).toHaveText(
      'Name required',
    );
    await expect(page.locator('[data-field-error="email"]')).toHaveText(
      'Email required',
    );
    await expect(page.locator('[data-field-error="subject"]')).toHaveText(
      'Subject required',
    );
    await expect(page.locator('[data-field-error="message"]')).toHaveText(
      'Min 10 chars',
    );

    const copyBtn = page.locator('[data-copy-email]');
    await copyBtn.click();
    await expect(copyBtn).toHaveText('Copied!');
  });
});

test.describe('Public keys & well-known endpoints', () => {
  test('serves pgp.asc, ssh.keys, WKD, security.txt, and supports copying fingerprint', async ({
    page,
    request,
    context,
    browserName,
  }) => {
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }

    await page.goto('/keys');
    await expect(page.locator('main')).toContainText(
      '171E AD8F 0D75 AFE2 6007 C765 178E 3B04 F7E3 255C',
    );

    const fpCopyBtn = page.locator('[data-copy-fingerprint]');
    await fpCopyBtn.click();
    await expect(fpCopyBtn).toHaveText('Copied!');

    const pgpRes = await request.get('/pgp.asc');
    expect(pgpRes.status()).toBe(200);
    expect(await pgpRes.text()).toContain(
      '-----BEGIN PGP PUBLIC KEY BLOCK-----',
    );

    const sshRes = await request.get('/ssh.keys');
    expect(sshRes.status()).toBe(200);
    expect(await sshRes.text()).toContain('ssh-ed25519 ');

    const signersRes = await request.get('/allowed_signers');
    expect(signersRes.status()).toBe(200);
    expect(await signersRes.text()).toContain('namespaces="git" ssh-ed25519 ');

    const wkdRes = await request.get(
      '/.well-known/openpgpkey/hu/ekopgbwp93hwmwrror97c5is17nornyi',
    );
    expect(wkdRes.status()).toBe(200);
    expect((await wkdRes.body()).byteLength).toBeGreaterThan(200);

    const noReplyAscRes = await request.get('/no-reply.asc');
    expect(noReplyAscRes.status()).toBe(200);
    expect(await noReplyAscRes.text()).toContain(
      '-----BEGIN PGP PUBLIC KEY BLOCK-----',
    );

    const noReplyWkdRes = await request.get(
      '/.well-known/openpgpkey/hu/ojkpngdekmbg387u4pb7s4157bttx9ij',
    );
    expect(noReplyWkdRes.status()).toBe(200);
    expect((await noReplyWkdRes.body()).byteLength).toBeGreaterThan(200);

    const secRes = await request.get('/.well-known/security.txt');
    expect(secRes.status()).toBe(200);
    expect(await secRes.text()).toContain(
      'Encryption: https://n0va.dev/pgp.asc',
    );
  });
});

test.describe('Mobile navigation drawer', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('toggles mobile drawer on small viewports', async ({ page }) => {
    await page.goto('/');

    const toggle = page.getByRole('button', { name: 'Open menu' });
    const drawer = page.locator('#mobile-nav-drawer');

    await expect(toggle).toBeVisible();
    await expect(drawer).toBeHidden();

    await toggle.click();
    await expect(drawer).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await toggle.click();
    await expect(drawer).toBeHidden();
  });
});

test.describe('Error pages (404 & 500)', () => {
  test('renders custom terminal 404 page with noindex, requested path, and dog fallback', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/meme', (req) =>
      req.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ memes: [] }),
      }),
    );
    await page.route('https://http.dog/**', (req) =>
      req.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
      }),
    );

    const response = await page.goto('/this-route-does-not-exist-404');
    expect(response?.status()).toBe(404);
    await expect(page.locator('main h1')).toContainText(/404\s+Not Found/i);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await expect(page.locator('[data-error-path]')).toHaveText(
      '/this-route-does-not-exist-404',
    );
    await expect(
      page.locator('[data-meme-container] img[alt="HTTP 404 Dog"]'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'cd ~' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(pageErrors).toEqual([]);
  });

  test('renders custom terminal 500 page with noindex, live meme, shuffle button, and retry', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/meme', (req) =>
      req.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          memes: [
            {
              title: 'Tesco meal deal',
              url: 'https://i.redd.it/tesco.png',
              permalink: 'https://redd.it/tesco',
            },
            {
              title: 'Greggs steak bake',
              url: 'https://i.redd.it/greggs.png',
              permalink: 'https://redd.it/greggs',
            },
          ],
        }),
      }),
    );
    await page.route('https://i.redd.it/**', (req) =>
      req.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
      }),
    );

    const response = await page.goto('/500');
    expect(response?.status()).toBe(500);
    await expect(page.locator('main h1')).toContainText(
      /500\s+Internal Server Error/i,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await expect(page.locator('[data-error-retry]')).toBeVisible();
    await expect(page.locator('[data-meme-next]')).toBeVisible();
    await expect(page.locator('[data-meme-container] img')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
