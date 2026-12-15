import { EmailMessage } from "cloudflare:email";

import { HARD_BLOCKED_CLASSES, classifyAgent } from "./agent-classifier.mjs";
import { declineSpeculation, isSpeculativeRequest } from "./speculation.mjs";

const FROM_ADDRESS = "info@guillermosalas.dev";
const TO_ADDRESS = "gsalast@gmail.com";

const VARIANTS = ["herald", "cipher", "ember"];
const COOKIE_NAME = "pv";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const RECENT_RANGES = new Map([
  ["1h", { hours: 1, bucketMinutes: 5 }],
  ["24h", { hours: 24, bucketMinutes: 60 }],
]);

// Traffic from these origins is rejected with 403 before routing - portfolio
// audience is US/EU/LatAm, and these origins produce only bot/spam volume.
// Extend here to block more countries.
const BLOCKED_COUNTRIES = ["RU", "CN"];

// Stamped by scripts/stamp-version.sh, which wrangler runs automatically via
// the `build.command` hook in wrangler.jsonc before every deploy - so the value
// is stamped even when the npm lifecycle is bypassed (`npx wrangler deploy`).
// Served at runtime from /api/version: serving it from the Worker rather than
// from stamped HTML means an edge-cached index.html can no longer pin the badge
// to a stale value. Stays as the literal placeholder in git - see the
// "Versioning" section in readme.md.
const BUILD_VERSION = "BUILD_VERSION_PLACEHOLDER";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Deliberately ahead of the traffic-quality gate. /api/version is a
    // deployment-health endpoint carrying nothing but the build string, and
    // keeping it reachable lets CI and uptime monitors verify what is actually
    // live without spoofing a browser User-Agent (`curl/` classifies as
    // SCRAPER, which the gate hard-blocks). It writes no analytics, so an
    // unblocked request here still never counts as an impression.
    if (url.pathname === "/api/version") {
      return handleVersion();
    }

    // Traffic-quality gate, applied to every path including /contact and
    // /admin. request.cf is only populated on the deployed edge (and
    // `wrangler dev --remote`); the `|| {}` fallback means local dev is never
    // geo-blocked. Blocked requests are rejected before any analytics write,
    // so they never count as impressions.
    const cf = request.cf || {};
    const agentClass = classifyAgent(request.headers.get("User-Agent"));

    if (BLOCKED_COUNTRIES.includes(cf.country) || HARD_BLOCKED_CLASSES.has(agentClass)) {
      return new Response("403 Forbidden", {
        status: 403,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return routeGatedRequest(request, env, url, {
      country: cf.country || "??",
      agentClass,
    });
  },
};

// Routes that sit behind the traffic-quality gate. Split out of fetch() so the
// gate and the routing table stay independently readable.
function routeGatedRequest(request, env, url, visitor) {
  if (url.pathname === "/contact" && request.method === "POST") {
    return handleContact(request, env);
  }

  if (url.pathname === "/portfolio") {
    return handlePortfolio(request, env, visitor);
  }

  if (url.pathname === "/admin") {
    const assetUrl = new URL("/admin-dashboard.html", request.url);
    return env.ASSETS.fetch(new Request(assetUrl, request));
  }

  if (url.pathname === "/api/analytics") {
    return handleAnalytics(env, url.searchParams.get("range"));
  }

  return env.ASSETS.fetch(request);
}

function handleVersion() {
  return new Response(JSON.stringify({ version: BUILD_VERSION }), {
    headers: {
      "Content-Type": "application/json",
      // Never cache - the badge must reflect the deployment actually running.
      "Cache-Control": "no-store, must-revalidate",
    },
  });
}

function parseVariantCookie(request) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  const value = match ? match[1] : null;
  return VARIANTS.includes(value) ? value : null;
}

function pickVariant() {
  return VARIANTS[Math.floor(Math.random() * VARIANTS.length)];
}

function impressionReferrer(request) {
  try {
    const referrer = new URL(request.headers.get("Referer"));
    if (!["https:", "http:"].includes(referrer.protocol)) return "(no referrer)";
    const site = new URL(request.url).hostname.replace(/^www\./, "");
    const host = referrer.hostname.replace(/^www\./, "");
    return host === site ? "(on-site)" : host;
  } catch {
    return "(no referrer)";
  }
}

async function handlePortfolio(request, env, { country, agentClass }) {
  // Speed Brain (Speculation Rules) prefetches /portfolio when a visitor hovers
  // the landing-page CTA. Serving it would log an impression and assign a
  // variant for a view that may never happen - and if the visitor does click,
  // the browser shows the prefetched copy and the real view never reaches the
  // Worker. Declining the speculation keeps the A/B data exact: the browser
  // falls back to a normal navigation on click, which is logged once, here.
  if (isSpeculativeRequest(request.headers)) {
    return declineSpeculation();
  }

  let variant = parseVariantCookie(request);
  let isNew = false;

  if (!variant) {
    variant = pickVariant();
    isNew = true;
  }

  // Log impression to Analytics Engine. blob3 = country aligns positionally
  // with the contact event's country blob. Store only the referrer hostname.
  if (env.ANALYTICS) {
    env.ANALYTICS.writeDataPoint({
      blobs: ["impression", variant, country, agentClass, impressionReferrer(request)],
      indexes: [variant],
    });
  }

  // Fetch the variant's HTML from static assets
  const assetUrl = new URL(`/executive_portfolio_${variant}.html`, request.url);
  const assetRequest = new Request(assetUrl, request);
  const response = await env.ASSETS.fetch(assetRequest);

  // Clone response so we can set headers
  const newResponse = new Response(response.body, response);

  if (isNew) {
    newResponse.headers.append(
      "Set-Cookie",
      `${COOKIE_NAME}=${variant}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`
    );
  }

  return newResponse;
}

