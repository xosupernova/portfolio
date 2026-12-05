import { env } from 'cloudflare:workers';

export const SITE = {
  title: env.APP_TITLE || 'Nova Bowley',
  shortTitle: env.APP_TITLE_SHORT || 'Nova',
  author: env.APP_AUTHOR || 'Nova Bowley',
  shortAuthor: env.APP_AUTHOR_SHORT || 'Nova',
  description: env.APP_DESCRIPTION || 'Personal portfolio for Nova Bowley',
  url: env.SITE_URL || 'https://n0va.dev',
  repoUrl: env.REPO_URL || 'https://github.com/xosupernova/portfolio',
  ogImage: env.OG_IMAGE || '/img/icon.webp',
  turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
  startYear: 2024,
} as const;

export function formatPageTitle(section: string): string {
  return `$ ./nova.sh --{${section}}`;
}

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/', icon: 'line-md:home' },
  { label: 'About', href: '/about', icon: 'line-md:account' },
  { label: 'Projects', href: '/projects', icon: 'line-md:folder' },
  { label: 'Contact', href: '/contact', icon: 'line-md:phone' },
];

export interface SocialLink {
  label: string;
  href: string;
  icon: string;
  strokeWidth?: number | string;
  accent: string;
}

export const SOCIALS: SocialLink[] = [
  {
    label: 'GitHub',
    href: env.SOCIALS_GITHUB || 'https://github.com/xosupernova',
    icon: 'line-md:github',
    accent: 'from-zinc-500/40 to-zinc-900/40',
  },
  {
    label: 'Discord',
    href: env.SOCIALS_DISCORD || 'https://discord.com/users/895595833540636682',
    icon: 'line-md:discord',
    accent: 'from-indigo-500/30 to-indigo-900/40',
  },
  {
    label: 'Fluxer',
    href:
      env.SOCIALS_FLUXER || 'https://web.fluxer.app/users/1558839897484177408',
    icon: 'custom:fluxer',
    accent: 'from-violet-500/30 to-indigo-900/40',
  },
  {
    label: 'Email',
    href: env.SOCIALS_EMAIL || 'mailto:me@n0va.dev',
    icon: 'line-md:email',
    accent: 'from-rose-500/30 to-rose-900/40',
  },
  {
    label: 'LinkedIn',
    href: env.SOCIALS_LINKEDIN || 'https://linkedin.com/in/xosupernova',
    icon: 'line-md:linkedin',
    accent: 'from-sky-500/30 to-sky-900/40',
  },
  {
    label: 'X',
    href: env.SOCIALS_X || 'https://x.com/xosupernova',
    icon: 'line-md:twitter-x',
    accent: 'from-blue-500/30 to-blue-900/40',
  },
  {
    label: 'Instagram',
    href: env.SOCIALS_INSTAGRAM || 'https://instagram.com/xo_supernova',
    icon: 'line-md:instagram',
    accent: 'from-pink-500/30 to-pink-900/40',
  },
  {
    label: 'Facebook',
    href: env.SOCIALS_FACEBOOK || 'https://facebook.com/xosupernovaxox',
    icon: 'line-md:facebook',
    accent: 'from-blue-500/30 to-blue-900/40',
  },
];

export const ABOUT_HIGHLIGHTS = [
  'Systems Administrator',
  'Infrastructure & Networking',
  'Web Developer',
  'Automation Enthusiast',
  'Bluey Connoisseur',
  'Dog Lover',
] as const;

export const ABOUT_SPECS: { label: string; value: string }[] = [
  { label: 'Name', value: 'Nova Bowley' },
  { label: 'Role', value: 'Systems Administrator & Web Developer' },
  { label: 'Infra', value: 'Linux · Docker · pfSense · Nginx · Grafana' },
  { label: 'Cloud', value: 'Cloudflare · Workers · DNS · CI/CD' },
  { label: 'Code', value: 'Bash · PowerShell · TypeScript · Astro · React' },
  { label: 'Off-duty', value: 'Music on repeat · Dogs · Bluey' },
];

export const ABOUT_BIO: string[] = [
  "Hey, I'm Nova — a Systems Administrator and Web Developer focused on building reliable infrastructure, clean network setups, and fast web tooling to sit on top of them.",
  'Most of my time goes into running and hardening Linux servers, orchestrating containerized services with Docker and Portainer, managing pfSense firewalls and Nginx/Apache reverse proxies, and keeping visibility tight with Grafana and Sentry — backed by Cloudflare for DNS, edge routing, and Workers.',
  "On the development side, I automate day-to-day ops in Bash, PowerShell, Python, and TypeScript, and build lean web apps with Astro, React, and Tailwind CSS. Off the clock, I'm usually listening to music on repeat, hanging out with dogs, or unironically defending Bluey as peak television.",
];

