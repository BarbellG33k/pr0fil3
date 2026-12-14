import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const LOADER = readFileSync(new URL('../portfolio-content.js', import.meta.url), 'utf8');
const VARIANTS = ['herald', 'cipher', 'ember', 'apex', 'nova'];

function card(slug, title, variants) {
  return { url: `case-study-${slug}.html`, title, category: 'Leadership', tagline: `${title} proof.`, variants };
}

const LEADERS = card('leaders', 'Developing Leaders');
const ORGANIZATIONS = card('organizations', 'Building Teams');
const PLATFORMS = card('platforms', 'Platform Delivery');
const AI_FRAMEWORK = card('ai-framework', 'Framework A & B');
const AI_LIFECYCLE = card('ai-lifecycle', 'Lifecycle C', ['herald', 'cipher', 'ember']);
const AI_DELIVERY = card('ai-delivery', 'AI Delivery');
const LEADERSHIP_PRACTICE = card('leadership-practice', 'Leadership Practice');
const UNASSIGNED = card('unassigned', 'Unassigned Practice');
const UNKNOWN_URL = 'case-study-unknown.html';

const FIXTURE = {
  hero: { tagline: 'Portfolio headline' },
  summary: 'Portfolio summary',
  caseStudyCards: [LEADERS, ORGANIZATIONS, PLATFORMS, AI_FRAMEWORK, AI_LIFECYCLE, AI_DELIVERY, LEADERSHIP_PRACTICE, UNASSIGNED],
  caseStudyGroups: [
    { id: 'leaders', title: 'Build Leaders', cards: [LEADERSHIP_PRACTICE.url, LEADERS.url, LEADERS.url, UNKNOWN_URL] },
    { id: 'organizations', title: 'Build Organizations', cards: [ORGANIZATIONS.url, LEADERS.url] },
    { id: 'platforms', title: 'Build Platforms', cards: [PLATFORMS.url] },
    {
      id: 'what-comes-next',
      title: 'Build What Comes Next',
      cards: [AI_DELIVERY.url, AI_FRAMEWORK.url],
      umbrella: {
        title: 'AI Engineering Practice',
        tagline: 'Delivery & governance.',
        members: [AI_LIFECYCLE.url, AI_FRAMEWORK.url, UNKNOWN_URL, AI_FRAMEWORK.url, LEADERS.url],
      },
    },
    { title: 'An empty path', cards: [UNKNOWN_URL], umbrella: { title: 'An empty umbrella', members: [UNKNOWN_URL] } },
  ],
  selectedOutcomes: [
    {
      value: 'Approximately 43%',
      label: 'Reduction in support-incident rework',
      timeframe: 'Year over year in an earlier application development leadership role',
      context: 'Guillermo Salas established an integrated intake, definition, alignment, and assignment process in that role.',
    },
  ],
};

async function loadPortfolio(data, variant = 'herald', { embedded = false } = {}) {
  const tagline = { textContent: '' };
  const bio = { textContent: '' };
  const cards = { dataset: { pcVariant: variant }, innerHTML: '' };
  const outcomes = { dataset: { pcVariant: variant }, hidden: true, innerHTML: '' };
  const hooks = new Map([
    ['[data-pc="tagline"]', [tagline]], ['[data-pc="bio"]', [bio]],
    ['[data-pc="cards"]', [cards]], ['[data-pc="outcomes"]', [outcomes]],
  ]);
  const window = {};
  runInNewContext(LOADER, {
    window,
    document: {
      querySelectorAll: (selector) => hooks.get(selector) || [],
      getElementById: (id) => embedded && id === 'portfolio-data' ? { textContent: JSON.stringify(data) } : null,
    },
    fetch: async () => ({ ok: !embedded, json: async () => data }),
  });
  await window.PortfolioContent.whenReady();
  return { tagline, bio, cards, outcomes };
}

