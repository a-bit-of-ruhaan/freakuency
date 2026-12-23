import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { asyncHandler, asyncRouteError, clearCookie, readCookie, setCookie } from "./http.js";

test("readCookie parses a specific cookie by name", () => {
  const request = {
    headers: {
      cookie: "session_id=12345; theme=dark; user=john%20doe",
    },
  } as unknown as Request;

  assert.equal(readCookie(request, "session_id"), "12345");
  assert.equal(readCookie(request, "theme"), "dark");
  assert.equal(readCookie(request, "user"), "john doe");
  assert.equal(readCookie(request, "missing"), undefined);
});

test("readCookie handles missing or empty cookie header", () => {
  assert.equal(readCookie({ headers: {} } as Request, "any"), undefined);
  assert.equal(readCookie({ headers: { cookie: "" } } as Request, "any"), undefined);
});

test("readCookie handles malformed cookies", () => {
  const request = {
    headers: {
      cookie: "valid=1; malformed; also_valid=2",
    },
  } as unknown as Request;

  assert.equal(readCookie(request, "valid"), "1");
  assert.equal(readCookie(request, "also_valid"), "2");
  assert.equal(readCookie(request, "malformed"), undefined);
});

test("readCookie handles invalid URI encoding", () => {
  const request = {
    headers: {
      cookie: "bad=%E0%A4%A",
    },
  } as unknown as Request;

  assert.equal(readCookie(request, "bad"), undefined);
});

test("setCookie appends a Set-Cookie header with correct attributes", () => {
  let appendedName = "";
  let appendedValue = "";
  const response = {
    append: (name: string, value: string) => {
      appendedName = name;
      appendedValue = value;
    },
  } as unknown as Response;

  setCookie(response, "pref", "val", 3600);
  assert.equal(appendedName, "Set-Cookie");
  assert.ok(appendedValue.startsWith("pref=val;"));
  assert.ok(appendedValue.includes("Max-Age=3600"));
  assert.ok(appendedValue.includes("HttpOnly"));
  assert.ok(appendedValue.includes("SameSite=Lax"));
});

test("clearCookie appends a Set-Cookie header with zero Max-Age", () => {
  let appendedValue = "";
  const response = {
    append: (_name: string, value: string) => {
      appendedValue = value;
    },
  } as unknown as Response;

  clearCookie(response, "session");
  assert.ok(appendedValue.startsWith("session=;"));
  assert.ok(appendedValue.includes("Max-Age=0"));
});

test("cookie functions use Secure flag in production", () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    let appendedValue = "";
    const response = {
      append: (_name: string, value: string) => {
        appendedValue = value;
      },
    } as unknown as Response;

    setCookie(response, "a", "b", 10);
    assert.ok(appendedValue.endsWith("; Secure"));

    clearCookie(response, "c");
    assert.ok(appendedValue.endsWith("; Secure"));
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("asyncRouteError creates an error with a status property", () => {
  const error = asyncRouteError("Forbidden", 403);
  assert.ok(error instanceof Error);
  assert.equal(error.message, "Forbidden");
  assert.equal(error.status, 403);
});

test("asyncHandler catches async errors and passes them to next", async () => {
  let capturedError: unknown;
  const next = (err?: unknown) => {
    capturedError = err;
  };

  const handler = asyncHandler(async () => {
    throw new Error("async failure");
  });

  handler({} as any, {} as any, next);

  await new Promise((resolve) => setImmediate(resolve));

  assert.ok(capturedError instanceof Error);
  assert.equal((capturedError as Error).message, "async failure");
});

test("asyncHandler works for successful operations", async () => {
  let called = false;
  const next = () => {
    throw new Error("next should not be called");
  };

  const handler = asyncHandler(async () => {
    called = true;
  });

  handler({} as any, {} as any, next);
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(called, true);
});