async function queryRecentAnalytics(query, { hours, bucketMinutes }) {
  const end = Math.floor(Date.now() / 1000);
  const start = end - hours * 3600;
  const bucketSeconds = bucketMinutes * 60;
  const scope = `FROM portfolio WHERE blob1 = 'impression'
    AND timestamp >= toDateTime(${start}) AND timestamp < toDateTime(${end})`;
  const [timeline, countries, agents, referrers] = await Promise.all([
    query(`SELECT toUnixTimestamp(toStartOfInterval(timestamp, INTERVAL '${bucketMinutes}' MINUTE)) AS bucket,
      blob2 AS variant, sum(_sample_interval) AS count ${scope} GROUP BY bucket, variant ORDER BY bucket, variant`),
    query(`SELECT blob3 AS label, sum(_sample_interval) AS count ${scope} GROUP BY label ORDER BY count DESC, label`),
    query(`SELECT blob4 AS label, sum(_sample_interval) AS count ${scope} GROUP BY label ORDER BY count DESC, label`),
    query(`SELECT blob5 AS label, sum(_sample_interval) AS count ${scope} GROUP BY label ORDER BY count DESC, label LIMIT 10`),
  ]);

  const buckets = new Map();
  for (let bucket = Math.floor(start / bucketSeconds) * bucketSeconds; bucket < end; bucket += bucketSeconds) {
    buckets.set(bucket, { start: bucket, herald: 0, cipher: 0, ember: 0 });
  }
  for (const row of timeline) {
    const bucket = buckets.get(Number(row.bucket));
    if (bucket && VARIANTS.includes(row.variant)) bucket[row.variant] = Number(row.count);
  }

  const breakdown = (rows, emptyLabel) => rows.map(({ label, count }) => ({
    label: label || emptyLabel,
    count: Number(count),
  }));
  return {
    start,
    end,
    bucketMinutes,
    buckets: [...buckets.values()],
    countries: breakdown(countries, "??"),
    agents: breakdown(agents, "empty"),
    referrers: breakdown(referrers, "(unrecorded)"),
  };
}

