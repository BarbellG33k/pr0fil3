import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const PORTFOLIOS = [
  'executive_portfolio_herald.html',
  'executive_portfolio_cipher.html',
  'executive_portfolio_ember.html',
  'portfolio-apex.html',
  'portfolio-nova.html',
];

test('landing page leads with the executive portfolio while keeping resumes available', () => {
  const html = read('index.html');
  const primary = html.match(/<a[^>]*class="[^"]*primary-cta[^"]*"[^>]*>/);
  assert.ok(primary, 'landing page needs a primary portfolio CTA');
  assert.match(primary[0], /href="\/portfolio"/);
  assert.match(html, /href="resume\.html"/);
  assert.match(html, /href="resume-alt\.html"/);
  assert.match(html, /id="portfolio-paths"/);
  assert.match(html, /id="selected-outcomes"/);
  assert.match(html, /portfolio-content\.json/);
  assert.match(html, /id="portfolio-data"/);
  assert.match(html, /readEmbedded/);
  assert.match(html, /#path-/);
  const embedded = html.match(/<script type="application\/json" id="portfolio-data">([\s\S]*?)<\/script>/);
  assert.ok(embedded, 'landing page needs an embedded content fallback');
  const fallback = JSON.parse(embedded[1]);
  const shared = JSON.parse(read('portfolio-content.json'));
  assert.deepEqual(Object.keys(fallback).sort(), ['caseStudyGroups', 'selectedOutcomes']);
  assert.deepEqual(fallback.caseStudyGroups, shared.caseStudyGroups);
  assert.deepEqual(fallback.selectedOutcomes, shared.selectedOutcomes);
});

test('every portfolio exposes case studies and resume access in navigation', () => {
  for (const page of PORTFOLIOS) {
    const html = read(page);
    assert.match(html, /href="#case-studies"/, `${page}: case studies nav link`);
    assert.match(html, /href="resume\.html"/, `${page}: direct resume link`);
    assert.match(html, /data-pc="cards"/, `${page}: shared cards hook`);
    assert.match(html, /data-pc="outcomes"/, `${page}: shared outcomes hook`);
    const labels = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"[^>]*>/g)].map((match) => match[1]);
    assert.equal(labels.length, 4, `${page}: four associated form labels`);
    for (const id of labels) {
      assert.match(html, new RegExp(`<input\\b[^>]*\\bid="${id}"[^>]*>`), `${page}: input for ${id}`);
    }
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${page}: unique element IDs`);
  }
});

test('portfolio paths carry visitor-facing descriptions in the shared registry', () => {
  const data = JSON.parse(read('portfolio-content.json'));
  assert.equal(data.caseStudyGroups.length, 4);
  for (const group of data.caseStudyGroups) {
    assert.equal(typeof group.description, 'string', `${group.title}: description`);
    assert.ok(group.description.length >= 50, `${group.title}: useful description`);
    assert.match(group.id, /^[a-z0-9-]+$/, `${group.title}: stable path id`);
  }
});

test('every portfolio renders stable path anchors for deep links', () => {
  const loader = read('portfolio-content.js');
  assert.match(loader, /section\.id/);
  assert.match(loader, /restorePathAnchor/);
  assert.match(loader, /\^path-\[a-z0-9-\]\+\$/);
});
