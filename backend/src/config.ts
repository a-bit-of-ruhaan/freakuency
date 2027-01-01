import "dotenv/config";
import path from "node:path";

export function parseConfig(env: Record<string, string | undefined>) {
  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Missing required environment variable: ${name}`);
    return value;
  };

  const cfg = {
    port: Number(env.PORT ?? 4000),
    nodeEnv: env.NODE_ENV ?? "development",
    frontendUrl: env.FRONTEND_URL ?? "http://localhost:3000",
    databaseUrl: required("DATABASE_URL"),
    redisUrl: env.REDIS_URL,
    spotifyClientId: env.SPOTIFY_CLIENT_ID,
    spotifyClientSecret: env.SPOTIFY_CLIENT_SECRET,
    spotifyRedirectUri: env.SPOTIFY_REDIRECT_URI ?? "http://localhost:4000/api/auth/spotify/callback",
    musicBrainzUserAgent: env.MUSICBRAINZ_USER_AGENT?.trim() || "Freakuency/1.0 (local development)",
    archiveUserAgent: env.ARCHIVE_USER_AGENT?.trim() || "Freakuency/1.0 (local development)",
    sessionCookieName: env.SESSION_COOKIE_NAME ?? "freakuency_session",
    mediaDirectory: path.resolve(env.LICENSED_MEDIA_DIR ?? "./media"),
    sessionTtlSeconds: 60 * 60 * 24 * 30,
  };

  if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  return cfg;
}

export const config = parseConfig(process.env);
