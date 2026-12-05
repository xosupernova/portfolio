import { Buffer } from 'node:buffer';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'img', 'meta');
const PROJECTS_CONTENT_DIR = path.join(ROOT, 'src', 'content', 'projects');
const FONTS_DIR = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
);

const WIDTH = 1200;
const HEIGHT = 630;

function h(type, props = {}, ...children) {
  const flat = children
    .flat(Infinity)
    .filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...props,
      children:
        flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat,
    },
  };
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  let currentListKey = null;

  for (const line of match[1].split(/\r?\n/)) {
    const listMatch = line.match(/^\s*-\s+(.+)$/);
    if (listMatch && currentListKey) {
      data[currentListKey].push(stripQuotes(listMatch[1].trim()));
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kvMatch) continue;
    const [, key, rawVal] = kvMatch;
    const val = rawVal.trim();

    if (val === '') {
      data[key] = [];
      currentListKey = key;
    } else if (val === 'true') {
      data[key] = true;
      currentListKey = null;
    } else if (val === 'false') {
      data[key] = false;
      currentListKey = null;
    } else {
      data[key] = stripQuotes(val);
      currentListKey = null;
    }
  }

  return data;
}

function stripQuotes(str) {
  if (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    return str.slice(1, -1);
  }
  return str;
}

function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
}

function buildOgTree({
  windowTitle,
  command,
  heading,
  accent,
  description,
  tags = [],
  routePath,
  avatarDataUri,
}) {
  return h(
    'div',
    {
      style: {
        width: `${WIDTH}px`,
        height: `${HEIGHT}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#09090b',
        backgroundImage:
          'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(99, 102, 241, 0.28), transparent 70%)',
        fontFamily: 'JetBrains Mono',
        color: '#f4f4f5',
      },
    },
    h(
      'div',
      {
        style: {
          width: `${WIDTH - 88}px`,
          height: `${HEIGHT - 88}px`,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '24px',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          backgroundColor: '#0f1016',
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.65)',
          overflow: 'hidden',
        },
      },
      // Window title bar
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 28px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
          h('div', {
            style: {
              width: '14px',
              height: '14px',
              borderRadius: '9999px',
              backgroundColor: '#f43f5e',
            },
          }),
          h('div', {
            style: {
              width: '14px',
              height: '14px',
              borderRadius: '9999px',
              backgroundColor: '#f59e0b',
            },
          }),
          h('div', {
            style: {
              width: '14px',
              height: '14px',
              borderRadius: '9999px',
              backgroundColor: '#10b981',
            },
          }),
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: '18px',
              color: '#a1a1aa',
            },
          },
          windowTitle,
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: '16px',
              color: '#818cf8',
              fontWeight: 700,
            },
          },
          'n0va.dev',
        ),
      ),

      // Main body
      h(
        'div',
        {
          style: {
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '38px 44px 34px',
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '20px' } },
          // Prompt line
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '20px',
                color: '#a1a1aa',
              },
            },
            h(
              'span',
              { style: { color: '#34d399', fontWeight: 700 } },
              'nova@n0va.dev:~$',
            ),
            h('span', { style: { color: '#e4e4e7' } }, command),
          ),

          // Title
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                gap: '16px',
                fontSize: heading.length > 22 ? '48px' : '58px',
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: '-0.02em',
                color: '#ffffff',
              },
            },
            h('span', {}, heading),
            accent ? h('span', { style: { color: '#818cf8' } }, accent) : null,
          ),

          // Description
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: '23px',
                lineHeight: 1.45,
                color: '#a1a1aa',
                maxWidth: '980px',
              },
            },
            truncate(description, 125),
          ),

          // Tags
          tags.length > 0
            ? h(
                'div',
                {
                  style: {
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginTop: '6px',
                  },
                },
                ...tags.slice(0, 5).map((tag) =>
                  h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        padding: '6px 14px',
                        borderRadius: '10px',
                        border: '1px solid rgba(129, 140, 248, 0.35)',
                        backgroundColor: 'rgba(99, 102, 241, 0.14)',
                        color: '#c7d2fe',
                        fontSize: '18px',
                      },
                    },
                    `#${tag}`,
                  ),
                ),
              )
            : null,
        ),

        // Footer bar
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '22px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '16px' } },
            avatarDataUri
              ? h('img', {
                  src: avatarDataUri,
                  width: 48,
                  height: 48,
                  style: {
                    width: '48px',
                    height: '48px',
                    borderRadius: '9999px',
                    border: '2px solid rgba(129, 140, 248, 0.5)',
                  },
                })
              : null,
            h(
              'div',
              {
                style: { display: 'flex', flexDirection: 'column', gap: '2px' },
              },
              h(
                'span',
                {
                  style: {
                    fontSize: '20px',
                    fontWeight: 700,
                    color: '#ffffff',
                  },
                },
                'Nova Bowley',
              ),
              h(
                'span',
                { style: { fontSize: '15px', color: '#a1a1aa' } },
                'Sysadmin & Infrastructure · @xosupernova',
              ),
            ),
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 16px',
                borderRadius: '9999px',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                fontSize: '17px',
                color: '#e4e4e7',
              },
            },
            h('div', {
              style: {
                width: '10px',
                height: '10px',
                borderRadius: '9999px',
                backgroundColor: '#10b981',
              },
            }),
            h('span', {}, `n0va.dev${routePath}`),
          ),
        ),
      ),
    ),
  );
}

