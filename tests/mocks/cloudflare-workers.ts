export interface MemoryKv {
  store: Map<string, string>;
  get: (key: string) => Promise<string | null>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export function createMemoryKv(initial: Record<string, string> = {}): MemoryKv {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

const BASE_ENV: Record<string, unknown> = {
  APP_TITLE: 'Nova Bowley',
  APP_TITLE_SHORT: 'Nova',
  APP_DESCRIPTION: 'Personal portfolio for Nova Bowley',
  APP_AUTHOR: 'Nova Bowley',
  APP_AUTHOR_SHORT: 'Nova',
  SITE_URL: 'https://n0va.dev',
  REPO_URL: 'https://github.com/xosupernova/portfolio',
  OG_IMAGE: '/img/icon.webp',
  TURNSTILE_SITE_KEY: '0x4AAAAAAA6w1M7_zbGeb8tc',
  TURNSTILE_HOSTNAMES: 'n0va.dev,portfolio.xosupernova.workers.dev',
  SOCIALS_GITHUB: 'https://github.com/xosupernova',
  SOCIALS_DISCORD: 'https://discord.com/users/895595833540636682',
  SOCIALS_FLUXER: 'https://web.fluxer.app/users/1558839897484177408',
  SOCIALS_EMAIL: 'mailto:im@n0va.dev',
  SOCIALS_X: 'https://x.com/xosupernova',
  SOCIALS_INSTAGRAM: 'https://instagram.com/xo_supernova',
  SOCIALS_LINKEDIN: 'https://linkedin.com/in/xosupernova',
  SOCIALS_FACEBOOK: 'https://facebook.com/xosupernovaxox',
};

const globalStore = globalThis as typeof globalThis & {
  __MOCK_CF_ENV__?: Record<string, unknown>;
};

export const env: Record<string, unknown> =
  globalStore.__MOCK_CF_ENV__ ??
  (globalStore.__MOCK_CF_ENV__ = { ...BASE_ENV });

export function resetMockEnv(overrides: Record<string, unknown> = {}): void {
  for (const key of Object.keys(env)) {
    delete env[key];
  }
  Object.assign(env, BASE_ENV, overrides);
}
