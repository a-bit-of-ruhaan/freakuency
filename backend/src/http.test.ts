import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { asyncHandler, asyncRouteError, clearCookie, readCookie, setCookie } from "./http.js";

test("asyncRouteError creates an error with status", () => {
  const error = asyncRouteError("Not Found", 404);
  assert.ok(error instanceof Error);
  assert.equal(error.message, "Not Found");
  assert.equal(error.status, 404);
});

test("readCookie parses cookies from request headers", () => {
  const req = {
    headers: {
      cookie: "session=abc-123; theme=dark; encoded=val%20with%20space"
    }
  } as unknown as Request;

  assert.equal(readCookie(req, "session"), "abc-123");
  assert.equal(readCookie(req, "theme"), "dark");
  assert.equal(readCookie(req, "encoded"), "val with space");
  assert.equal(readCookie(req, "missing"), undefined);
});

test("readCookie handles whitespace around names and values", () => {
  const req = {
    headers: {
      cookie: "  foo = bar  ; baz=qux "
    }
  } as unknown as Request;

  assert.equal(readCookie(req, "foo"), "bar");
  assert.equal(readCookie(req, "baz"), "qux");
});

test("readCookie returns undefined on malformed input", () => {
  assert.equal(readCookie({ headers: {} } as Request, "any"), undefined);
  assert.equal(readCookie({ headers: { cookie: "key" } } as Request, "key"), undefined);
  assert.equal(readCookie({ headers: { cookie: "key=%E0%AF%BB" } } as Request, "key"), undefined);
});

test("setCookie appends correctly formatted Set-Cookie header", () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    const cookies: string[] = [];
    const res = {
      append: (name: string, value: string) => {
        if (name === "Set-Cookie") cookies.push(value);
      }
    } as unknown as Response;

    setCookie(res, "sid", "abc 123", 3600);
    assert.equal(cookies[0], "sid=abc%20123; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600");
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("setCookie adds Secure flag in production", () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const cookies: string[] = [];
    const res = {
      append: (name: string, value: string) => {
        if (name === "Set-Cookie") cookies.push(value);
      }
    } as unknown as Response;

    setCookie(res, "sid", "val", 60);
    assert.ok(cookies[0].endsWith("; Secure"));
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("clearCookie sets an expired cookie header", () => {
  const cookies: string[] = [];
  const res = {
    append: (name: string, value: string) => {
      if (name === "Set-Cookie") cookies.push(value);
    }
  } as unknown as Response;

  clearCookie(res, "session");
  assert.ok(cookies[0].startsWith("session=;"));
  assert.ok(cookies[0].includes("Max-Age=0"));
});

test("asyncHandler propagates errors to next()", async () => {
  let capturedError: any = null;
  const next = (err: any) => { capturedError = err; };
  
  const failingHandler = asyncHandler(async () => {
    throw new Error("failure");
  });

  await failingHandler({} as Request, {} as Response, next);
  assert.ok(capturedError instanceof Error);
  assert.equal(capturedError.message, "failure");
});

test("asyncHandler does not call next() on success", async () => {
  let nextCalled = false;
  const next = () => { nextCalled = true; };
  
  const successHandler = asyncHandler(async () => {
    return "done";
  });

  await successHandler({} as Request, {} as Response, next);
  assert.equal(nextCalled, false);
});