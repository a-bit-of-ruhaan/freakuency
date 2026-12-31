import assert from "node:assert/strict";
import test from "node:test";
import { normalizeText, normalizeGenres, escapeArchiveQuery } from "./archive.js";

test("normalizeText handles strings, arrays, and fallbacks", () => {
  assert.equal(normalizeText("  hello world  ", "fallback"), "hello world");
  assert.equal(normalizeText(["  part 1", "part 2  "], "fallback"), "part 1, part 2");
  assert.equal(normalizeText(undefined, "fallback"), "fallback");
  assert.equal(normalizeText("", "fallback"), "fallback");
  assert.equal(normalizeText("   ", "fallback"), "fallback");

  const longText = "a".repeat(1000);
  const normalized = normalizeText(longText, "fallback");
  assert.equal(normalized.length, 500);
  assert.equal(normalized, "a".repeat(500));
});

test("normalizeGenres parses and cleans genre lists", () => {
  const input1 = "Rock, Pop; Jazz";
  const input2 = ["Electronic", "Ambient; IDM"];
  const input3 = "a";
  const input4 = "this genre name is way too long to be included in the list";
  const input5 = ["Valid", 123, null, { not: "a string" }, "Also Valid"];

  const result = normalizeGenres(input1, input2, input3, input4, input5, "Rock");
  assert.deepEqual(result, ["Rock", "Pop", "Jazz", "Electronic", "Ambient", "IDM", "Valid", "Also Valid"]);
});

test("normalizeGenres limits the number of results", () => {
  const manyGenres = Array.from({ length: 20 }, (_, i) => `Genre${i}`);
  const result = normalizeGenres(manyGenres);
  assert.equal(result.length, 8);
  assert.deepEqual(result, ["Genre0", "Genre1", "Genre2", "Genre3", "Genre4", "Genre5", "Genre6", "Genre7"]);
});

test("escapeArchiveQuery escapes special characters for IA search", () => {
  const input = "+ - & | ! ( ) { } [ ] ^ \" ~ * ? : \\ /";
  const expected = "\\+ \\- \\& \\| \\! \\( \\) \\{ \\} \\[ \\] \\^ \\\" \\~ \\\* \\? \\: \\\\ \\/";
  assert.equal(escapeArchiveQuery(input), expected);

  assert.equal(escapeArchiveQuery("normal text"), "normal text");
});
