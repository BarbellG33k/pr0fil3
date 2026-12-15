# pr0fil3

Static resume and portfolio site for Guillermo Salas, deployed via Cloudflare Workers and static assets.

Guillermo also owns [Factor317](https://factor317.com/), his public application
ideation and creation platform and bootstrapping holding identity. It is not a third
party, but this site speaks in Guillermo's own voice and is not Factor317-branded
(see `AGENTS.md`).

## Field guides

`enterprise-architecture-field-guide.html` ("Growth Without Architecture Is
Expensive") is published as a founding-principle asset and linked from the
landing page's "Founding principle" section. The diagram is generated from
`design/ea-blueprint/build.py` (one content model, three stylesheets) and
exported to `assets/ea-blueprint-{schematic,editorial,dashboard}.png`. The site
uses the **schematic** version; the editorial (landing palette) and dashboard
(cipher/ember palette) versions are kept as alternates. To change wording or
styling, edit `build.py` and re-run `design/ea-blueprint/render.sh`. Section 00 frames the guide as the anchor
for building engineering organizations in the age of agentic delivery.

## Repo guidance

- Credly (`https://www.credly.com/users/guillermo-salas/badges/credly`) is the
  source of record for badge-backed credentials (Microsoft Azure, IBM Cloud),
  stored as `credentialSources` in `resume-content.json`. Oracle, AWS and legacy
  Microsoft credentials are not on Credly. Re-check the profile (its
  `badges.json` endpoint) when adding or renewing credentials.
- Keep resume and portfolio content consistent across `resume-content.json`,
  `portfolio-content.json`, embedded fallback data in resume/portfolio HTML
  files, and static executive portfolio variants. `resume-content.json` owns
  resume-flavored copy (exec summary, builder narrative, experience, skills,
  certifications). `portfolio-content.json` owns portfolio-flavored copy
  (portfolio bio, hero tagline, case-study cards) delivered to all five
  portfolio pages. Edit copy in the JSON files, then mirror the same change
  into the embedded fallback payload of each HTML file (a
  `<script type="application/json" id="portfolio-data">` block in the
  portfolio HTML; a JS `EMBEDDED_DATA` constant in the resume HTML).
- Use absolute favicon paths (`/favicon.svg`) so direct pages and Worker-routed pages resolve the icon consistently.
- When describing database experience, do not imply that Guillermo's primary or direct Experity RDBMS focus is PostgreSQL. Experity's primary product workflows are SQL Server-backed at scale. PostgreSQL experience should be framed as coming from Chronicled, select Experity products, and personal projects.

## Portfolio content

The five portfolio pages (`executive_portfolio_herald.html`,
`executive_portfolio_cipher.html`, `executive_portfolio_ember.html`,
`portfolio-apex.html`, `portfolio-nova.html`) share one content source:

- `portfolio-content.json` - payload with `meta`, `summary` (the portfolio
  bio, distinct in voice from the resume summary), `hero.tagline`, and
  `caseStudyCards[]`. Each card has a `variants` array naming the portfolio
  pages it should appear on; the loader filters by the page's
  `data-pc-variant` attribute (falls back to `body[data-variant]`, then
  `all`).
- `portfolio-content.js` - the shared loader. It fetches
  `portfolio-content.json`, falls back to a
  `<script type="application/json" id="portfolio-data">` block embedded in
  each portfolio HTML (so `file://` previews still render), and hydrates
  DOM hooks tagged `data-pc="tagline|bio|cards"`. Pages with custom JS
  pipelines (`portfolio-apex.html`, `portfolio-nova.html`) call
  `PortfolioContent.whenReady()` inside their `loadResume()` and override
  the resume-content fields (bio, headline) with portfolio-content values
  before rendering.

URL suffix handling. Cipher and ember ship themed URL variants of each case
study (`case-study-…-cipher.html`, `…-ember.html`). The loader appends
`-cipher` / `-ember` only for those two variants and returns the base URL
unchanged for herald/apex/nova. Don't bake the suffix into the JSON - the
loader owns it.

Card templates are per-variant in the loader's `renderCardHtml()`. Cipher
and ember use `stat-card` (dashboard styling); apex uses inline
`stat-card`; nova uses editorial `bg-white p-8 editorial-shadow`; herald
uses rounded editorial `bg-white p-6 rounded-xl`. Add a card by writing its
copy in `portfolio-content.json`; the loader picks the template at render
time.



## Resume exports and templates

The executive resume uses the ATS theme by default. It shows the name,
headline and contact line in the document body. Summary, Experience, Skills,
Education, Certifications and AI Practice follow in one column. Other
executive themes use the alternate headline. The builder resume defaults to
Ledger. The pages save their theme preferences separately.

Both pages use `resume-export.js` for downloads. Education is always included
when present in `resume-content.json`. Print uses the selected theme.

* **PDF** uses Helvetica and preserves source punctuation, title commas,
  technology names and role subheadings. Each employer, title and date range
  has its own line. Early Career expands into five employment records with
  one shared technology list. Each skill category has one paragraph.
  PDF `ActualText` preserves each wrapped paragraph for text extraction.
* **TXT** uses plain text with uppercase section labels and underlines.
* **XML** uses HR-XML with one employment record per employer and additional
  sections in `UserArea`.
* **JSON** exports the original data.

TXT and XML omit editorial job subheadings and retain the Workday character
substitutions. Check the PDF locally with `pdftotext -layout` after changing
content or pagination.

## Versioning

`index.html` (only - not other pages) carries a small, unobtrusive build badge
fixed to the bottom-right corner: `a1b2c3d - Jul 10, 2026 14:32 UTC`. It's
plain text, not a link (this is a public page - no reason to expose the repo
URL to visitors). Its only purpose is letting you confirm, without doubt,
exactly which commit is live: view the deployed page, read the short SHA,
compare it to `git log --oneline -1` on `main`.

**How it works:**

- `worker.js` contains a literal `BUILD_VERSION_PLACEHOLDER` token in its
  `BUILD_VERSION` constant, and serves it from `/api/version` with
  `Cache-Control: no-store` - never edit that token by hand.
- `index.html` carries the same token in the badge element's inner text and
  `data-static` attribute, and resolves the badge at runtime: it renders the
  stamped static value immediately, prefers fresh values from `/api/version`
  when available, and provides a `dev (local)` fallback when run unstamped in
  local dev. The badge is never hidden with a `hidden` attribute.
- `scripts/stamp-version.sh` replaces the token in both files with the current
  `git rev-parse --short HEAD` and a UTC timestamp, then **fails the build** if
  any placeholder survived. Shipping the literal token makes the badge lie about
  what is live, and that failure used to be silent.
- `wrangler.jsonc` declares `build.command`, so wrangler runs the stamp script
  itself before **every** `wrangler deploy` and `wrangler dev`. This is the
  guard that matters: `package.json`'s `predeploy` hook only covers
  `npm run deploy`, and a bare `npx wrangler deploy` bypasses it and publishes
  the raw placeholder over a good deploy.
- `/api/version` is served **ahead of** the traffic-quality gate in `worker.js`.
  It carries only the build string and writes no analytics, and keeping it
  reachable lets CI and uptime monitors check the live build without spoofing a
  browser User-Agent (`curl/` classifies as a scraper, which the gate blocks).
- `.github/workflows/deploy.yml` verifies the deploy after the fact: it polls
  `/api/version` and fails the job unless the live build reports the short SHA
  it just deployed. A deploy can report success while a stale or unstamped
  build is serving - that is precisely what this catches

**Local side effect:** because wrangler now stamps on every invocation, running
`wrangler dev`, `wrangler deploy` or even `--dry-run` locally leaves `index.html`
and `worker.js` stamped in your working tree. `npm run deploy` reverts them via
`postdeploy`; after a bare wrangler command, revert by hand
(`git checkout index.html worker.js`). You cannot commit a stamped tree by
accident - `npm test` fails when the placeholder is missing
  immediately before `wrangler deploy`. This guarantees all deployments (CI or
  local `npm run deploy`) are stamped automatically.
- The stamped value is never committed back to git. Local `npm run deploy`
  restores tracked placeholders in `postdeploy`. In CI, the disposable
  checkout ensures stamped values only live in deployed files.
- Regression tests in `scripts/validate-version.test.mjs` (`npm run test:version`
  or `npm test`) assert that the badge element is unhidden, properly stamped,
  cannot be bypassed on deploy, and correctly resolves at runtime.

**Why the version is served from the Worker:** stamping HTML alone is not
reliable. A cached copy of `index.html` at the edge can pin the badge to a
stale value. `/api/version` is generated by the Worker per request and marked
`no-store`, so it always reflects the deployment actually running, and it
overrides the static fallback whenever the two disagree.

**Local preview:** run `npm run stamp-version` to see a real value before
`npm run dev`. Afterward, restore the placeholder in **both** `index.html` and
`worker.js` before committing anything - `git checkout index.html worker.js`
works if you have no other pending edits to those files, otherwise manually
replace the stamped text back to `BUILD_VERSION_PLACEHOLDER`. The tracked
copies in git should always contain the literal placeholder, never a stamped
value. Unstamped local previews cleanly display `dev (local)`.

**For future changes:** the badge markup only lives in `index.html`. If a
different page ever needs the same badge, copy the `.build-version-badge`
CSS block, the badge `<div>` (with its `id="build-version"` and
`data-static="BUILD_VERSION_PLACEHOLDER"` attributes) and the accompanying
resolver script into it - `scripts/stamp-version.sh` already replaces the
token across whichever files contain it, so no other change is required to
pick up a newly added page.


## Speculative prefetch and portfolio analytics

Cloudflare Speed Brain (Speculation Rules) can prefetch `/portfolio` when a
visitor hovers the landing-page CTA. The Worker declines those speculative
requests (`Sec-Purpose: prefetch`, legacy `Purpose`/`X-Moz: prefetch`) with an
empty `503` + `no-store`, before any impression is written or variant cookie
is set. The browser then performs a normal navigation on click, which is
logged exactly once. Simply skipping the log would under-count: a used
prefetch never reaches the Worker again. Detection lives in `speculation.mjs`
(tested in `scripts/speculation.test.mjs`). Other pages are still prefetched.
