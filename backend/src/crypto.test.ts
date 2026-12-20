import assert from "node:assert/strict";
import test from "node:test";
import { encryptToken, decryptToken, hashValue } from "./crypto.js";

// Set a valid 64-character hex key for testing
const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.TOKEN_ENCRYPTION_KEY = TEST_KEY;

test("hashValue returns a consistent sha256 hash", () => {
  const input = "test-value-for-hashing";
  const expected = "d13303107297920c7438c7f1a302322365dfdec643509930f339ef6731d87e07";
  assert.equal(hashValue(input), expected);
  assert.equal(hashValue(input), hashValue(input));
});

test("encryptToken and decryptToken perform correct round-trip", () => {
  const original = "sensitive-oauth-refresh-token-12345";
  const encrypted = encryptToken(original);

  assert.notEqual(encrypted, original);
  // Ensure output is base64url encoded (contains no +, / or =)
  assert.match(encrypted, /^[a-zA-Z0-9_-]+$/);

  const decrypted = decryptToken(encrypted);
  assert.equal(decrypted, original);
});

test("encryptToken uses random IV for every call", () => {
  const input = "consistent-input";
  const first = encryptToken(input);
  const second = encryptToken(input);

  assert.notEqual(first, second);
  assert.equal(decryptToken(first), input);
  assert.equal(decryptToken(second), input);
});

test("decryptToken throws on invalid or tampered inputs", () => {
  // Too short to contain IV and Tag
  assert.throws(() => decryptToken("YWJjZA"), { message: "Stored OAuth token is invalid" });

  // Tampered data (AES-GCM authentication should fail)
  const valid = encryptToken("original message");
  const buffer = Buffer.from(valid, "base64url");

  // Flip a bit in the authentication tag (bytes 12-27)
  buffer[15] ^= 1;
  const tampered = buffer.toString("base64url");

  assert.throws(() => decryptToken(tampered));
});

test("encryptionKey validation logic", () => {
  const original = process.env.TOKEN_ENCRYPTION_KEY;

  try {
    // Too short
    process.env.TOKEN_ENCRYPTION_KEY = "a1b2c3d4";
    assert.throws(() => encryptToken("data"), /TOKEN_ENCRYPTION_KEY must be a 32-byte key/);

    // Invalid hex characters
    process.env.TOKEN_ENCRYPTION_KEY = "z".repeat(64);
    assert.throws(() => encryptToken("data"), /TOKEN_ENCRYPTION_KEY must be a 32-byte key/);

    // Missing
    delete process.env.TOKEN_ENCRYPTION_KEY;
    assert.throws(() => encryptToken("data"), /TOKEN_ENCRYPTION_KEY must be a 32-byte key/);
  } finally {
    process.env.TOKEN_ENCRYPTION_KEY = original;
  }
});