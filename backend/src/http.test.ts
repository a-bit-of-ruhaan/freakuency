import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response, NextFunction } from "express";
import { asyncHandler, asyncRouteError, clearCookie, readCookie, setCookie } from "./http.js";

test("asyncRouteError creates an error with a status code", () => {
  const error = asyncRouteError("Forbidden", 403);
  assert.ok(error instanceof Error);
  assert.equal(error.message, "Forbidden");
  assert.equal(error.status, 403);
});

test("readCookie extracts named cookies from header", () => {
  const req = {
    headers: {
      cookie: "foo=bar; baz=qux; encoded=%20hello%20"
    }
  } as unknown as Request;

  assert.equal(readCookie(req, "foo"), "bar");
  assert.equal(readCookie(req, "baz"), "qux");
  assert.equal(readCookie(req, "encoded"), " hello ");
  assert.equal(readCookie(req, "missing"), undefined);
});

test("readCookie returns undefined when no cookie header exists", () => {
  const req = { headers: {} } as unknown as Request;
  assert.equal(readCookie(req, "any"), undefined);
});

test("readCookie handles edge cases in cookie formatting", () => {
  const req = {
    headers: {
      cookie: "  spaced = value ; empty=; malformed"
    }
  } as unknown as Request;

  assert.equal(readCookie(req, "spaced"), "value");
  assert.equal(readCookie(req, "empty"), "");
  assert.equal(readCookie(req, "malformed"), undefined);
});

test("readCookie returns undefined for invalid URI encoding", () => {
  const req = {
    headers: {
      cookie: "bad=%E0%A4%A"
    }
  } as unknown as Request;
  assert.equal(readCookie(req, "bad"), undefined);
});

test("setCookie adds Set-Cookie header with expected attributes", () => {
  const originalEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "development";
    const values: string[] = [];
    const res = {
      append: (name: string, value: string) => {
        if (name === "Set-Cookie") values.push(value);
      }
    } as unknown as Response;

    setCookie(res, "test", "val", 60);
    assert.equal(values.length, 1);
    assert.match(values[0], /^test=val;/);
    assert.match(values[0], /Max-Age=60/);
    assert.match(values[0], /HttpOnly/);
    assert.doesNotMatch(values[0], /Secure/);

    process.env.NODE_ENV = "production";
    setCookie(res, "prod", "ok", 120);
    assert.match(values[1], /prod=ok;/);
    assert.match(values[1], /Secure/);
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("clearCookie sets cookie with Max-Age=0 to expire it", () => {
  const values: string[] = [];
  const res = {
    append: (name: string, value: string) => {
      if (name === "Set-Cookie") values.push(value);
    }
  } as unknown as Response;

  clearCookie(res, "session");
  assert.equal(values.length, 1);
  assert.match(values[0], /^session=;/);
  assert.match(values[0], /Max-Age=0/);
});

test("asyncHandler executes the wrapped function and handles success", async () => {
  let called = false;
  const req = {} as Request;
  const res = {} as Response;
  const next = (() => {}) as NextFunction;

  const handler = asyncHandler(async (r, s, n) => {
    assert.strictEqual(r, req);
    assert.strictEqual(s, res);
    assert.strictEqual(n, next);
    called = true;
  });

  await handler(req, res, next);
  assert.strictEqual(called, true);
});

test("asyncHandler catches async errors and passes them to next()", async () => {
  const error = new Error("Async failure");
  let caughtError: unknown;
  const req = {} as Request;
  const res = {} as Response;
  const next = ((err: unknown) => {
    caughtError = err;
  }) as NextFunction;

  const handler = asyncHandler(async () => {
    throw error;
  });

  await handler(req, res, next);
  assert.strictEqual(caughtError, error);
});