function analyticsResponse(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function handleAnalytics(env, range) {
  if (range !== null && !RECENT_RANGES.has(range)) {
    return analyticsResponse({ error: "Unsupported analytics range" }, 400);
  }

  try {
    if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) {
      return analyticsResponse({ error: "Missing CF_API_TOKEN or CF_ACCOUNT_ID environment variables" }, 500);
    }

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`;
    const headers = {
      Authorization: `Bearer ${env.CF_API_TOKEN}`,
      "Content-Type": "text/plain",
    };
    const query = async (body) => {
      const response = await fetch(endpoint, { method: "POST", headers, body });
      if (!response.ok) throw new Error(`Analytics Engine returned ${response.status}`);
      const { data } = await response.json();
      if (!Array.isArray(data)) throw new Error("Analytics Engine returned no data array");
      return data;
    };

    if (range !== null) {
      return analyticsResponse(await queryRecentAnalytics(query, RECENT_RANGES.get(range)));
    }

    const [
      impressionRows,
      contactRows,
      dailyRows,
      contactsByCountryRows,
      topIspRows,
      impressionsByCountryRows,
      impressionsByAgentRows,
    ] = await Promise.all([
      query(`SELECT blob2 as variant, count() as count FROM portfolio WHERE blob1 = 'impression' GROUP BY variant ORDER BY variant`),
      query(`SELECT blob2 as variant, count() as count FROM portfolio WHERE blob1 = 'contact' GROUP BY variant ORDER BY variant`),
      // Cover the full retention window for the monthly grid and drill-down.
      query(`SELECT toDate(timestamp) as date, blob2 as variant, count() as count FROM portfolio WHERE blob1 = 'impression' AND timestamp > NOW() - INTERVAL '95' DAY GROUP BY date, variant ORDER BY date, variant`),
      query(`SELECT blob3 as country, count() as count FROM portfolio WHERE blob1 = 'contact' GROUP BY country ORDER BY count DESC`),
      query(`SELECT blob4 as asn, blob5 as isp, count() as count FROM portfolio WHERE blob1 = 'contact' GROUP BY asn, isp ORDER BY count DESC LIMIT 10`),
      query(`SELECT blob3 as country, count() as count FROM portfolio WHERE blob1 = 'impression' GROUP BY country ORDER BY count DESC`),
      query(`SELECT blob4 as agent_class, count() as count FROM portfolio WHERE blob1 = 'impression' GROUP BY agent_class ORDER BY count DESC`),
    ]);

    const impressions = { herald: 0, cipher: 0, ember: 0 };
    for (const row of impressionRows) {
      if (row.variant in impressions) {
        impressions[row.variant] = Number(row.count);
      }
    }

    const contacts = { herald: 0, cipher: 0, ember: 0 };
    for (const row of contactRows) {
      const variant = row.variant.replace("portfolio-", "");
      if (variant in contacts) {
        contacts[variant] = Number(row.count);
      }
    }

    const daily = dailyRows.map((row) => ({
      date: row.date,
      variant: row.variant,
      impressions: Number(row.count),
      contacts: 0,
    }));

    const contactsByCountry = {};
    for (const row of contactsByCountryRows) {
      if (row.country) contactsByCountry[row.country] = Number(row.count);
    }

    const topIsps = topIspRows.map((row) => ({
      asn: row.asn,
      isp: row.isp,
      count: Number(row.count),
    }));

    // Impression rows written before the traffic-quality deploy have empty
    // blob3/blob4; surface them as "??" / "empty" rather than dropping them.
    const impressionsByCountry = {};
    for (const row of impressionsByCountryRows) {
      const country = row.country || "??";
      impressionsByCountry[country] = (impressionsByCountry[country] || 0) + Number(row.count);
    }

    const impressionsByAgent = {};
    for (const row of impressionsByAgentRows) {
      const agentClass = row.agent_class || "empty";
      impressionsByAgent[agentClass] = (impressionsByAgent[agentClass] || 0) + Number(row.count);
    }

    const result = {
      impressions,
      contacts,
      contactsByCountry,
      topIsps,
      daily,
      impressionsByCountry,
      impressionsByAgent,
      // So the dashboard can flag blocked origins without duplicating the list.
      blockedCountries: BLOCKED_COUNTRIES,
    };

    return analyticsResponse(result);
  } catch (err) {
    console.error("Analytics error:", err);
    return analyticsResponse({ error: "Failed to fetch analytics" }, 502);
  }
}

async function handleContact(request, env) {
  try {
    const fd = await request.formData();
    const name    = (fd.get("name")    ?? "").trim() || "(not provided)";
    const email   = (fd.get("email")   ?? "").trim() || "(not provided)";
    const phone   = (fd.get("phone")   ?? "").trim() || "(not provided)";
    const subject = (fd.get("subject") ?? "").trim() || "(not provided)";
    const page    = (fd.get("page")    ?? "").trim() || "portfolio";

    // Edge-provided request metadata (free, in-process). request.cf is
    // populated in the deployed Worker / `wrangler dev --remote`, not the
    // dashboard Playground preview.
    const cf = request.cf || {};
    const ip        = request.headers.get("CF-Connecting-IP") || "(unknown)";
    const country   = cf.country || "??";
    const asn       = cf.asn ? `AS${cf.asn}` : "(unknown)";
    const isp       = cf.asOrganization || "(unknown)";
    const city      = cf.city || "(unknown)";
    const region    = cf.region || "(unknown)";
    const colo      = cf.colo || "(unknown)";
    const latitude  = cf.latitude || "(unknown)";
    const longitude = cf.longitude || "(unknown)";
    const timezone  = cf.timezone || "(unknown)";

    const rawEmail = [
      `MIME-Version: 1.0`,
      `From: Portfolio Contact <${FROM_ADDRESS}>`,
      `To: ${TO_ADDRESS}`,
      `Subject: [${country}] Portfolio contact from ${name}`,
      `Content-Type: text/plain; charset=utf-8`,
      ``,
      `Contact request submitted via online portfolio`,
      ``,
      `Name:    ${name}`,
      `Email:   ${email}`,
      `Phone:   ${phone}`,
      `Message: ${subject}`,
      `Source:  ${page}`,
      ``,
      `--- Submission metadata ---`,
      `IP:        ${ip}`,
      `Country:   ${country} (${city}, ${region})`,
      `ASN/ISP:   ${asn} / ${isp}`,
      `Edge colo: ${colo}`,
      `Location:  ${latitude}, ${longitude}`,
      `Timezone:  ${timezone}`,
    ].join("\r\n");

    const message = new EmailMessage(FROM_ADDRESS, TO_ADDRESS, rawEmail);
    await env.SEND_EMAIL.send(message);

    // Count the contact only after the email send is accepted. Store
    // aggregable geo/ASN dims for the dashboard; full IP/lat/long/timezone
    // stay in the email only (lower aggregation value, more PII).
    if (env.ANALYTICS) {
      env.ANALYTICS.writeDataPoint({
        blobs: ["contact", page, country, asn, isp, city, region, colo],
        indexes: [page],
      });
    }

    const referer = request.headers.get("Referer") ?? "/";
    return Response.redirect(referer, 303);
  } catch (err) {
    console.error("Contact form error:", err);
    return new Response("Failed to send. Please try again.", {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
