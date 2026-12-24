import assert from "node:assert/strict";
import test from "node:test";
import { asyncRouteError, readCookie, setCookie, clearCookie, asyncHandler } from "./http.js";

test("asyncRouteError creates error with status property", () => {
  const err = asyncRouteError("Test Error", 418);
  assert.equal(err.message, "Test Error");
  assert.equal(err.status, 418);
  assert(err instanceof Error);
});

test("readCookie parses cookie values correctly", () => {
  const req = {
    headers: {
      cookie: "foo=bar; session=abc%20def; other=val"
    }
  } as any;

  assert.equal(readCookie(req, "foo"), "bar");
  assert.equal(readCookie(req, "session"), "abc def");
  assert.equal(readCookie(req, "other"), "val");
  assert.equal(readCookie(req, "missing"), undefined);
});

test("readCookie handles malformed or missing cookies", () => {
  assert.equal(readCookie({ headers: {} } as any, "any"), undefined);
  
  const req = {
    headers: {
      cookie: "invalid; valid=123; name-only="
    }
  } as any;
  assert.equal(readCookie(req, "valid"), "123");
  assert.equal(readCookie(req, "invalid"), undefined);
  assert.equal(readCookie(req, "name-only"), "");
});

test("readCookie returns undefined on URI decode failure", () => {
  const req = { headers: { cookie: "bad=%%" } } as any;
  assert.equal(readCookie(req, "bad"), undefined);
});

test("setCookie and clearCookie format headers correctly", () => {
  const headers: string[] = [];
  const res = {
    append: (name: string, value: string) => {
      if (name === "Set-Cookie") headers.push(value);
    }
  } as any;

  setCookie(res, "test", "v 1", 3600);
  assert.match(headers[0], /^test=v%201;/);
  assert.match(headers[0], /Max-Age=3600/);
  assert.match(headers[0], /HttpOnly/);

  headers.length = 0;
  clearCookie(res, "test");
  assert.match(headers[0], /^test=;/);
  assert.match(headers[0], /Max-Age=0/);
});

test("cookie utilities respect NODE_ENV production for Secure flag", () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const headers: string[] = [];
    const res = { append: (_n: string, v: string) => headers.push(v) } as any;
    setCookie(res, "a", "b", 10);
    assert.match(headers[0], /; Secure$/);
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("asyncHandler catches and forwards errors to next()", async () => {
  let caughtError: any = null;
  const next = (err: any) => { caughtError = err; };
  const handler = asyncHandler(async () => {
    throw new Error("async failure");
  });

  handler({} as any, {} as any, next);

  // Wait for the microtask queue to process the rejected promise
  await new Promise(resolve => setTimeout(resolve, 0));
  
  assert.equal(caughtError?.message, "async failure");
});