import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { parseConfig } from "./config.js";

test("parseConfig returns expected defaults when minimal env is provided", () => {
  const env = { DATABASE_URL: "file:./dev.db" };
  const cfg = parseConfig(env);
  
  assert.equal(cfg.port, 4000);
  assert.equal(cfg.nodeEnv, "development");
  assert.equal(cfg.frontendUrl, "http://localhost:3000");
  assert.equal(cfg.databaseUrl, "file:./dev.db");
  assert.equal(cfg.sessionCookieName, "freakuency_session");
  assert.ok(path.isAbsolute(cfg.mediaDirectory));
});

test("parseConfig validates port as an integer within range", () => {
  const baseEnv = { DATABASE_URL: "db" };
  
  // Valid ports
  assert.equal(parseConfig({ ...baseEnv, PORT: "1" }).port, 1);
  assert.equal(parseConfig({ ...baseEnv, PORT: "65535" }).port, 65535);
  assert.equal(parseConfig({ ...baseEnv, PORT: "8080" }).port, 8080);

  // Invalid ports
  const invalidPorts = ["0", "65536", "not-a-number", "3.14"];
  for (const port of invalidPorts) {
    assert.throws(
      () => parseConfig({ ...baseEnv, PORT: port }),
      { message: "PORT must be an integer between 1 and 65535" }
    );
  }
});

test("parseConfig throws error for missing required variables", () => {
  assert.throws(
    () => parseConfig({}),
    { message: "Missing required environment variable: DATABASE_URL" }
  );
});

test("parseConfig handles user agent defaults and trimming", () => {
  const baseEnv = { DATABASE_URL: "db" };
  
  const defaultCfg = parseConfig(baseEnv);
  assert.ok(defaultCfg.musicBrainzUserAgent.includes("Freakuency"));
  assert.ok(defaultCfg.archiveUserAgent.includes("Freakuency"));

  const customCfg = parseConfig({
    ...baseEnv,
    MUSICBRAINZ_USER_AGENT: " MyAgent/1.0 ",
    ARCHIVE_USER_AGENT: " ArchiveAgent/2.0 "
  });
  assert.equal(customCfg.musicBrainzUserAgent, "MyAgent/1.0");
  assert.equal(customCfg.archiveUserAgent, "ArchiveAgent/2.0");
});

test("parseConfig uses provided spotify credentials and redirect URI", () => {
  const env = {
    DATABASE_URL: "db",
    SPOTIFY_CLIENT_ID: "id123",
    SPOTIFY_CLIENT_SECRET: "secret456",
    SPOTIFY_REDIRECT_URI: "http://test.com/callback"
  };
  const cfg = parseConfig(env);
  assert.equal(cfg.spotifyClientId, "id123");
  assert.equal(cfg.spotifyClientSecret, "secret456");
  assert.equal(cfg.spotifyRedirectUri, "http://test.com/callback");
});
