/*
 * portfolio-content.js - shared loader for portfolio pages.
 *
 * Single source of truth: portfolio-content.json. Five portfolio pages
 * (herald, cipher, ember, apex, nova) all hydrate their bio, hero tagline,
 * and case-study cards from this file via the same loader, so the same
 * copy never lives in two places.
 *
 * Behavior:
 *   - Tries to fetch portfolio-content.json (live, edge-cached).
 *   - Falls back to a <script type="application/json" id="portfolio-data">
 *     block embedded in the page so the same content still renders when
 *     the JSON fetch is offline-blocked (e.g., file:// previews).
 *   - Once loaded, exposes window.PORTFOLIO_DATA and patches any DOM
 *     hooks with [data-pc="..."] attributes:
 *       data-pc="tagline" -> textContent of data.hero.tagline
 *       data-pc="bio"     -> textContent of data.summary
 *       data-pc="cards"   -> renders filtered case-study cards, grouped
 *                            when data.caseStudyGroups is supplied
 *       data-pc="outcomes" -> renders data.selectedOutcomes when present
 *
 *   Card filtering: each card declares which portfolio variants it
 *   appears on via a "variants" array; the loader filters by the
 *   page's data-pc-variant attribute on the hook element (or
 *   document.body.getAttribute("data-variant") defaulting to "all").
 *
 *   URL handling: case-study URLs are stored without variant suffix;
 *   caseStudyUrl(url, variant) appends "-<variant>" for cipher and
 *   ember; returns the original URL for herald/apex/nova.
 */