async function renderPng(tree, fonts, outPath) {
  const svg = await satori(tree, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await sharp(Buffer.from(svg))
    .png({ compressionLevel: 9, palette: true })
    .toFile(outPath);
}

async function main() {
  const [regularFont, boldFont] = await Promise.all([
    fs.readFile(path.join(FONTS_DIR, 'jetbrains-mono-latin-400-normal.woff')),
    fs.readFile(path.join(FONTS_DIR, 'jetbrains-mono-latin-700-normal.woff')),
  ]);

  const fonts = [
    { name: 'JetBrains Mono', data: regularFont, weight: 400, style: 'normal' },
    { name: 'JetBrains Mono', data: boldFont, weight: 700, style: 'normal' },
  ];

  let avatarDataUri = null;
  try {
    const avatarPng = await sharp(path.join(ROOT, 'public', 'img', 'me.webp'))
      .resize(96, 96, { fit: 'cover' })
      .png()
      .toBuffer();
    avatarDataUri = `data:image/png;base64,${avatarPng.toString('base64')}`;
  } catch {
    avatarDataUri = null;
  }

  const cards = [
    {
      outPath: path.join(OUT_DIR, 'index.png'),
      windowTitle: 'nova.sh — zsh',
      command: './nova.sh --home',
      heading: "Nova's",
      accent: 'Portfolio',
      description:
        'Sysadmin, homelab infrastructure, automation, and TypeScript web projects running on Cloudflare Workers.',
      tags: ['sysadmin', 'linux', 'cloudflare', 'astro', 'homelab'],
      routePath: '/',
    },
    {
      outPath: path.join(OUT_DIR, 'about.png'),
      windowTitle: 'neofetch — zsh',
      command: './nova.sh --about',
      heading: 'About',
      accent: 'Nova',
      description:
        'Systems administration, Linux infrastructure, containers, networking, and full-stack tooling.',
      tags: ['linux', 'docker', 'proxmox', 'networking', 'typescript'],
      routePath: '/about',
    },
    {
      outPath: path.join(OUT_DIR, 'projects.png'),
      windowTitle: 'projects.sh — zsh',
      command: './nova.sh --projects',
      heading: "Nova's",
      accent: 'Projects',
      description:
        'Open-source repositories, infrastructure tooling, boilerplates, and web apps built by Nova Bowley.',
      tags: ['open-source', 'astro', 'typescript', 'cloudflare'],
      routePath: '/projects',
    },
    {
      outPath: path.join(OUT_DIR, 'keys.png'),
      windowTitle: 'openpgp.asc — gpg',
      command: 'gpg --list-keys',
      heading: 'Public',
      accent: 'Keys',
      description:
        'OpenPGP public key (3216 DC48 ... B01C 8DB3), WKD & DANE auto-discovery, SSH keys, and RFC 9116 security.txt.',
      tags: ['openpgp', 'wkd', 'dane', 'ssh', 'security.txt'],
      routePath: '/keys',
    },
    {
      outPath: path.join(OUT_DIR, 'contact.png'),
      windowTitle: 'contact.sh — zsh',
      command: './contact.sh',
      heading: 'Get in',
      accent: 'Touch',
      description:
        'Reach out directly via the contact form, email, GitHub, Discord, or Fluxer.',
      tags: ['email', 'github', 'discord', 'fluxer'],
      routePath: '/contact',
    },
  ];

  // Dynamically discover non-draft MDX/MD projects
  const projectEntries = await fs.readdir(PROJECTS_CONTENT_DIR);
  for (const file of projectEntries.sort()) {
    if (!/\.(md|mdx)$/.test(file)) continue;
    const raw = await fs.readFile(
      path.join(PROJECTS_CONTENT_DIR, file),
      'utf8',
    );
    const data = parseFrontmatter(raw);
    if (data.draft) continue;

    const slug = file.replace(/\.(md|mdx)$/, '');
    cards.push({
      outPath: path.join(OUT_DIR, 'projects', `${slug}.png`),
      windowTitle: `${slug} — README.md`,
      command: `cat ~/projects/${slug}`,
      heading: data.title || slug,
      accent: null,
      description:
        data.description || `Project showcase for ${data.title || slug}`,
      tags: Array.isArray(data.tags) ? data.tags : [],
      routePath: `/projects/${slug}`,
    });
  }

  await Promise.all(
    cards.map((card) =>
      renderPng(buildOgTree({ ...card, avatarDataUri }), fonts, card.outPath),
    ),
  );

  console.log(`Generated ${cards.length} Open Graph PNGs in public/img/meta/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
