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
  'Web Developer',
  'Bluey Connoisseur',
  'Systems Administrator',
  'Dog Lover',
  'JavaScript Enthusiast',
  'React and Astro Developer',
] as const;

export interface SkillGroup {
  title: string;
  items: { label: string; icon: string }[];
}

export const SKILL_GROUPS: SkillGroup[] = [
  {
    title: 'Languages Known',
    items: [
      { label: 'NodeJS', icon: 'devicon:nodejs' },
      { label: 'TypeScript', icon: 'devicon:typescript' },
      { label: 'Yaml', icon: 'devicon:yaml' },
      { label: 'JavaScript', icon: 'devicon:javascript' },
      { label: 'HTML5', icon: 'devicon:html5' },
      { label: 'CSS3', icon: 'devicon:css3' },
      { label: 'Markdown', icon: 'devicon:markdown' },
      { label: 'C#', icon: 'devicon:csharp' },
      { label: 'Python', icon: 'devicon:python' },
      { label: 'Java', icon: 'devicon:java' },
      { label: 'Rust', icon: 'devicon:rust' },
      { label: 'Go', icon: 'devicon:go' },
      { label: 'Lua', icon: 'devicon:lua' },
      { label: 'Bash', icon: 'devicon:bash' },
      { label: 'PowerShell', icon: 'devicon:powershell' },
    ],
  },
  {
    title: 'Frameworks Known',
    items: [
      { label: 'React', icon: 'devicon:react' },
      { label: 'Astro', icon: 'devicon:astro' },
      { label: 'NextJS', icon: 'devicon:nextjs' },
      { label: 'Discord.js', icon: 'devicon:discordjs' },
      { label: 'TailwindCSS', icon: 'devicon:tailwindcss' },
      { label: 'Bootstrap', icon: 'devicon:bootstrap' },
      { label: 'Express', icon: 'devicon:express' },
      { label: 'SvelteKit', icon: 'devicon:svelte' },
      { label: 'Vue', icon: 'devicon:vuejs' },
      { label: 'Angular', icon: 'devicon:angularjs' },
      { label: 'Svelte', icon: 'devicon:svelte' },
      { label: 'Electron', icon: 'devicon:electron' },
      { label: 'React Native', icon: 'devicon:react' },
      { label: 'NuxtJS', icon: 'devicon:nuxtjs' },
    ],
  },
  {
    title: 'Software Known',
    items: [
      { label: 'Apache', icon: 'devicon:apache' },
      { label: 'Cloudflare', icon: 'devicon:cloudflare' },
      { label: 'Cloudflare Workers', icon: 'devicon:cloudflareworkers' },
      { label: 'Docker', icon: 'devicon:docker' },
      { label: 'Github', icon: 'devicon:github' },
      { label: 'Gitlab', icon: 'devicon:gitlab' },
      { label: 'Grafana', icon: 'devicon:grafana' },
      { label: 'MariaDB', icon: 'devicon:mariadb' },
      { label: 'MongoDB', icon: 'devicon:mongodb' },
      { label: 'MySQL', icon: 'devicon:mysql' },
      { label: 'Nginx', icon: 'devicon:nginx' },
      { label: 'Notion', icon: 'devicon:notion' },
      { label: 'NPM', icon: 'devicon:npm' },
      { label: 'Nuget', icon: 'devicon:nuget' },
      { label: 'PfSense', icon: 'devicon:pfsense' },
      { label: 'PM2.js', icon: 'devicon:pm2' },
      { label: 'Portainer', icon: 'devicon:portainer' },
      { label: 'Prisma', icon: 'devicon:prisma' },
      { label: 'Redis', icon: 'devicon:redis' },
      { label: 'Sentry', icon: 'devicon:sentry' },
      { label: 'Slack', icon: 'devicon:slack' },
      { label: 'Swagger', icon: 'devicon:swagger' },
      { label: 'Trello', icon: 'devicon:trello' },
      { label: 'Vercel', icon: 'devicon:vercel' },
      { label: 'VSCode', icon: 'devicon:vscode' },
      { label: 'Webpack', icon: 'devicon:webpack' },
      { label: 'Yarn', icon: 'devicon:yarn' },
    ],
  },
];

export type PoweredByPart = string | { icon: string; className?: string };

export const POWERED_BY_VARIANTS: PoweredByPart[][] = [
  [{ icon: 'custom:tesco' }, ' meal deals'],
  [
    'huffing ',
    { icon: 'custom:greggs', className: 'scale-110' },
    ' steakbakes like they are glue',
  ],
  [{ icon: 'custom:grindr' }, ' hookups'],
  ['infinite ', { icon: 'custom:redbull' }, ' cans'],
  ['waiting for ', { icon: 'custom:nationalrail' }, ' to update the PIS'],
];