window.PortfolioContent = (function () {
  'use strict';

  let data = null;

  function esc(s) {
    return s == null ? '' : String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Resolve the current variant from a hook element's data-pc-variant
  // or document.body[data-variant]. Falls back to 'all' when neither is set.
  function currentVariant(el) {
    return (el && el.dataset && el.dataset.pcVariant) ||
      (document.body && document.body.dataset && document.body.dataset.variant) ||
      'all';
  }

  // Apply variant-specific URL suffix for case study links. Cipher and Ember
  // ship themed URL variants of each case study; the others reuse the base URL.
  function caseStudyUrl(url, variant) {
    if (!url) return url;
    if (variant !== 'cipher' && variant !== 'ember') return url;
    return url.replace(/\.html$/, '-' + variant + '.html');
  }

  function isDashboard(variant) {
    return variant === 'cipher' || variant === 'ember' || variant === 'apex';
  }

  const DASHBOARD_STYLES = {
    heading: 'font-bold text-white',
    muted: 'text-dashboard-muted',
    border: 'border-dashboard-border',
    accent: 'text-dashboard-accent',
  };
  const EDITORIAL_STYLES = {
    heading: 'font-headline font-semibold text-primary-container',
    muted: 'text-on-surface-variant',
    border: 'border-outline-variant/50',
    accent: 'text-secondary',
  };

  // Per-variant card templates matching existing per-variant styling.
  function renderCardHtml(c, variant, heading = 'h4') {
    const href = esc(caseStudyUrl(c.url, variant));
    if (variant === 'cipher' || variant === 'ember') {
      return `<a class="stat-card block hover:border-dashboard-accent/60 transition-colors" href="${href}">`
        + `<div class="text-[9px] font-mono text-dashboard-accent uppercase mb-2">${esc(c.category)}</div>`
        + `<${heading} class="text-base font-bold text-white mb-2">${esc(c.title)}</${heading}>`
        + `<p class="text-xs text-dashboard-muted leading-relaxed">${esc(c.tagline)}</p>`
        + '</a>';
    }
    if (variant === 'apex') {
      return `<a class="stat-card block" href="${href}">`
        + `<div class="text-[9px] font-mono text-dashboard-accent uppercase mb-2">${esc(c.category)}</div>`
        + `<${heading} class="text-base font-bold text-white mb-2">${esc(c.title)}</${heading}>`
        + `<p class="text-xs text-dashboard-muted leading-relaxed">${esc(c.tagline)}</p>`
        + '</a>';
    }
    if (variant === 'nova') {
      return `<a class="bg-white p-8 editorial-shadow border border-outline-variant/30 block hover:border-secondary/40 transition-colors" href="${href}">`
        + `<div class="text-[10px] font-label uppercase tracking-widest text-secondary mb-2">${esc(c.category)}</div>`
        + `<${heading} class="text-xl font-headline font-semibold text-primary-container mb-2">${esc(c.title)}</${heading}>`
        + `<p class="text-sm text-on-surface-variant leading-relaxed">${esc(c.tagline)}</p>`
        + '</a>';
    }
    // herald (default) - editorial card with rounded corners.
    return `<a class="bg-white p-6 rounded-xl editorial-shadow border border-outline-variant/30 block hover:border-secondary/40 transition-colors" href="${href}">`
      + `<div class="text-[10px] font-label uppercase tracking-widest text-secondary mb-2">${esc(c.category)}</div>`
      + `<${heading} class="text-lg font-headline font-medium text-primary-container mb-2">${esc(c.title)}</${heading}>`
      + `<p class="text-sm text-on-surface-variant leading-relaxed">${esc(c.tagline)}</p>`
      + '</a>';
  }

  function groupCards(cards, groups) {
    const destinations = new Map();
    const sections = [];

    function assignUrls(urls, entries) {
      if (!Array.isArray(urls)) return;
      for (const url of urls) {
        if (!destinations.has(url)) destinations.set(url, entries);
      }
    }

    for (const group of groups) {
      if (!group || typeof group.title !== 'string' || !group.title.trim()) continue;
      const section = {
        id: typeof group.id === 'string' ? group.id.trim() : '',
        title: group.title,
        description: group.description,
        umbrella: group.umbrella,
        cards: [],
        members: [],
      };
      sections.push(section);
      // The first path owns the URL. Within that path, an umbrella entry wins.
      assignUrls(group.umbrella?.members, section.members);
      assignUrls(group.cards, section.cards);
    }

    const other = { id: 'more', title: 'More case studies', cards: [], members: [] };
    const seen = new Set();
    for (const card of cards) {
      if (seen.has(card.url)) continue;
      seen.add(card.url);
      const entries = destinations.get(card.url) || other.cards;
      entries.push(card);
    }
    sections.push(other);
    return sections
      .filter((section) => section.cards.length || section.members.length)
      .map((section) => section === other && !section.description
        ? { ...section, description: 'Additional case studies and frameworks.' }
        : section);
  }

  function renderUmbrellaHtml(umbrella, members, variant, heading, styles) {
    const links = members.map(function (card) {
      return '<li>'
        + `<a class="text-sm font-medium underline underline-offset-4 ${styles.accent}" href="${esc(caseStudyUrl(card.url, variant))}">${esc(card.title)}</a>`
        + `<p class="text-sm leading-relaxed ${styles.muted}">${esc(card.tagline)}</p>`
        + '</li>';
    }).join('');
    return `<div class="border-l-2 ${styles.border} pl-4 py-2">`
      + `<${heading} class="text-lg ${styles.heading}">${esc(umbrella.title)}</${heading}>`
      + `<p class="mt-1 text-sm leading-relaxed ${styles.muted}">${esc(umbrella.tagline)}</p>`
      + `<ul class="mt-3 grid gap-3 sm:grid-cols-2" role="list">${links}</ul>`
      + '</div>';
  }

  function renderGroupedCardsHtml(cards, groups, variant) {
    const dashboard = isDashboard(variant);
    const styles = dashboard ? DASHBOARD_STYLES : EDITORIAL_STYLES;
    const heading = variant === 'nova' ? 'h4' : 'h3';
    const subheading = variant === 'nova' ? 'h5' : 'h4';
    const grid = variant === 'nova' ? 'md:grid-cols-3 gap-6'
      : `md:grid-cols-2 lg:grid-cols-3 ${dashboard ? 'gap-4' : 'gap-6'}`;

    return groupCards(cards, groups).map(function (section) {
      const cardGrid = section.cards.length
        ? `<div class="grid grid-cols-1 ${grid}">${section.cards.map((card) => renderCardHtml(card, variant, subheading)).join('')}</div>`
        : '';
      const umbrella = section.members.length
        ? renderUmbrellaHtml(section.umbrella, section.members, variant, subheading, styles)
        : '';
      const description = section.description
        ? `<p class="max-w-3xl text-sm leading-relaxed ${styles.muted}">${esc(section.description)}</p>`
        : '';
      const anchor = /^[a-z0-9-]+$/.test(section.id) ? ` id="path-${section.id}"` : '';
      return `<section${anchor} class="col-span-full space-y-4 scroll-mt-28">`
        + `<${heading} class="text-xl ${styles.heading}">${esc(section.title)}</${heading}>`
        + description + cardGrid + umbrella + '</section>';
    }).join('');
  }

  function renderOutcomesHtml(outcomes, variant) {
    if (!Array.isArray(outcomes)) return '';
    const items = outcomes.filter((item) => item && [item.value, item.label, item.timeframe]
      .every((field) => typeof field === 'string' && field.trim()));
    if (!items.length) return '';

    const styles = isDashboard(variant) ? DASHBOARD_STYLES : EDITORIAL_STYLES;
    const list = items.map(function (item) {
      const context = item.context ? `<p class="mt-1 text-sm ${styles.muted}">${esc(item.context)}</p>` : '';
      return '<li class="max-w-md">'
        + `<p class="text-xl font-semibold ${styles.accent}">${esc(item.value)}</p>`
        + `<p class="text-sm ${styles.heading}">${esc(item.label)}</p>`
        + `<p class="mt-1 text-sm ${styles.muted}">${esc(item.timeframe)}</p>`
        + context + '</li>';
    }).join('');
    return `<section class="border-y ${styles.border} py-4">`
      + `<h2 class="mb-3 text-base ${styles.heading}">Selected outcomes</h2>`
      + `<ul class="flex flex-wrap gap-x-10 gap-y-4" role="list">${list}</ul>`
      + '</section>';
  }

  function hydrate() {
    if (!data) return;
    document.querySelectorAll('[data-pc="tagline"]').forEach(function (el) {
      el.textContent = data.hero.tagline;
    });
    document.querySelectorAll('[data-pc="bio"]').forEach(function (el) {
      el.textContent = data.summary;
    });
    document.querySelectorAll('[data-pc="cards"]').forEach(function (el) {
      const variant = currentVariant(el);
      const cards = (data.caseStudyCards || []).filter(function (c) {
        return !c.variants || c.variants.indexOf(variant) !== -1 || variant === 'all';
      });
      const groups = data.caseStudyGroups;
      el.innerHTML = Array.isArray(groups) && groups.length
        ? renderGroupedCardsHtml(cards, groups, variant)
        : cards.map(function (c) { return renderCardHtml(c, variant); }).join('');
    });
    document.querySelectorAll('[data-pc="outcomes"]').forEach(function (el) {
      const html = renderOutcomesHtml(data.selectedOutcomes, currentVariant(el));
      el.innerHTML = html;
      el.hidden = !html;
    });
  }

  function setData(d) {
    data = d;
    window.PORTFOLIO_DATA = d;
    document.querySelectorAll('[data-pc-status="loading"]').forEach(function (e) {
      e.removeAttribute('data-pc-status');
    });
    hydrate();
    restorePathAnchor();
  }

  // A direct /portfolio#path-<id> visit resolves before hydration has created
  // the path sections. Re-apply only path anchors after the first render.
  function restorePathAnchor() {
    if (typeof window === 'undefined' || !window.location) return;
    const id = window.location.hash ? window.location.hash.slice(1) : '';
    if (!/^path-[a-z0-9-]+$/.test(id)) return;
    const target = document.getElementById ? document.getElementById(id) : null;
    if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView();
  }

  function fetchLive() {
    return fetch('portfolio-content.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('bad status')); });
  }

  function readEmbedded() {
    const el = document.getElementById('portfolio-data');
    return el ? JSON.parse(el.textContent) : null;
  }

  // Start the load on script execution so callers reading PORTFOLIO_DATA
  // synchronously after this script only see data that wasn't ready yet.
  // Promise exposes .then(cb) so pages can wait before driving their own
  // custom rendering.
  const ready = fetchLive()
    .then(setData)
    .catch(function () {
      const d = readEmbedded();
      if (d) setData(d);
    });

  return {
    data: function () { return data; },
    whenReady: function (cb) {
      return ready.then(function () {
        return typeof cb === 'function' ? cb(data) : data;
      });
    },
    caseStudyUrl: caseStudyUrl,
    esc: esc,
    hydrate: hydrate
  };
})();
