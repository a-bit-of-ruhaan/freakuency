import assert from "node:assert/strict";
import test from "node:test";
import { asyncHandler, readCookie, setCookie, clearCookie, asyncRouteError } from "./http.js";

test("readCookie extracts cookie values by name", () => {
  const req = {
    headers: {
      cookie: "session=abc-123; theme=light; _ga=GA1.2.123"
    }
  } as any;

  assert.equal(readCookie(req, "session"), "abc-123");
  assert.equal(readCookie(req, "theme"), "light");
  assert.equal(readCookie(req, "_ga"), "GA1.2.123");
  assert.equal(readCookie(req, "nonexistent"), undefined);
});

test("readCookie handles URL-encoded values and spacing", () => {
  const req = {
    headers: {
      cookie: " user = John%20Doe ;  other=val "
    }
  } as any;
  assert.equal(readCookie(req, "user"), "John Doe");
  assert.equal(readCookie(req, "other"), "val");
});

test("readCookie returns undefined for malformed URI components or missing headers", () => {
  assert.equal(readCookie({ headers: { cookie: "bad=%%%" } } as any, "bad"), undefined);
  assert.equal(readCookie({ headers: {} } as any, "any"), undefined);
});

test("setCookie and clearCookie append Set-Cookie headers", () => {
  const cookies: string[] = [];
  const res = {
    append: (name: string, value: string) => {
      if (name === "Set-Cookie") cookies.push(value);
    }
  } as any;

  setCookie(res, "session", "secret code", 3600);
  assert.equal(cookies.length, 1);
  assert.ok(cookies[0].includes("session=secret%20code;"));
  assert.ok(cookies[0].includes("Max-Age=3600"));

  clearCookie(res, "session");
  assert.equal(cookies.length, 2);
  assert.ok(cookies[1].includes("session=;"));
  assert.ok(cookies[1].includes("Max-Age=0"));
});

test("setCookie includes Secure flag based on NODE_ENV", () => {
  const originalEnv = process.env.NODE_ENV;
  try {
    const res = { append: (_n: string, v: string) => assert.ok(v.includes("; Secure")) } as any;
    process.env.NODE_ENV = "production";
    setCookie(res, "a", "b", 1);

    const res2 = { append: (_n: string, v: string) => assert.ok(!v.includes("; Secure")) } as any;
    process.env.NODE_ENV = "development";
    setCookie(res2, "a", "b", 1);
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("asyncRouteError creates error with status property", () => {
  const err = asyncRouteError("Conflict", 409);
  assert.equal(err.message, "Conflict");
  assert.equal(err.status, 409);
});

test("asyncHandler wraps async functions and forwards errors", async () => {
  const error = new Error("async failure");
  let caught: any;
  const next = (err: any) => { caught = err; };
  
  const handler = asyncHandler(async () => {
    throw error;
  });

  handler({} as any, {} as any, next);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(caught, error);
});
