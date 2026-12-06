declare namespace Cloudflare {
  interface Env {
    SPOTIFY_CLIENT_ID?: string;
    SPOTIFY_CLIENT_SECRET?: string;
    SPOTIFY_REFRESH_TOKEN?: string;
    DISCORD_WEBHOOK?: string;
    FLUXER_WEBHOOK?: string;
    TURNSTILE_SECRET?: string;
    GITHUB_TOKEN?: string;
    SMTP_HOST?: string;
    SMTP_PORT?: string;
    SMTP_USER?: string;
    SMTP_PASS?: string;
    CONTACT_FROM_EMAIL?: string;
    NO_REPLY_PGP_PRIVATE_KEY?: string;
    NO_REPLY_PGP_PASSPHRASE?: string;
  }
}
