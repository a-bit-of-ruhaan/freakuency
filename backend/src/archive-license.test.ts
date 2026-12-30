import assert from "node:assert/strict";
import test from "node:test";
import { archiveAudioUrl, audioMimeType, isAllowedArchiveLicense, isPlayableArchiveAudio, isSafeArchiveAudioUrl, selectArchiveAudioFile } from "./archive-license.js";

test("allows recognized Creative Commons and public-domain licenses only", () => {
  assert.equal(isAllowedArchiveLicense("https://creativecommons.org/licenses/by/4.0/"), true);
  assert.equal(isAllowedArchiveLicense("https://creativecommons.org/licenses/by-sa/3.0"), true);
  assert.equal(isAllowedArchiveLicense("https://creativecommons.org/publicdomain/zero/1.0/"), true);
  
  // Protocol enforcement
  assert.equal(isAllowedArchiveLicense("http://creativecommons.org/licenses/by/4.0/"), false);
  
  // Host verification
  assert.equal(isAllowedArchiveLicense("https://malicious.com/licenses/by/4.0/"), false);
  
  // Path normalization
  assert.equal(isAllowedArchiveLicense("https://creativecommons.org/licenses/by/4.0"), true);

  assert.equal(isAllowedArchiveLicense("https://creativecommons.org/licenses/by-nc/4.0/"), false);
  assert.equal(isAllowedArchiveLicense("https://example.org/license"), false);
  assert.equal(isAllowedArchiveLicense(undefined), false);
  assert.equal(isAllowedArchiveLicense("invalid-url"), false);
});

test("selects supported audio files and prefers broadly supported formats", () => {
  // Test format priority: mp3 > m4a > ogg > others
  const mixedFormats = [
    { name: "track.flac", size: "5000" },
    { name: "track.ogg", size: "4000" },
    { name: "track.m4a", size: "3000" },
    { name: "track.mp3", size: "2000" },
  ];
  assert.deepEqual(selectArchiveAudioFile(mixedFormats), { name: "track.mp3", size: "2000" });
  assert.deepEqual(selectArchiveAudioFile(mixedFormats.slice(0, 3)), { name: "track.m4a", size: "3000" });
  assert.deepEqual(selectArchiveAudioFile(mixedFormats.slice(0, 2)), { name: "track.ogg", size: "4000" });

  const complexList = [
    { name: "cover.jpg", size: "1000" },
    { name: "album.flac", size: "2000" },
    { name: "track.mp3", size: "1500" },
    { name: "private.mp3", size: "1200", private: "true" },
    { name: "folder/hidden.mp3", size: "1000" },
    { name: "empty.ogg", size: "0" },
    { name: "bad-size.wav", size: "nan" },
  ];
  assert.deepEqual(selectArchiveAudioFile(complexList), { name: "track.mp3", size: "1500" });
  
  assert.equal(audioMimeType("track.mp3"), "audio/mpeg");
  assert.equal(audioMimeType("track.m4a"), "audio/mp4");
  assert.equal(audioMimeType("track.ogg"), "audio/ogg");
  assert.equal(audioMimeType("track.opus"), "audio/ogg");
  assert.equal(audioMimeType("track.wav"), "audio/wav");
  assert.equal(audioMimeType("track.flac"), "audio/flac");
  assert.equal(audioMimeType("track.exe"), null);
});

test("limits proxied audio URLs to HTTPS Internet Archive hosts", () => {
  assert.equal(isSafeArchiveAudioUrl(archiveAudioUrl("public-item", "track name.mp3")), true);
  assert.equal(isSafeArchiveAudioUrl("https://ia800000.us.archive.org/1/items/id/file.mp3"), true);
  
  // Security: Protocol and Host enforcement
  assert.equal(isSafeArchiveAudioUrl("http://archive.org/audio.mp3"), false);
  assert.equal(isSafeArchiveAudioUrl("https://archive.org.malicious.net/audio.mp3"), false);
  
  // Security: No credentials or non-standard ports
  assert.equal(isSafeArchiveAudioUrl("https://user:pass@archive.org/file.mp3"), false);
  assert.equal(isSafeArchiveAudioUrl("https://archive.org:8443/file.mp3"), false);
  
  assert.equal(isSafeArchiveAudioUrl("malformed"), false);
});

test("only marks complete, allowlisted archive sources as playable", () => {
  const license = "https://creativecommons.org/licenses/by/4.0/";
  
  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: "valid-item_123.abc",
    archiveFileName: "track.mp3",
    audioLicenseUrl: license,
  }), true);

  // Security: Path traversal prevention
  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: "item",
    archiveFileName: "../secret.mp3",
    audioLicenseUrl: license,
  }), false);
  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: "item",
    archiveFileName: "dir/file.mp3",
    audioLicenseUrl: license,
  }), false);

  // Security: Identifier validation (regex and length)
  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: "a".repeat(201),
    archiveFileName: "track.mp3",
    audioLicenseUrl: license,
  }), false);
  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: "illegal space",
    archiveFileName: "track.mp3",
    audioLicenseUrl: license,
  }), false);

  assert.equal(isPlayableArchiveAudio({
    archiveIdentifier: null,
    archiveFileName: null,
    audioLicenseUrl: license,
  }), false);
});
