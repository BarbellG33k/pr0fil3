import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { declineSpeculation, isSpeculativeRequest } from "../speculation.mjs";

const h = (init) => new Headers(init);

test("Speculation Rules prefetch and prerender are speculative", () => {
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "prefetch" })), true);
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "prefetch;prerender" })), true);
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "prefetch; anonymous-client-ip" })), true);
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "Prefetch" })), true);
});

test("legacy prefetch headers are speculative", () => {
  assert.equal(isSpeculativeRequest(h({ Purpose: "prefetch" })), true);
  assert.equal(isSpeculativeRequest(h({ "X-Moz": "prefetch" })), true);
});

test("ordinary navigations are not speculative", () => {
  assert.equal(isSpeculativeRequest(h({})), false);
  assert.equal(isSpeculativeRequest(h({ "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" })), false);
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "" })), false);
  assert.equal(isSpeculativeRequest(h({ "Sec-Purpose": "prefetcher" })), false);
});

test("declined speculation is a non-2xx, uncacheable, empty response", async () => {
  const res = declineSpeculation();
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(await res.text(), "");
});

test("worker declines speculation before logging a portfolio impression", () => {
  const src = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  const handler = src.slice(src.indexOf("async function handlePortfolio"));
  const guard = handler.indexOf("isSpeculativeRequest(request.headers)");
  const log = handler.indexOf("writeDataPoint");
  const cookie = handler.indexOf("Set-Cookie");
  assert.ok(guard > 0, "handlePortfolio checks for speculative requests");
  assert.ok(guard < log, "speculation guard runs before the impression write");
  assert.ok(guard < cookie, "speculation guard runs before variant cookie assignment");
});