export interface AboutFocusArea {
  command: string;
  title: string;
  description: string;
  icon: string;
  tags: string[];
}

export const ABOUT_FOCUS_AREAS: AboutFocusArea[] = [
  {
    command: 'infra.yml',
    title: 'Systems & Infrastructure',
    description:
      'Linux server administration, containerized workloads, reverse proxies, firewall rules, and real-time metrics monitoring.',
    icon: 'devicon:docker',
    tags: ['Docker', 'pfSense', 'Nginx', 'Grafana'],
  },
  {
    command: 'edge.toml',
    title: 'Cloud & Edge',
    description:
      'Cloudflare DNS, Workers, KV storage, edge security, and automated deployments built for low latency and high uptime.',
    icon: 'devicon:cloudflare',
    tags: ['Cloudflare', 'Workers', 'KV', 'CI/CD'],
  },
  {
    command: 'web.ts',
    title: 'Automation & Web',
    description:
      'Ops scripting in Bash, PowerShell, and TypeScript alongside clean, minimal web apps built with Astro and React.',
    icon: 'devicon:typescript',
    tags: ['Bash', 'PowerShell', 'TypeScript', 'Astro'],
  },
];

export interface SkillItem {
  label: string;
  icon: string;
  url: string;
}

export interface SkillGroup {
  title: string;
  items: SkillItem[];
}