function cardLinks(html) {
  return [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

test('renders configured paths and registry order with unique, complete coverage', async () => {
  const { cards } = await loadPortfolio({
    ...FIXTURE,
    caseStudyCards: [...FIXTURE.caseStudyCards, { ...LEADERS, title: 'Duplicate registry entry' }],
  });
  const html = cards.innerHTML;
  assert.deepEqual(
    [...html.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((match) => match[1]),
    ['Build Leaders', 'Build Organizations', 'Build Platforms', 'Build What Comes Next', 'More case studies'],
  );
  assert.match(html, /^<section id="path-leaders"/);
  assert.match(html, /<section id="path-more"/);
  assert.deepEqual(cardLinks(html), [
    LEADERS.url, LEADERSHIP_PRACTICE.url, ORGANIZATIONS.url, PLATFORMS.url,
    AI_DELIVERY.url, AI_FRAMEWORK.url, AI_LIFECYCLE.url, UNASSIGNED.url,
  ]);
  assert.doesNotMatch(html, /Duplicate registry entry|case-study-unknown|An empty path|An empty umbrella/);
});

test('keeps each visible umbrella member under its heading with a themed link and registry copy', async () => {
  for (const variant of VARIANTS) {
    const { cards } = await loadPortfolio(FIXTURE, variant);
    const html = cards.innerHTML;
    const dashboard = ['cipher', 'ember', 'apex'].includes(variant);
    const heading = variant === 'nova' ? 'h4' : 'h3';
    const subheading = variant === 'nova' ? 'h5' : 'h4';
    const suffix = ['cipher', 'ember'].includes(variant) ? `-${variant}` : '';
    assert.match(html, new RegExp(`<${heading} class="[^"]*${dashboard ? 'text-white' : 'text-primary-container'}[^"]*">Build What Comes Next</${heading}>`), variant);
    const umbrella = html.slice(html.indexOf('AI Engineering Practice'), html.indexOf('More case studies'));
    assert.match(umbrella, new RegExp(`^AI Engineering Practice</${subheading}>`), variant);
    assert.match(umbrella, /Delivery &amp; governance\./, variant);
    assert.match(umbrella, /Framework A &amp; B proof\./, variant);
    const expected = [`case-study-ai-framework${suffix}.html`];
    if (AI_LIFECYCLE.variants.includes(variant)) expected.push(`case-study-ai-lifecycle${suffix}.html`);
    assert.deepEqual(cardLinks(umbrella), expected, variant);
  }
});

test('ignores unknown URL references and preserves visible cards through unassigned coverage', async () => {
  const { cards } = await loadPortfolio({
    ...FIXTURE,
    caseStudyCards: [LEADERS],
    caseStudyGroups: [{ title: 'Unknown', cards: [UNKNOWN_URL, 'javascript:alert(1)'] }],
  });
  assert.deepEqual(cardLinks(cards.innerHTML), [LEADERS.url]);
  assert.match(cards.innerHTML, /More case studies/);
  assert.doesNotMatch(cards.innerHTML, /Unknown|javascript:/);
});

test('renders selected outcomes with the earlier-role timeframe and attribution together', async () => {
  const { outcomes } = await loadPortfolio(FIXTURE, 'apex', { embedded: true });
  assert.equal(outcomes.hidden, false);
  assert.match(outcomes.innerHTML, /<h2[^>]*>Selected outcomes<\/h2>/);
  const items = [...outcomes.innerHTML.matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((match) => match[1]);
  assert.equal(items.length, 1);
  for (const field of Object.values(FIXTURE.selectedOutcomes[0])) {
    assert.ok(items[0].includes(field), field);
  }
});

test('escapes group, umbrella, card, and outcome strings without copying raw markup', async () => {
  const unsafe = '<b>"&</b>';
  const record = { ...AI_FRAMEWORK, title: unsafe, tagline: unsafe, url: 'case-study-"quote".html' };
  const { cards, outcomes } = await loadPortfolio({
    ...FIXTURE,
    caseStudyCards: [record],
    caseStudyGroups: [{ title: unsafe, umbrella: { title: unsafe, tagline: unsafe, members: [record.url] } }],
    selectedOutcomes: [{ value: unsafe, label: unsafe, timeframe: unsafe, context: unsafe }],
  });
  const escaped = '&lt;b&gt;&quot;&amp;&lt;/b&gt;';
  assert.equal(cards.innerHTML.split(escaped).length - 1, 5);
  assert.deepEqual(cardLinks(cards.innerHTML), ['case-study-&quot;quote&quot;.html']);
  assert.equal(outcomes.innerHTML.split(escaped).length - 1, 4);
  assert.doesNotMatch(cards.innerHTML + outcomes.innerHTML, /<\/?b>/);
});

test('renders only complete outcome items and permits omitted context', async () => {
  const { outcomes } = await loadPortfolio({
    ...FIXTURE,
    selectedOutcomes: [
      { value: 'Delivered', label: 'Earlier result', timeframe: 'Prior role' },
      { value: 'Incomplete', label: 'Missing timeframe' },
    ],
  });
  assert.match(outcomes.innerHTML, /Delivered.*Earlier result.*Prior role/s);
  assert.doesNotMatch(outcomes.innerHTML, /Incomplete|undefined|null/);
  const empty = await loadPortfolio({ ...FIXTURE, selectedOutcomes: [{ value: 'Incomplete' }] });
  assert.equal(empty.outcomes.hidden, true);
  assert.equal(empty.outcomes.innerHTML, '');
});

test('preserves flat card markup, filters, and other hooks without groups or outcomes', async () => {
  const ungrouped = { hero: FIXTURE.hero, summary: FIXTURE.summary, caseStudyCards: [AI_LIFECYCLE, LEADERS] };
  const { cards, outcomes, bio, tagline } = await loadPortfolio(ungrouped, 'apex');
  assert.equal(cards.innerHTML, '<a class="stat-card block" href="case-study-leaders.html">'
    + '<div class="text-[9px] font-mono text-dashboard-accent uppercase mb-2">Leadership</div>'
    + '<h4 class="text-base font-bold text-white mb-2">Developing Leaders</h4>'
    + '<p class="text-xs text-dashboard-muted leading-relaxed">Developing Leaders proof.</p></a>');
  assert.equal(tagline.textContent, FIXTURE.hero.tagline);
  assert.equal(bio.textContent, FIXTURE.summary);
  assert.equal(outcomes.hidden, true);
  assert.equal(outcomes.innerHTML, '');
  const empty = await loadPortfolio({ ...ungrouped, caseStudyGroups: [], selectedOutcomes: [] }, 'apex');
  assert.equal(empty.cards.innerHTML, cards.innerHTML);
  assert.equal(empty.outcomes.hidden, true);
});
