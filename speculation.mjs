// Detects speculative (prefetch / prerender) navigations, such as those issued
// by Cloudflare Speed Brain via the Speculation Rules API.
//
// Chromium sends `Sec-Purpose: prefetch` (or `prefetch;prerender`). Older
// browsers and link-prefetch implementations send `Purpose: prefetch` or
// `X-Moz: prefetch`.
//
// Kept in its own module (no Workers-only imports) so it can be unit-tested
// under plain Node, like agent-classifier.mjs.

export function isSpeculativeRequest(headers) {
  const secPurpose = (headers.get("Sec-Purpose") || "").toLowerCase();
  if (/(^|[\s;,])prefetch($|[\s;,])/.test(secPurpose)) return true;

  const purpose = (headers.get("Purpose") || "").toLowerCase().trim();
  if (purpose === "prefetch") return true;

  const xMoz = (headers.get("X-Moz") || "").toLowerCase().trim();
  return xMoz === "prefetch";
}

// Response that declines a speculative request. A non-2xx status makes the
// browser discard the speculation and perform an ordinary navigation when the
// visitor actually clicks; that real request is the one that gets logged.
// no-store keeps any cache from reusing this refusal for the real navigation.
export function declineSpeculation() {
  return new Response(null, {
    status: 503,
    headers: {
      "Cache-Control": "no-store",
      "Retry-After": "0",
    },
  });
}