export const SKILL_GROUPS: SkillGroup[] = [
  {
    title: 'Infrastructure & Software',
    items: [
      {
        label: 'Cloudflare',
        icon: 'devicon:cloudflare',
        url: 'https://www.cloudflare.com',
      },
      {
        label: 'Cloudflare Workers',
        icon: 'devicon:cloudflareworkers',
        url: 'https://workers.cloudflare.com',
      },
      {
        label: 'Docker',
        icon: 'devicon:docker',
        url: 'https://www.docker.com',
      },
      {
        label: 'Portainer',
        icon: 'devicon:portainer',
        url: 'https://www.portainer.io',
      },
      {
        label: 'PfSense',
        icon: 'devicon:pfsense',
        url: 'https://www.pfsense.org',
      },
      { label: 'Nginx', icon: 'devicon:nginx', url: 'https://nginx.org' },
      {
        label: 'Apache',
        icon: 'devicon:apache',
        url: 'https://httpd.apache.org',
      },
      { label: 'Grafana', icon: 'devicon:grafana', url: 'https://grafana.com' },
      { label: 'Sentry', icon: 'devicon:sentry', url: 'https://sentry.io' },
      {
        label: 'PM2.js',
        icon: 'devicon:pm2',
        url: 'https://pm2.keymetrics.io',
      },
      { label: 'MariaDB', icon: 'devicon:mariadb', url: 'https://mariadb.org' },
      { label: 'MySQL', icon: 'devicon:mysql', url: 'https://www.mysql.com' },
      { label: 'Redis', icon: 'devicon:redis', url: 'https://redis.io' },
      {
        label: 'MongoDB',
        icon: 'devicon:mongodb',
        url: 'https://www.mongodb.com',
      },
      { label: 'Prisma', icon: 'devicon:prisma', url: 'https://www.prisma.io' },
      { label: 'Github', icon: 'devicon:github', url: 'https://github.com' },
      {
        label: 'Gitlab',
        icon: 'devicon:gitlab',
        url: 'https://about.gitlab.com',
      },
      { label: 'Vercel', icon: 'devicon:vercel', url: 'https://vercel.com' },
      {
        label: 'VSCode',
        icon: 'devicon:vscode',
        url: 'https://code.visualstudio.com',
      },
      { label: 'Swagger', icon: 'devicon:swagger', url: 'https://swagger.io' },
      { label: 'NPM', icon: 'devicon:npm', url: 'https://www.npmjs.com' },
      { label: 'Yarn', icon: 'devicon:yarn', url: 'https://yarnpkg.com' },
      { label: 'Nuget', icon: 'devicon:nuget', url: 'https://www.nuget.org' },
      {
        label: 'Webpack',
        icon: 'devicon:webpack',
        url: 'https://webpack.js.org',
      },
      { label: 'Notion', icon: 'devicon:notion', url: 'https://www.notion.so' },
      { label: 'Slack', icon: 'devicon:slack', url: 'https://slack.com' },
      { label: 'Trello', icon: 'devicon:trello', url: 'https://trello.com' },
    ],
  },
  {
    title: 'Scripting & Languages',
    items: [
      {
        label: 'Bash',
        icon: 'devicon:bash',
        url: 'https://www.gnu.org/software/bash/',
      },
      {
        label: 'PowerShell',
        icon: 'devicon:powershell',
        url: 'https://learn.microsoft.com/en-us/powershell/',
      },
      {
        label: 'Python',
        icon: 'devicon:python',
        url: 'https://www.python.org',
      },
      { label: 'Yaml', icon: 'devicon:yaml', url: 'https://yaml.org' },
      {
        label: 'TypeScript',
        icon: 'devicon:typescript',
        url: 'https://www.typescriptlang.org',
      },
      { label: 'NodeJS', icon: 'devicon:nodejs', url: 'https://nodejs.org' },
      {
        label: 'JavaScript',
        icon: 'devicon:javascript',
        url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript',
      },
      { label: 'Golang', icon: 'devicon:go', url: 'https://go.dev' },
      { label: 'Rust', icon: 'devicon:rust', url: 'https://www.rust-lang.org' },
      {
        label: 'C#',
        icon: 'devicon:csharp',
        url: 'https://learn.microsoft.com/en-us/dotnet/csharp/',
      },
      { label: 'Java', icon: 'devicon:java', url: 'https://dev.java' },
      { label: 'Lua', icon: 'devicon:lua', url: 'https://www.lua.org' },
      {
        label: 'HTML5',
        icon: 'devicon:html5',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTML',
      },
      {
        label: 'CSS3',
        icon: 'devicon:css3',
        url: 'https://developer.mozilla.org/en-US/docs/Web/CSS',
      },
      {
        label: 'Markdown',
        icon: 'devicon:markdown',
        url: 'https://www.markdownguide.org',
      },
    ],
  },
  {
    title: 'Web Frameworks',
    items: [
      { label: 'Astro', icon: 'devicon:astro', url: 'https://astro.build' },
      { label: 'React', icon: 'devicon:react', url: 'https://react.dev' },
      { label: 'NextJS', icon: 'devicon:nextjs', url: 'https://nextjs.org' },
      {
        label: 'TailwindCSS',
        icon: 'devicon:tailwindcss',
        url: 'https://tailwindcss.com',
      },
      {
        label: 'Express',
        icon: 'devicon:express',
        url: 'https://expressjs.com',
      },
      {
        label: 'Discord.js',
        icon: 'devicon:discordjs',
        url: 'https://discord.js.org',
      },
      {
        label: 'SvelteKit',
        icon: 'devicon:svelte',
        url: 'https://svelte.dev/docs/kit',
      },
      { label: 'Svelte', icon: 'devicon:svelte', url: 'https://svelte.dev' },
      { label: 'Vue', icon: 'devicon:vuejs', url: 'https://vuejs.org' },
      { label: 'NuxtJS', icon: 'devicon:nuxtjs', url: 'https://nuxt.com' },
      {
        label: 'Angular',
        icon: 'devicon:angularjs',
        url: 'https://angular.dev',
      },
      {
        label: 'Bootstrap',
        icon: 'devicon:bootstrap',
        url: 'https://getbootstrap.com',
      },
      {
        label: 'Electron',
        icon: 'devicon:electron',
        url: 'https://www.electronjs.org',
      },
      {
        label: 'React Native',
        icon: 'devicon:react',
        url: 'https://reactnative.dev',
      },
    ],
  },
];

export type PoweredByPart =
  | string
  | { icon: string; className?: string }
  | { maskIcon: string; className?: string };

export const POWERED_BY_VARIANTS: PoweredByPart[][] = [
  [{ icon: 'custom:tesco' }, ' meal deals'],
  [
    'huffing ',
    { icon: 'custom:greggs', className: 'scale-110' },
    ' steakbakes like they are glue',
  ],
  [{ icon: 'custom:grindr' }, ' hookups'],
  ['infinite ', { maskIcon: 'mask-redbull' }, ' cans'],
  ['waiting for ', { icon: 'custom:nationalrail' }, ' to update the PIS'],
];
