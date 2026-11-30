import assert from "node:assert/strict";
import test from "node:test";
import { resolveReviewReturnDestination } from "../src/js/core/review-return-destination.js";

const details = "/src/pages/details.html";
const fallback = "/src/pages/catalog.html";

test("preserves the canonical Details URL for Golden Reverie and Rose Veil", () => {
  for (const slug of ["golden-reverie", "rose-veil", "123", "a".repeat(100)]) {
    const destination = details + "?id=" + slug;
    assert.equal(resolveReviewReturnDestination(destination), destination);
  }
});

test("rejects absolute, protocol-relative and unsafe-scheme URLs", () => {
  for (const prefix of [
    "https://elsewhere.example", "https://aroma.example", "//elsewhere.example",
    "javascript:", "data:text/html,", "file://", "blob:https://aroma.example", "mailto:",
  ]) {
    assert.equal(resolveReviewReturnDestination(prefix + details + "?id=golden-reverie"), fallback);
  }
});

test("rejects unrelated or noncanonical application paths", () => {
  for (const path of [
    "/src/pages/cart.html", "/src/pages/signin.html", "/src/pages/catalog.html",
    "src/pages/details.html", "/other/src/pages/details.html", "/src/pages/../pages/details.html",
    "/src/pages/%64etails.html", "/src\\pages\\details.html",
  ]) {
    assert.equal(resolveReviewReturnDestination(path + "?id=golden-reverie"), fallback);
  }
});

test("rejects missing, malformed, and encoded identifiers", () => {
  for (const query of [
    "", "?", "?slug=rose-veil", "?id=", "?id=Rose-Veil", "?id=-rose", "?id=rose--veil",
    "?id=rose_veil", "?id=rose/veil", "?id=rose+veil", "?id=rose%2Fveil", "?id=rose%2Dveil",
    "?id=%72ose-veil", "?id=%2572ose-veil", "?id=rose-veil%00", "?id=%", "?id=" + "a".repeat(101),
  ]) {
    assert.equal(resolveReviewReturnDestination(details + query), fallback);
  }
});

test("rejects duplicate IDs, extra query parameters, and fragments", () => {
  for (const query of [
    "?id=rose-veil&id=golden-reverie", "?id=rose-veil&review=1",
    "?id=rose-veil&", "?id=rose-veil#review", "?id=rose-veil\n",
  ]) {
    assert.equal(resolveReviewReturnDestination(details + query), fallback);
  }
});

test("returns the same local Catalog fallback for absent or invalid destinations", () => {
  for (const destination of [undefined, null, false, {}, "", " "]) {
    assert.equal(resolveReviewReturnDestination(destination), fallback);
  }
});

test("uses a local deployment base and falls back to root for an unsafe base", () => {
  const destination = "/store" + details + "?id=rose-veil";
  assert.equal(resolveReviewReturnDestination(destination, "/store/"), destination);
  assert.equal(resolveReviewReturnDestination(details + "?id=rose-veil", "/store/"), "/store" + fallback);

  for (const base of ["//elsewhere.example/", "https://elsewhere.example/", "/store/../", "/store//", "/%2Fevil/"]) {
    assert.equal(resolveReviewReturnDestination(undefined, base), fallback);
  }
});
