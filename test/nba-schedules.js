'use strict';
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const section = html.match(/<section id="nba-budget"[^>]*>[\s\S]*?<\/section>/)[0];
const [estimates, direct] = section.split('<div id="schedule" hidden>');
assert.ok(direct && direct.includes('id="monthly"') && direct.includes('id="free-project"'));
assert.doesNotMatch(estimates, /\bhidden\b|\/signup\?/);
const cards = [...estimates.matchAll(/<a href="([^"]+)"><span>([^<]+)<\/span><strong>([^<]+)<\/strong><span>([^<]+)/g)];
const labels = new Set();
assert.equal(cards.length, 3);
for (const [, href, cadence, credits, choice] of cards) {
  const target = new URL(href.replaceAll('&amp;', '&'));
  assert.equal(target.origin + target.pathname + target.hash, 'https://parlay-api.com/playground#plan');
  const params = target.searchParams;
  assert.deepEqual(['sport','markets','live','hours'].map(key => params.get(key)), ['basketball_nba','h2h','0','12']);
  const minutes = Number(params.get('interval'));
  const days = Number(params.get('days'));
  const total = days * Math.ceil(720 / minutes);
  assert.equal(cadence, 'Every ' + minutes + ' min · ' + days + ' days');
  assert.equal(credits, total.toLocaleString('en-US') + ' credits');
  assert.equal(choice.split(' · ')[0], total <= 1000 ? 'Free' : 'Starter');
  labels.add(params.get('utm_campaign'));
}
assert.deepEqual([...labels], ['sheets_nba_day20','sheets_nba_day21','sheets_nba_5min']);
console.log('Three NBA schedules match the estimates and remain separate from preview-only signup choices');
