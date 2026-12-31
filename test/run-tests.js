#!/usr/bin/env node
/**
 * Tests for the calculation and parsing logic in Code.gs, run under node.
 *
 * How this works, and what it does and does not prove:
 *
 * Google Apps Script cannot be executed headless, so these tests load
 * Code.gs into a plain V8 context (node's vm module) with the Apps Script
 * services it touches (UrlFetchApp, CacheService, PropertiesService)
 * replaced by small mocks. The URL-fetch layer is mocked with fixture
 * files recorded from the real ParlayAPI endpoints (see
 * test/fixtures/README.md for what was captured and when).
 *
 * That means the pure logic (odds conversion, devig math consistency,
 * grid building, best-line selection, caching, error mapping) is genuinely
 * executed and asserted here. What is NOT covered: the Apps Script runtime
 * itself (custom function authorization, real CacheService semantics, the
 * menu UI). Smoke-test those by installing Code.gs in a real sheet and
 * running =PARLAY_STATUS() and =PARLAY_ODDS("nba").
 *
 * Run: node test/run-tests.js
 */

'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const fixturesDir = path.join(__dirname, 'fixtures');
const fixture = (name) => fs.readFileSync(path.join(fixturesDir, name), 'utf8');

/* ------------------------------------------------------------------ */
/* Mock Apps Script services                                          */
/* ------------------------------------------------------------------ */

let fetchLog = [];       // {url, headers}
let routes = [];         // {match: substring, code, body}

function route(match, code, body) {
  routes.push({ match, code, body });
}

const mockUrlFetchApp = {
  fetch(url, options) {
    fetchLog.push({ url, headers: (options && options.headers) || {} });
    const r = routes.find((x) => url.includes(x.match));
    if (!r) throw new Error('mock: no route for ' + url);
    return {
      getResponseCode: () => r.code,
      getContentText: () => r.body,
    };
  },
};

function makeCache() {
  const store = new Map();
  return {
    get: (k) => (store.has(k) ? store.get(k) : null),
    put: (k, v, _ttl) => { store.set(k, v); },
    _store: store,
  };
}

function makeProps() {
  const store = new Map();
  return {
    getProperty: (k) => (store.has(k) ? store.get(k) : null),
    setProperty: (k, v) => { store.set(k, String(v)); },
    deleteProperty: (k) => { store.delete(k); },
  };
}

let scriptCache = makeCache();
let scriptProps = makeProps();

const context = {
  UrlFetchApp: mockUrlFetchApp,
  CacheService: { getScriptCache: () => scriptCache },
  PropertiesService: { getScriptProperties: () => scriptProps },
  // Menu tests install a temporary dialog mock.
  SpreadsheetApp: null,
  console,
};

vm.createContext(context);
const code = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
vm.runInContext(code, context, { filename: 'Code.gs' });

function resetWorld() {
  fetchLog = [];
  routes = [];
  scriptCache = makeCache();
  scriptProps = makeProps();
}

/* ------------------------------------------------------------------ */
/* Tiny test runner                                                   */
/* ------------------------------------------------------------------ */

let passed = 0;
let failed = 0;
function test(name, fn) {
  resetWorld();
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (e) {
    failed++;
    console.error('  FAIL ' + name);
    console.error('       ' + e.message);
  }
}

function assertThrowsMessage(fn, substr) {
  let threw = false;
  try { fn(); } catch (e) {
    threw = true;
    assert.ok(e.message.includes(substr),
      `expected error containing "${substr}", got "${e.message}"`);
  }
  assert.ok(threw, 'expected an error containing "' + substr + '" but nothing was thrown');
}

// Arrays built inside the vm context have a different Array prototype than
// the host realm, which trips assert.deepStrictEqual. Compare by value.
function assertSameJson(actual, expected) {
  assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected));
}

/**
 * Independent re-implementation of "best h2h price for a team", used to
 * cross-check the grid code against whatever the recorded fixture holds.
 * (Sandbox prices are randomized per capture, so tests derive expectations
 * from the fixture instead of hardcoding prices.)
 */
function fixtureBest(events, teamSubstr) {
  let best = null;
  for (const ev of events) {
    for (const bk of ev.bookmakers || []) {
      for (const mk of bk.markets || []) {
        if (mk.key !== 'h2h') continue;
        for (const oc of mk.outcomes || []) {
          if (!String(oc.name).toLowerCase().includes(teamSubstr)) continue;
          if (!best || oc.price > best.price) {
            best = { price: oc.price, book: bk.title, name: oc.name };
          }
        }
      }
    }
  }
  return best;
}

/** Price a given book lists for a team in the fixture, or undefined. */
function fixturePrice(events, teamSubstr, bookKey) {
  for (const ev of events) {
    for (const bk of ev.bookmakers || []) {
      if (bk.key !== bookKey) continue;
      for (const mk of bk.markets || []) {
        if (mk.key !== 'h2h') continue;
        for (const oc of mk.outcomes || []) {
          if (String(oc.name).toLowerCase().includes(teamSubstr)) return oc.price;
        }
      }
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* 1. Pure odds math                                                  */
/* ------------------------------------------------------------------ */

console.log('odds math');

test('american to decimal: -110 -> 1.9091', () => {
  assert.ok(Math.abs(context.parlayAmericanToDecimal_(-110) - 1.90909) < 1e-4);
});

test('american to decimal: +150 -> 2.5', () => {
  assert.strictEqual(context.parlayAmericanToDecimal_(150), 2.5);
});

test('american to decimal: +100 -> 2.0 and -100 -> 2.0', () => {
  assert.strictEqual(context.parlayAmericanToDecimal_(100), 2);
  assert.strictEqual(context.parlayAmericanToDecimal_(-100), 2);
});

test('american to decimal rejects -50', () => {
  assertThrowsMessage(() => context.parlayAmericanToDecimal_(-50), 'not a valid American price');
});

test('decimal to american: 2.5 -> 150, 1.9091 -> -110', () => {
  assert.strictEqual(context.parlayDecimalToAmerican_(2.5), 150);
  assert.strictEqual(context.parlayDecimalToAmerican_(1.9091), -110);
});

test('round trip american -> decimal -> american for common prices', () => {
  [-500, -250, -110, -105, 100, 105, 120, 250, 900].forEach((a) => {
    const back = context.parlayDecimalToAmerican_(context.parlayAmericanToDecimal_(a));
    assert.strictEqual(back, a === -100 ? 100 : a, 'failed for ' + a);
  });
});

test('parlayToDecimalAny_ handles "+150", -110, 1.91', () => {
  assert.strictEqual(context.parlayToDecimalAny_('+150'), 2.5);
  assert.ok(Math.abs(context.parlayToDecimalAny_(-110) - 1.90909) < 1e-4);
  assert.strictEqual(context.parlayToDecimalAny_(1.91), 1.91);
});

test('parlayToDecimalAny_ rejects garbage and sub-1 decimals', () => {
  assertThrowsMessage(() => context.parlayToDecimalAny_('abc'), 'could not read odds');
  assertThrowsMessage(() => context.parlayToDecimalAny_(0.5), 'could not read odds');
});

/* ------------------------------------------------------------------ */
/* 2. Sport and market resolution                                     */
/* ------------------------------------------------------------------ */

console.log('aliases');

test('sport aliases resolve for live mode', () => {
  assert.strictEqual(context.parlayResolveSport_('nba', false), 'basketball_nba');
  assert.strictEqual(context.parlayResolveSport_('NFL', false), 'americanfootball_nfl');
  assert.strictEqual(context.parlayResolveSport_('epl', false), 'soccer_epl');
  assert.strictEqual(context.parlayResolveSport_('basketball_nba', false), 'basketball_nba');
});

test('sport aliases resolve for sandbox mode, epl maps to sandbox key', () => {
  assert.strictEqual(context.parlayResolveSport_('epl', true), 'soccer_england_premier_league');
  assert.strictEqual(context.parlayResolveSport_('nhl', true), 'icehockey_nhl');
});

test('sandbox mode rejects sports the sandbox does not carry, with key hint', () => {
  assertThrowsMessage(() => context.parlayResolveSport_('ncaaf', true), 'free API key');
});

test('market aliases: moneyline/ml -> h2h, spread -> spreads, ou -> totals', () => {
  assert.strictEqual(context.parlayResolveMarket_('moneyline'), 'h2h');
  assert.strictEqual(context.parlayResolveMarket_('ML'), 'h2h');
  assert.strictEqual(context.parlayResolveMarket_(''), 'h2h');
  assert.strictEqual(context.parlayResolveMarket_(undefined), 'h2h');
  assert.strictEqual(context.parlayResolveMarket_('spread'), 'spreads');
  assert.strictEqual(context.parlayResolveMarket_('o/u'), 'totals');
});

test('unknown market throws a friendly error', () => {
  assertThrowsMessage(() => context.parlayResolveMarket_('props'), 'unknown market');
});

/* ------------------------------------------------------------------ */
/* 3. Grid building from a recorded sandbox payload                   */
/* ------------------------------------------------------------------ */

console.log('odds grid');

const nbaEvents = JSON.parse(fixture('sandbox_odds_nba.json'));

test('grid has header with fixed columns then books, rows for every side', () => {
  const grid = context.parlayOddsGrid_(nbaEvents, 'h2h', true);
  assertSameJson(grid[0].slice(0, 5),
    ['Matchup [DEMO DATA]', 'Start (UTC)', 'Side', 'Best', 'Best Book']);
  assert.ok(grid[0].includes('Draftkings'));
  assert.ok(grid[0].includes('Pinnacle'));
  // 3 events x 2 sides = 6 data rows
  assert.strictEqual(grid.length, 1 + nbaEvents.length * 2);
});

test('best price and best book match an independent scan of the fixture', () => {
  const grid = context.parlayOddsGrid_(nbaEvents, 'h2h', true);
  const expected = fixtureBest(nbaEvents, 'lakers');
  const lakersRow = grid.find((r) => r[2] === expected.name);
  assert.ok(lakersRow, 'no Lakers row');
  assert.strictEqual(lakersRow[3], expected.price);
  assert.strictEqual(lakersRow[4], expected.book);
});

test('book columns carry each book\'s own price from the fixture', () => {
  const grid = context.parlayOddsGrid_(nbaEvents, 'h2h', true);
  const header = grid[0];
  const lakersRow = grid.find((r) => r[2] === 'Los Angeles Lakers');
  ['draftkings', 'fanduel', 'kalshi'].forEach((bookKey) => {
    const title = bookKey.charAt(0).toUpperCase() + bookKey.slice(1);
    const expected = fixturePrice(nbaEvents, 'lakers', bookKey);
    assert.ok(expected !== undefined, 'fixture lost book ' + bookKey);
    assert.strictEqual(lakersRow[header.indexOf(title)], expected, 'column ' + title);
  });
});

test('live mode header carries no DEMO tag', () => {
  const grid = context.parlayOddsGrid_(nbaEvents, 'h2h', false);
  assert.strictEqual(grid[0][0], 'Matchup');
});

test('empty market in demo mode explains the sandbox limitation', () => {
  assertThrowsMessage(() => context.parlayOddsGrid_(nbaEvents, 'spreads', true),
    'the demo (sandbox) returned no spreads prices');
});

test('outcome labels include points when present', () => {
  const withPoints = [{
    home_team: 'A', away_team: 'B', commence_time: 't',
    bookmakers: [{
      key: 'dk', title: 'DK',
      markets: [{
        key: 'totals',
        outcomes: [
          { name: 'Over', price: -110, point: 221.5 },
          { name: 'Under', price: -110, point: 221.5 },
        ],
      }],
    }],
  }];
  const grid = context.parlayOddsGrid_(withPoints, 'totals', false);
  assert.strictEqual(grid[1][2], 'Over 221.5');
  assert.strictEqual(grid[2][2], 'Under 221.5');
});

/* ------------------------------------------------------------------ */
/* 4. Best line selection                                             */
/* ------------------------------------------------------------------ */

console.log('best line');

test('parlayBestRows_ finds the best Lakers price across books', () => {
  const rows = context.parlayBestRows_(nbaEvents, 'lakers', 'h2h');
  assert.strictEqual(rows.length, 1);
  const expected = fixtureBest(nbaEvents, 'lakers');
  const [side, price, book, matchup] = rows[0];
  assert.strictEqual(side, expected.name);
  assert.strictEqual(price, expected.price);
  assert.strictEqual(book, expected.book);
  assert.ok(matchup.includes('Boston Celtics @ Los Angeles Lakers'));
});

test('parlayBestRows_ match is case-insensitive substring', () => {
  const rows = context.parlayBestRows_(nbaEvents, 'CELTICS', 'h2h');
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0][0], 'Boston Celtics');
});

test('parlayBestRows_ returns empty for unknown team', () => {
  assertSameJson(context.parlayBestRows_(nbaEvents, 'zzz', 'h2h'), []);
});

/* ------------------------------------------------------------------ */
/* 5. End-to-end custom functions with the fetch layer mocked         */
/* ------------------------------------------------------------------ */

console.log('custom functions over mocked fetch');

// Fictional game totals use the Over/Under + point shape returned by /odds.
function totalsGame(home, away, offers) {
  return {
    home_team: home, away_team: away, commence_time: '2027-01-02T23:00:00Z',
    bookmakers: offers.map(([key, ...prices]) => ({
      key, title: key, markets: prices.map(([point, over, under]) => ({
        key: 'totals', outcomes: [{ name: 'Over', point, price: over },
                                  { name: 'Under', point, price: under }]
      }))
    }))
  };
}

const night = [
  totalsGame('Lake Owls', 'Comets', [
    ['North', [221.5, -120, 100], [222.5, 110, -130]],
    ['South', ['221.50', -105, -115]]
  ]),
  totalsGame('Other', 'Another', [['West', [221.5, 210, -260]]])
];

// Side-by-side quotes from the fictional spreadsheet walkthrough.
function spreadGame(...books) {
  return {home_team: 'Owls', away_team: 'Stars', commence_time: '2027-01-02T23:00:00Z',
    bookmakers: books.map(([key, ...rows]) => ({
      key, title: key, markets: rows.map(([point, price, name = 'Owls']) => ({
        key: 'spreads', outcomes: [{name, point, price}]
      }))
    }))};
}

test('one keyed spread request reproduces both rows of the published walkthrough', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const game = spreadGame(['North', [-4.5, -110], [-5.5, 115]], ['South', ['-4.50', -105], [-5.5, 110]]);
  const endpoint = '/v1/sports/basketball_nba/odds?regions=us&markets=spreads&oddsFormat=american';
  route(endpoint, 200, JSON.stringify([game]));
  const guide = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8')
    .split('## Compare point spreads in Google Sheets')[1].split('## Function reference')[0];
  const args = guide.match(/^=PARLAY_ODDS\("([^"]+)", "([^"]+)"\)$/m);
  const table = guide.split('```text\n')[1].split('\n```')[0].split('\n').slice(1);
  const grid = context.PARLAY_ODDS(args[1], args[2]);
  assertSameJson(grid.slice(1).map(row => row.join('\t')), table);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com' + endpoint);
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], 'fixture-only');
});

test('duplicate book blocks cannot turn an ambiguous spread into the best price', () => {
  const game = spreadGame(['North', [-4.5, -120]], ['South', [-4.5, -110]],
                           ['North', [-4.5, 130]], ['North', [-4.5, -120]]);
  const grid = context.parlayOddsGrid_([game], 'spreads', false);
  assertSameJson(grid[1].slice(2), ['Owls -4.5', -110, 'South', '', -110]);
  assertSameJson(context.parlayBestRows_([game], 'owl', 'spreads')[0].slice(0, 3), grid[1].slice(2, 5));
});

test('missing spread points, invalid labels and prices cannot create a selection', () => {
  const game = spreadGame(['North', ['', -110], [null, 145], [undefined, -110], [true, -105],
    [' - ', 130], ['0x04', 110], [0, null], [0, 99], [NaN, 135], [Infinity, 140],
    [2, -105, null], [2, -105, ' '], [2, -105, 42]]);
  assertSameJson(context.parlayBestRows_([game], 'owl', 'spreads'), []);
  assertThrowsMessage(() => context.parlayOddsGrid_([game], 'spreads', false), 'no spreads odds');
});

test('signed points, pick’em, opposite teams and payout ties stay distinct', () => {
  const game = spreadGame(['North', ['+4.50', -100], [0, -115], [-4.5, -105, 'Stars']],
                           ['South', [4.5, 100], ['-0', -110]]);
  const grid = context.parlayOddsGrid_([game], 'spreads', true);
  assertSameJson(grid.slice(1).map(row => row.slice(2, 5)), [
    ['Owls +4.5', -100, 'North'], ['Owls 0', -110, 'South'], ['Stars -4.5', -105, 'North']
  ]);
  assert.ok(grid[0][0].includes('DEMO DATA'));
  assertSameJson(context.parlayBestRows_([game], 'stars', 'spreads')[0].slice(0, 3), grid[3].slice(2, 5));
});

test('an ambiguous selection does not erase the same spread in another game', () => {
  const first = spreadGame(['North', [1, 110], [1, 115]]);
  const second = spreadGame(['North', [1, -110]]);
  second.away_team = 'Comets';
  const result = context.parlayBestRows_([first, second], 'Owls', 'spreads');
  assertSameJson(result.map(row => row.slice(0, 4)), [['Owls +1', -110, 'North', 'Comets @ Owls']]);
});

test('a keyed team totals lookup compares each side at its own line in one US request', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/sports/basketball_nba/odds', 200, JSON.stringify(night));
  const rows = context.PARLAY_BEST_LINE(' owLs ', 'nba', 'totals');
  assertSameJson(rows.slice(1).map(r => r.slice(0, 4)), [
    ['Over 221.5', -105, 'South', 'Comets @ Lake Owls'],
    ['Under 221.5', 100, 'North', 'Comets @ Lake Owls'],
    ['Over 222.5', 110, 'North', 'Comets @ Lake Owls'],
    ['Under 222.5', -130, 'North', 'Comets @ Lake Owls']
  ]);
  assert.strictEqual(fetchLog.length, 1);
  assert.ok(fetchLog[0].url.endsWith('/odds?regions=us&markets=totals&oddsFormat=american'));
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], 'fixture-only');
});

test('the full grid retains the same totals as the team lookup, including alternate lines', () => {
  const grid = context.parlayOddsGrid_(night, 'totals', false);
  assertSameJson(grid[1].slice(2), ['Over 221.5', -105, 'South', -120, -105, '']);
  const away = context.parlayBestRows_(night, 'COMETS', 'totals');
  assertSameJson(grid.slice(1, 5).map(r => r.slice(2, 5)), away.map(r => r.slice(0, 3)));
  assert.strictEqual(away.length, 4);
});

test('totals support explicit side filters and keep different games separate', () => {
  const over = context.parlayBestRows_(night, 'over', 'totals');
  assertSameJson(over.map(r => r[1]), [-105, 110, 210]);
  assertSameJson(context.parlayBestRows_(night, 'Nobody', 'totals'), []);
  assertSameJson(context.parlayBestRows_(night, 'owls', 'h2h'), []);
  assertSameJson(context.parlayBestRows_(night, 'owls', 'spreads'), []);
});

test('a missing line, missing book, malformed side or unpriced outcome cannot win', () => {
  const game = totalsGame('Owls', 'Comets', [
    ['A', ...[null, '', ' ', true, [], '0x12', '221.5x', -1].map(p => [p, 305, 306])],
    ['', [221.5, 301, 302]], ['B', [221.5, null, -111]]
  ]);
  game.bookmakers[0].markets.push({key:'totals', outcomes:[{name:'Owls', price:310, point:221.5}]});
  const grid = context.parlayOddsGrid_([game], 'totals', false);
  assertSameJson(grid.slice(1).map(r => r.slice(2, 5)), [['Under 221.5', -111, 'B']]);
  assertSameJson(context.parlayBestRows_([game], 'Owls', 'totals').map(r=>r.slice(0,3)),
    [['Under 221.5', -111, 'B']]);
});

test('conflicting prices from one book do not decide a winner, identical repeats are fine', () => {
  const game = totalsGame('Owls', 'Comets', [
    ['A', [221.5, 150, -108]], ['B', [221.5, -104, -110]], ['A', [221.5, 145, -108]]
  ]);
  const grid = context.parlayOddsGrid_([game], 'totals', false);
  assertSameJson(grid[1].slice(2), ['Under 221.5', -108, 'A', -108, -110]);
  assertSameJson(grid[2].slice(2), ['Over 221.5', -104, 'B', '', -104]);
  assertSameJson(context.parlayBestRows_([game], 'Owls', 'totals').map(r=>r.slice(0,3)),
    grid.slice(1).map(r=>r.slice(2,5)));
});

test('a demo miss explains the account requirement for real game totals', () => {
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
  assertThrowsMessage(() => context.PARLAY_BEST_LINE('Lakers', 'nba', 'ou'), 'demo');
  assert.ok(fetchLog.length <= 1);
});

test('a keyed error stops totals and cannot masquerade as a team miss', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/sports/basketball_nba/odds', 429, '{}');
  assertThrowsMessage(() => context.PARLAY_BEST_LINE('Owls', 'nba', 'totals'), '429');
  assert.strictEqual(fetchLog.length, 1);
});

test('an unspecified sport still reaches a later matching demo game without credentials', () => {
  route('/v1/sandbox/sports/americanfootball_nfl/odds', 200, '[]');
  route('/v1/sandbox/sports/basketball_nba/odds', 200, JSON.stringify(night));
  const rows = context.PARLAY_BEST_LINE('Owls', '', 'ou');
  assertSameJson(rows[1].slice(0, 3), ['Over 221.5', -105, 'South']);
  assert.ok(rows[0][0].includes('[DEMO DATA]'));
  assert.strictEqual(fetchLog.length, 2);
  assert.ok(fetchLog.every(r => !r.headers['X-API-Key']));
});

test('the exact README exercise and changed price work offline with a key stored', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const md = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const snippet = md.match(/\x60{3}js\n(function SAMPLE_GAME_TOTALS\(\)[\s\S]*?)\n\x60{3}/)[1];
  for (const [price, best, book] of [[-105, -105, 'South'], [-125, -120, 'North']]) {
    const rows = vm.runInContext(snippet.replace('-105', String(price)) + '\nSAMPLE_GAME_TOTALS()', context);
    assertSameJson(rows.slice(1).map(r => r.slice(0, 3)), [
      ['Over 221.5', best, book], ['Under 221.5', 100, 'North'],
      ['Over 222.5', 110, 'North'], ['Under 222.5', -130, 'North']
    ]);
  }
  assert.strictEqual(fetchLog.length, 0);
});

test('PARLAY_KELLY returns the API stake as a plain number', () => {
  route('/v1/calc/kelly', 200, fixture('calc_kelly.json'));
  const stake = context.PARLAY_KELLY(1000, -110, 0.55);
  assert.strictEqual(stake, 13.75);
  const call = fetchLog[0];
  assert.ok(call.url.includes('bankroll=1000'));
  assert.ok(call.url.includes('win_prob=0.55'));
  assert.ok(call.url.includes('fraction=0.25'), 'quarter Kelly default');
  assert.strictEqual(call.headers['X-API-Key'], undefined, 'calc endpoints never send a key');
});

test('PARLAY_KELLY details=TRUE returns a breakdown grid', () => {
  route('/v1/calc/kelly', 200, fixture('calc_kelly.json'));
  const grid = context.PARLAY_KELLY(1000, -110, 0.55, 0.25, true);
  assertSameJson(grid[0], ['Metric', 'Value']);
  assertSameJson(grid[1], ['Recommended stake (USD)', 13.75]);
  const flat = grid.map((r) => r.join('=')).join('|');
  assert.ok(flat.includes('Positive EV?=Yes'));
});

test('PARLAY_KELLY validates probability and bankroll before any fetch', () => {
  assertThrowsMessage(() => context.PARLAY_KELLY(1000, -110, 55), 'between 0 and 1');
  assertThrowsMessage(() => context.PARLAY_KELLY(-5, -110, 0.55), 'bankroll');
  assert.strictEqual(fetchLog.length, 0, 'no HTTP call should have happened');
});

test('1X2 keeps the draw with no network call, including decimal inputs', () => {
  const g = context.PARLAY_DEVIG('+410', 330, -165);
  assert.strictEqual(g.length, 5);
  assert.ok(g.every(row => row.length === 5));
  assert.strictEqual(g[1][3], 0.1865);
  assert.strictEqual(g[2][3], 0.2212);
  assert.strictEqual(g[3][3], 0.5923);
  assert.strictEqual(g[4][2], 0.0513);
  assert.strictEqual(g[1][4], 436);
  const d = context.PARLAY_DEVIG(5.10, 4.30, 1 + 100/165);
  for (let j = 1; j <= 3; j++) assert.deepStrictEqual(d[j].slice(2), g[j].slice(2));
  assert.strictEqual(fetchLog.length, 0);
});

test('one EPL board feeds all three prices to the guide without a second request', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const path = '/v1/sports/soccer_epl/odds?regions=us&markets=h2h&oddsFormat=american';
  const fixture = [{home_team:'Everton', away_team:'Manchester City', commence_time:'2026-12-30T20:00:00Z',
    bookmakers:[{key:'fanduel',title:'FanDuel',markets:[{key:'h2h',outcomes:[
      {name:'Manchester City',price:-165},{name:'Everton',price:410},{name:'Draw',price:330}
    ]}]}]}];
  route(path, 200, JSON.stringify(fixture));
  const grid = context.PARLAY_ODDS('epl', 'moneyline');
  const price = name => grid.slice(1).find(row => row[2] === name)[3];
  const result = context.PARLAY_DEVIG(price('Everton'), price('Draw'), price('Manchester City'));
  assert.strictEqual(result[1][3], 0.1865);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com' + path);
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], 'fixture-only');
});

test('a third price changes the result and the output keeps the input order', () => {
  const g = context.PARLAY_DEVIG(410, -165, 330);
  assert.strictEqual(g[1][3], 0.1865);
  assert.strictEqual(g[3][3], 0.2212);
  assert.ok(context.PARLAY_DEVIG(410, -165, 200)[1][3] < g[1][3]);
  assert.strictEqual(fetchLog.length, 0);
});

test('incomplete or ambiguous three-outcome input never falls back to a pair', () => {
  for (const value of ['', null, undefined, 0, 1, -5, 'N/A', '+5', '2+0', [[330]], true, Infinity]) {
    for (let i = 0; i < 3; i++) {
      const args = [410, 330, -165];
      args[i] = value;
      assert.throws(() => context.PARLAY_DEVIG(...args), /price/);
    }
  }
  assert.throws(() => context.PARLAY_DEVIG(410, 330, -165, 200), /two or three/);
  assert.throws(() => context.PARLAY_DEVIG([[410, 330, -165]]), /two or three/);
  assert.strictEqual(fetchLog.length, 0);
});

test('PARLAY_DEVIG builds a consistent no-vig table from the recorded response', () => {
  route('/v1/calc/edge', 200, fixture('calc_edge_devig.json'));
  const grid = context.PARLAY_DEVIG(-108, -112);
  assertSameJson(grid[0], ['Side', 'Odds', 'Implied Prob', 'Fair Prob', 'Fair Odds (American)']);
  const [, , impliedA, fairA, fairAmerA] = grid[1];
  const [, , impliedB, fairB, fairAmerB] = grid[2];
  assert.strictEqual(fairA, 0.4957);       // from the recorded API response
  assert.strictEqual(fairAmerA, 102);      // from the recorded API response
  assert.strictEqual(fairB, 0.5043);       // 1 - fairA, proportional devig
  assert.ok(Math.abs(fairA + fairB - 1) < 1e-9, 'fair probs sum to 1');
  assert.ok(impliedA + impliedB > 1, 'implied probs overround (that is the vig)');
  assert.ok(fairAmerB < 0 && fairAmerB > -120, 'side B fair odds plausible: ' + fairAmerB);
  const hold = grid[3][2];
  assert.ok(Math.abs(hold - (impliedA + impliedB - 1)) < 1e-9, 'hold = overround - 1');
});

test('PARLAY_HEDGE returns the recorded breakdown', () => {
  route('/v1/calc/hedge', 200, fixture('calc_hedge.json'));
  const grid = context.PARLAY_HEDGE(100, '+250', -140);
  const flat = Object.fromEntries(grid.slice(1));
  assert.strictEqual(flat['Hedge stake (USD)'], 204.17);
  assert.strictEqual(flat['Guaranteed profit (USD)'], 45.83);
  assert.strictEqual(flat['True arbitrage?'], 'Yes');
});

test('PARLAY_FREEBET returns the recorded breakdown with conversion as a fraction', () => {
  route('/v1/calc/free-bet', 200, fixture('calc_free_bet.json'));
  const grid = context.PARLAY_FREEBET(50, '+300', -360);
  const flat = Object.fromEntries(grid.slice(1));
  assert.strictEqual(flat['Hedge stake (USD)'], 117.39);
  assert.strictEqual(flat['Guaranteed cash (USD)'], 32.61);
  assert.ok(Math.abs(flat['Conversion of face value'] - 0.6522) < 1e-9);
});

test('PARLAY_ODDS keyless goes to the sandbox and tags the header', () => {
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
  const grid = context.PARLAY_ODDS('nba', 'moneyline');
  assert.strictEqual(grid[0][0], 'Matchup [DEMO DATA]');
  assert.ok(fetchLog[0].url.includes('/v1/sandbox/sports/basketball_nba/odds'));
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], undefined);
});

test('PARLAY_ODDS with a stored key hits the live endpoint with the key header', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'test-key-123');
  route('/v1/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
  const grid = context.PARLAY_ODDS('nba', 'moneyline');
  assert.strictEqual(grid[0][0], 'Matchup', 'no DEMO tag in live mode');
  assert.ok(fetchLog[0].url.includes('/v1/sports/basketball_nba/odds'));
  assert.ok(fetchLog[0].url.includes('regions=us'));
  assert.ok(fetchLog[0].url.includes('oddsFormat=american'));
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], 'test-key-123');
});

function teamMarket(...quotes) {
  return {key: 'h2h', outcomes: quotes.map(([name,price]) => ({name,price}))};
}

function nightBoard(...markets) {
  return [{home_team: 'Owls', away_team: 'Comets', commence_time: '2027-01-08T23:00:00Z',
    bookmakers: [{key: 'north', title: 'North', markets},
      {key: 'south', title: 'South', markets: [teamMarket(['Owls',125], ['Comets',-145])]}]}];
}

test('one US moneyline board leaves the conflicting team blank and retains the other team', () => {
  const games = nightBoard(teamMarket(['Owls',150],['Comets',-140]), teamMarket(['Owls',110]));
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture');
  route('/v1/sports/basketball_nba/odds', 200, JSON.stringify(games));
  const grid = context.PARLAY_ODDS('nba');
  assert.strictEqual(fetchLog.length,1);
  assertSameJson(grid.slice(1).map(row=>row.slice(2)), [
    ['Comets',-140,'North',-140,-145],['Owls',125,'South','',125]
  ]);
  assertSameJson(context.PARLAY_BEST_LINE('Owls','nba')[1].slice(1,3), [125,'South']);
});

test('team search cannot take the biggest of two conflicting prices at one book', () => {
  const games = nightBoard(teamMarket(['Owls',150],['Owls',110]));
  assertSameJson(context.parlayBestRows_(games,'owls','h2h')[0].slice(1,3), [125,'South']);
});

test('a repeat of a conflicting moneyline cannot restore it across book blocks', () => {
  const games = nightBoard(teamMarket(['Owls',150]));
  const north = games[0].bookmakers[0];
  games[0].bookmakers.push({...north,markets:[teamMarket(['Owls',110])]},north);
  assertSameJson(context.parlayOddsGrid_(games,'h2h',false)[1].slice(3), [125,'South','',125]);
  assertSameJson(context.parlayBestRows_(games,'owls','h2h')[0].slice(1,3), [125,'South']);
});

test('split three-way moneylines keep the draw and both teams, including even-money ties', () => {
  const games = nightBoard(teamMarket(['Comets',-100],['Draw',250]), teamMarket(['Comets',100],['Owls',155]));
  const rows = context.parlayOddsGrid_(games,'h2h',false);
  assertSameJson(rows.slice(1).map(row=>row.slice(2,5)), [
    ['Comets',-100,'North'],['Draw',250,'North'],['Owls',155,'North']
  ]);
  assertSameJson(context.parlayBestRows_(games,'draw','h2h')[0].slice(0,3), ['Draw',250,'North']);
});

test('moneyline conflicts stay local to one event and ignore outcomes carrying points', () => {
  const a = nightBoard(teamMarket(['Owls',160],['Owls',140]));
  const b = nightBoard(teamMarket(['Owls',130]));
  b[0].bookmakers[0].markets[0].outcomes.push({name:'Owls',point:1.5,price:220});
  b[0].commence_time='2027-01-10T23:00:00Z';
  const games = a.concat(b);
  assertSameJson(context.parlayBestRows_(games,'owls','h2h').map(row=>row.slice(0,3)),
    [['Owls',125,'South'],['Owls',130,'North']]);
});

function fictionalBoard(prices) {
  return JSON.stringify([{
    home_team: 'Owls', away_team: 'Comets',
    bookmakers: prices.map((price, index) => ({
      key: 'book' + index, title: 'Book ' + index,
      markets: [{key: 'h2h', outcomes: [{name: 'Owls', price}]}]
    }))
  }]);
}

test('empty and malformed quotes cannot displace a valid favorite in either formula', () => {
  const invalid = ['', '  ', 'oops', 0, 99, -99, true, [], '1+20', '0x100'];
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fictionalBoard([...invalid, '−110']));
  const grid = context.PARLAY_ODDS('nba', 'moneyline');
  assertSameJson(grid[1].slice(3, 5), [-110, 'Book ' + invalid.length]);
  assertSameJson(grid[1].slice(5), [...invalid.map(() => ''), -110]);
  assertSameJson(context.PARLAY_BEST_LINE('Owls', 'nba')[1].slice(1, 3),
    [-110, 'Book ' + invalid.length]);
});

test('both even-money spellings tie and a strictly better price wins', () => {
  for (const [prices, best, book] of [
    [[-100, '+100'], -100, 'Book 0'], [['+100', -100], 100, 'Book 0'],
    [[-100, 100, '+105'], 105, 'Book 2'], [[-115, -110.5, -112], -110.5, 'Book 1']
  ]) {
    resetWorld();
    route('/v1/sandbox/sports/basketball_nba/odds', 200, fictionalBoard(prices));
    assertSameJson(context.PARLAY_ODDS('nba', 'moneyline')[1].slice(3, 5), [best, book]);
    assertSameJson(context.PARLAY_BEST_LINE('Owls', 'nba')[1].slice(1, 3), [best, book]);
  }
});

test('boards with only unusable prices return the existing empty-result errors', () => {
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fictionalBoard(['', 'absent', 0, null]));
  assertThrowsMessage(() => context.PARLAY_ODDS('nba', 'moneyline'), 'no moneyline odds returned for that sport right now. It may be out of season');
  assertThrowsMessage(() => context.PARLAY_BEST_LINE('Owls', 'nba'), 'no upcoming moneyline line');
});

test('PARLAY_BEST_LINE with explicit sport returns header plus match row', () => {
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
  const grid = context.PARLAY_BEST_LINE('Lakers', 'nba');
  assertSameJson(grid[0],
    ['Side [DEMO DATA]', 'Best Price', 'Book', 'Matchup', 'Start (UTC)']);
  const expected = fixtureBest(nbaEvents, 'lakers');
  assert.strictEqual(grid[1][0], expected.name);
  assert.strictEqual(grid[1][1], expected.price);
  assert.strictEqual(grid[1][2], expected.book);
});

test('key prompt explains scope before activation and Cancel preserves configuration', () => {
  let message;
  const ui = {
    ButtonSet: { OK_CANCEL: 1 }, Button: { OK: 1 },
    prompt: (title, copy) => {
      message = copy;
      return {getSelectedButton: () => 0};
    }
  };
  context.SpreadsheetApp = {getUi: () => ui};
  try {
    context.parlayMenuSetKey();
    assert.match(message, /NFL, NBA, MLB and NHL/);
    assert.ok(message.includes('=PARLAY_BEST_LINE("Arsenal","epl")'));
    assert.strictEqual(context.parlayGetKey_(), null);
    assert.strictEqual(fetchLog.length, 0);
  } finally {
    context.SpreadsheetApp = null;
  }
});

test('unscoped demo can find Arsenal but keyed scans need the explicit EPL alias', () => {
  const board = JSON.stringify([{home_team:'Arsenal', away_team:'Everton',
    commence_time:'2027-02-10T16:00:00Z', bookmakers:[{key:'fixture', title:'Fixture',
    markets:[{key:'h2h', outcomes:[{name:'Arsenal',price:-110},{name:'Draw',price:220},
      {name:'Everton',price:300}]}]}]}]);
  route('/v1/sandbox/sports/soccer_england_premier_league/', 200, board);
  route('/v1/sandbox/sports/', 200, '[]');
  assert.strictEqual(context.PARLAY_BEST_LINE('Arsenal')[1][0], 'Arsenal');
  resetWorld();
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/sports/soccer_epl/', 200, board);
  route('/v1/sports/', 200, '[]');
  for (const market of ['moneyline','spreads','totals']) {
    const before = fetchLog.length;
    assertThrowsMessage(() => context.PARLAY_BEST_LINE('Arsenal','',market), 'NFL, NBA, MLB and NHL');
    assert.strictEqual(fetchLog.length - before, 4);
  }
  const before = fetchLog.length;
  assert.strictEqual(context.PARLAY_BEST_LINE('Arsenal','epl')[1][0], 'Arsenal');
  assert.strictEqual(fetchLog.length - before, 1);
  assert.match(fetchLog[before].url, /soccer_epl\/odds\?regions=us&markets=h2h/);
});

test('PARLAY_BEST_LINE without sport scans until it finds the team', () => {
  route('/v1/sandbox/sports/americanfootball_nfl/odds', 200, fixture('sandbox_odds_nfl_spreads.json'));
  route('/v1/sandbox/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
  route('/v1/sandbox/sports/', 200, '[]'); // any other scanned sport: no events
  const grid = context.PARLAY_BEST_LINE('Warriors');
  assert.strictEqual(grid[1][0], 'Golden State Warriors');
});

test('PARLAY_BEST_LINE unknown team suggests passing the sport', () => {
  route('/v1/sandbox/sports/', 200, '[]');
  assertThrowsMessage(() => context.PARLAY_BEST_LINE('Springfield Isotopes', 'nba'),
    'out of season');
  assertThrowsMessage(() => context.PARLAY_BEST_LINE('Springfield Isotopes'),
    'Try passing the sport');
});

test('the boxing alias uses the sport key the API accepts', () => {
  assert.strictEqual(context.parlayResolveSport_('boxing', false), 'boxing_boxing');
});

/* Run the actual menu handler with a fake Sheets dialog. */
function connectionDialog() {
  let message;
  const ui = {
    ButtonSet: {OK: 'OK'},
    alert: (_, text) => { message = text; },
  };
  context.SpreadsheetApp = {getUi: () => ui};
  try { context.parlayMenuTestConnection(); }
  finally { context.SpreadsheetApp = null; }
  return message;
}

test('a second connection test detects rejection even inside the cache window', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/sports', 200, '[{"key":"basketball_nba"}]');
  route('/v1/usage', 200, '{"credits_remaining":27}');
  connectionDialog();
  routes = [];
  route('/v1/', 401, '{"detail":{"message":"fixture-only"}}');
  const result = connectionDialog();
  assert.strictEqual(fetchLog.length, 2);
  assert.match(result, /401.*Set API key/);
  assert.doesNotMatch(result, /fixture-only|Key works|accepted/);
});

test('the dialog budgets full checks without saving or echoing account details', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/usage', 200, JSON.stringify({
    credits_remaining: 29, period_end:'2027-01-01T00:00:00+00:00',
    api_key_fingerprint:'hidden', email:'private@example.invalid', plan:{name:'private-plan'}
  }));
  const result = connectionDialog();
  assert.match(result, /29 credits remaining/);
  assert.match(result, /9 complete/);
  assert.match(result, /2027-01-01/);
  assert.doesNotMatch(result, /fixture-only|hidden|private/);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com/v1/usage');
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], 'fixture-only');
  assert.strictEqual(scriptCache._store.size, 0);
});

test('zero balance offers reset and account billing, without suggesting a new signup', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/usage', 200, '{"credits_remaining":0,"period_end":"2027-01-01T00:00:00Z"}');
  const result = connectionDialog();
  assert.match(result, /0 credits remaining/);
  assert.match(result, /2027-01-01/);
  assert.match(result, /dashboard\/billing/);
  assert.doesNotMatch(result, /signup|sports available/);
});

test('unknown balance and malformed response never look like zero or a successful check', () => {
  for (const payload of ['null','[]','{}','bad','{"credits_remaining":"0"}',
                         '{"credits_remaining":-1}','{"credits_remaining":true}']) {
    resetWorld();
    scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
    route('/v1/usage', 200, payload);
    const msg = connectionDialog();
    assert.match(msg, /could not verify/i);
    assert.doesNotMatch(msg, /credits remaining|billing|accepted/i);
    assert.strictEqual(fetchLog.length, 1);
  }
});

test('refusals and network failures expose no private body, with no automatic retry', () => {
  for (const status of [403, 429, 500, null]) {
    resetWorld();
    scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
    if (status) route('/v1/usage', status, '{"message":"hidden email fixture-only"}');
    const msg = connectionDialog();
    assert.match(msg, status ? new RegExp('HTTP ' + status) : /could not verify/i);
    assert.doesNotMatch(msg, /billing|credits remaining|hidden|fixture-only|accepted/i);
    assert.strictEqual(fetchLog.length, 1);
  }
});

test('a demo connection stays keyless and requests no usage', () => {
  route('/v1/sandbox/sports', 200, '[]');
  assert.match(connectionDialog(), /demo mode/);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com/v1/sandbox/sports');
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], undefined);
});

test('an invalid clock cannot turn a valid low balance into a reset date', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/usage', 200, '{"credits_remaining":1,"period_end":"2027-13-41T00:00:00Z"}');
  const result = connectionDialog();
  assert.match(result, /1 credit remaining/);
  assert.match(result, /0 complete/);
  assert.doesNotMatch(result, /period ends|2027/);
});

test('the documented three boards each fetch one distinct US market', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const guide = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const budget = guide.split('## How many refreshes are left?')[1].split('## Compare game totals')[0];
  const formulas = [...budget.matchAll(/^=PARLAY_ODDS\("nba", "([a-z]+)"\)$/gm)];
  assert.strictEqual(formulas.length, 3);
  ['h2h', 'spreads', 'totals'].forEach((market, i) => {
    const endpoint = '/v1/sports/basketball_nba/odds?regions=us&markets=' + market + '&oddsFormat=american';
    const side = market === 'totals' ? 'Over' : 'Owls';
    const result = [{home_team:'Owls', away_team:'Stars', bookmakers:[{key:'a', title:'A',
      markets:[{key:market, outcomes:[{name:side, point:market === 'totals' ? 219.5 : market === 'spreads' ? -4 : null, price:-110}]}]}]}];
    route(endpoint, 200, JSON.stringify(result));
    assert.ok(context.PARLAY_ODDS('nba', formulas[i][1]).length > 1);
    assert.strictEqual(fetchLog[i].url, 'https://parlay-api.com' + endpoint);
  });
  assert.strictEqual(fetchLog.length, 3);
});

test('the status cell distinguishes storing a key from checking it', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  assert.match(context.PARLAY_STATUS(), /unchecked/i);
  assert.strictEqual(fetchLog.length, 0);
});

test('PARLAY_STATUS reports demo vs live', () => {
  assert.ok(context.PARLAY_STATUS().includes('DEMO mode'));
  scriptProps.setProperty('PARLAY_API_KEY', 'k');
  assert.ok(context.PARLAY_STATUS().includes('LIVE mode'));
});

/* ------------------------------------------------------------------ */
/* 6. Caching and error mapping                                       */
/* ------------------------------------------------------------------ */

console.log('first real NBA preview and multi-sport stop conditions');

const previewPath = '/v1/try/basketball_nba/odds';
function previewEnvelope(events) {
  return JSON.stringify({ sport_key: 'basketball_nba', events_returned: events.length, events });
}
function previewEvent(outcomes, marketExtras = {}) {
  return { id: 'fictional-9', sport_key: 'basketball_nba', home_team: 'Owls', away_team: 'Comets',
    bookmakers: [{ key: 'north', markets: [{ key: 'h2h', outcomes, ...marketExtras }] }] };
}

test('NBA preview requests one public board even with a stored key and reuses its cache', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const e = previewEvent([{ name: 'Owls', price: 105 }, { name: 'Comets', price: -118 }],
    { last_update: '2026-10-01T14:00:01Z' });
  route(previewPath, 200, previewEnvelope([e]));
  const table = context.PARLAY_NBA_PREVIEW();
  assertSameJson(table.slice(1), [
    ['fictional-9', 'Comets', 'Owls', 'north', 'Owls', 105, '2026-10-01T14:00:01Z'],
    ['fictional-9', 'Comets', 'Owls', 'north', 'Comets', -118, '2026-10-01T14:00:01Z'],
  ]);
  assertSameJson(context.PARLAY_NBA_PREVIEW(), table);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com'+previewPath);
  assert.strictEqual(fetchLog[0].headers['X-API-Key'], undefined);
});

test('NBA preview emits only identified, numeric team quotes and keeps missing market time blank', () => {
  const e = previewEvent([{ name: 'Owls', price: -120 }, { name: 'Comets', price: null },
    { name: 'Comets', price: 0 }, { name: '', price: 100 }, { name: 'Tigers', price: 100 },
    { name: 'Comets', price: '+110' }, null]);
  e.bookmakers[0].last_update = '2026-10-01T14:00:00Z';
  e.bookmakers[0].markets.push({ key: 'spreads', outcomes: [{ name: 'Owls', price: 190 }] });
  e.bookmakers.push({ title: 'Unknown', markets: [e.bookmakers[0].markets[0]] });
  const unbound = { ...e, id: '' };
  route(previewPath, 200, previewEnvelope([e, unbound]));
  assertSameJson(context.PARLAY_NBA_PREVIEW().slice(1), [
    ['fictional-9', 'Comets', 'Owls', 'north', 'Owls', -120, ''],
  ]);
});

test('a successful empty preview is distinct from events with no identified prices', () => {
  route(previewPath, 200, previewEnvelope([]));
  assert.match(context.PARLAY_NBA_PREVIEW()[0][0], /0 events returned/);
  resetWorld();
  route(previewPath, 200, previewEnvelope([previewEvent([])]));
  assert.match(context.PARLAY_NBA_PREVIEW()[0][0], /1 event returned.*no identified/i);
});

test('wrong sport, inconsistent count and missing preview envelope do not produce results', () => {
  const wrongEvent = { ...previewEvent([]), sport_key: 'icehockey_nhl' };
  for (const payload of [[], {sport_key:'soccer_epl', events:[], events_returned:0},
       {sport_key:'basketball_nba',events_returned:1,events:[]},
       JSON.parse(previewEnvelope([wrongEvent]))]) {
    resetWorld();
    route(previewPath, 200, JSON.stringify(payload));
    assertThrowsMessage(() => context.PARLAY_NBA_PREVIEW(), 'unexpected NBA preview');
    assert.strictEqual(fetchLog.length, 1);
  }
});

test('a public preview rate limit stops after one request', () => {
  route(previewPath, 429, JSON.stringify({detail:{message:'Too many requests'}}));
  assertThrowsMessage(() => context.PARLAY_NBA_PREVIEW(), 'Too many requests');
  assert.strictEqual(fetchLog.length, 1);
});

test('multi-sport search preserves a refusal or network error and does not scan another sport', () => {
  for (const status of [401, 403, 429, 503, null]) {
    resetWorld();
    scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
    if (status !== null) route('/v1/sports/americanfootball_nfl/odds', status, '{}');
    route('/v1/sports/basketball_nba/odds', 200, fixture('sandbox_odds_nba.json'));
    assertThrowsMessage(() => context.PARLAY_BEST_LINE('Lakers'), status ? 'HTTP '+status : 'network error');
    assert.strictEqual(fetchLog.length, 1);
  }
});

console.log('caching and errors');

test('second identical call is served from cache: exactly one HTTP fetch', () => {
  route('/v1/calc/kelly', 200, fixture('calc_kelly.json'));
  context.PARLAY_KELLY(1000, -110, 0.55);
  context.PARLAY_KELLY(1000, -110, 0.55);
  context.PARLAY_KELLY(1000, -110, 0.55);
  assert.strictEqual(fetchLog.length, 1, 'expected 1 fetch, saw ' + fetchLog.length);
});

test('different arguments produce different cache entries', () => {
  route('/v1/calc/kelly', 200, fixture('calc_kelly.json'));
  context.PARLAY_KELLY(1000, -110, 0.55);
  context.PARLAY_KELLY(2000, -110, 0.55);
  assert.strictEqual(fetchLog.length, 2);
});

for (const action of ['remove', 'add', 'replace']) {
  test('one odds lookup keeps its original mode and credential on ' + action, () => {
    const initial = action === 'add' ? null : 'dummy-initial';
    let reads = 0;
    scriptProps.getProperty = k => k !== 'PARLAY_API_KEY' ? null :
      (++reads === 1 ? initial : action === 'remove' ? null : 'dummy-later');
    route('/odds?', 200, fixture('sandbox_odds_nba.json'));
    const team = JSON.parse(fixture('sandbox_odds_nba.json'))[0].home_team;
    const rows = context.PARLAY_BEST_LINE(team, 'nba');
    assert.strictEqual(reads, 1);
    assert.strictEqual(fetchLog.length, 1);
    assert.strictEqual(fetchLog[0].url.includes('/sandbox/'), !initial);
    assert.strictEqual(fetchLog[0].headers['X-API-Key'], initial || undefined);
    assert.strictEqual(rows[0][0].includes('[DEMO DATA]'), !initial);
    assert.ok(!JSON.stringify(rows).includes('dummy-'));
  });
}

test('a menu change during a scan cannot populate the next account cache generation', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'dummy-first');
  const original = mockUrlFetchApp.fetch;
  const events = fixture('sandbox_odds_nba.json');
  const team = JSON.parse(events)[0].home_team;
  route('americanfootball_nfl/', 200, '[]');
  route('basketball_nba/', 200, events);
  mockUrlFetchApp.fetch = (url, opts) => {
    if (!fetchLog.length) {
      scriptProps.setProperty('PARLAY_API_KEY', 'dummy-second');
      context.parlayBumpCacheGen_();
    }
    return original(url, opts);
  };
  try {
    context.PARLAY_BEST_LINE(team);
    context.PARLAY_ODDS('nba');
    assert.deepStrictEqual(fetchLog.map(c => c.headers['X-API-Key']),
      ['dummy-first', 'dummy-first', 'dummy-second']);
    assert.ok([...scriptCache._store.keys()].every(k => !k.includes('dummy-')));
  } finally {
    mockUrlFetchApp.fetch = original;
  }
});

test('bumping the cache generation invalidates cached responses', () => {
  route('/v1/calc/kelly', 200, fixture('calc_kelly.json'));
  context.PARLAY_KELLY(1000, -110, 0.55);
  context.parlayBumpCacheGen_();
  context.PARLAY_KELLY(1000, -110, 0.55);
  assert.strictEqual(fetchLog.length, 2, 'generation bump should force a refetch');
});

test('oversized responses are not cached (100 KB CacheService limit)', () => {
  const bigEvents = JSON.stringify([{
    home_team: 'A', away_team: 'B', commence_time: 't',
    bookmakers: [{
      key: 'dk', title: 'x'.repeat(95000),
      markets: [{ key: 'h2h', outcomes: [{ name: 'A', price: -110 }, { name: 'B', price: 100 }] }],
    }],
  }]);
  route('/v1/sandbox/sports/basketball_nba/odds', 200, bigEvents);
  context.PARLAY_ODDS('nba');
  context.PARLAY_ODDS('nba');
  assert.strictEqual(fetchLog.length, 2, 'oversized body must bypass the cache');
  assert.strictEqual(scriptCache._store.size, 0);
});

test('billing notices direct the account owner to a private sign-in, even with a secondary credit code', () => {
  const secret = 'https://invoice.invalid/private-link';
  for (const [status, data] of [
    [402, {message: secret}],
    [403, {detail: {error: 'BILLING_PAST_DUE_SUSPENDED', message: secret}}],
    [403, {error: 'BILLING_PAST_DUE_SOFT_CAP', invoice_url: secret}],
    [403, {detail:{error:'OUT_OF_USAGE_CREDITS', payment_failed:true, message:secret}}],
    [403, {detail:{error:'PLAN_LIMIT'}, payment_failed:true, invoice_url:secret}],
    [403, {detail:{reason:'payment_overdue', message:secret}}],
  ]) {
    for (const call of [() => context.PARLAY_ODDS('nba'),
                        () => context.PARLAY_BEST_LINE('Owls', 'nba'), connectionDialog]) {
      resetWorld();
      scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
      route('/v1/', status, JSON.stringify(data));
      let message;
      try { message = call(); } catch (err) { message = err.message; }
      assert.ok(message.includes('HTTP ' + status));
      assert.ok(message.includes('https://parlay-api.com/dashboard/billing'));
      assert.doesNotMatch(message, /private-link|fixture-only|pricing|upgrade|allowance|reset/i);
      assert.strictEqual(fetchLog.length, 1);
      assert.strictEqual(scriptCache._store.size, 0);
    }
  }
});

test('a payment warning on a throttled response still tells readers to wait', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route('/v1/', 429, JSON.stringify({payment_failed:true, message:'private-link'}));
  assert.throws(() => context.PARLAY_ODDS('nba'), e =>
    e.message.includes('wait for the rate limit') && !/billing|private-link/.test(e.message));
  assert.strictEqual(fetchLog.length, 1);
});

test('arbitrary upstream text and transport exceptions stay out of cells', () => {
  for (const [code, body] of [
    [403, '{"detail":{"error":"private-link","message":"private-link"}}'],
    [403, '{"error":"constructor","message":"private-link"}'],
    [429, '{"message":"private-link"}'],
    [500, 'private-link'], [200, 'private-link'], [null, null],
  ]) {
    resetWorld();
    scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
    if (code) route('/v1/', code, body);
    assert.throws(() => context.PARLAY_ODDS('nba'), err =>
      err.message.includes('ParlayAPI:') &&
      !/private-link|constructor|fixture-only|mock:|basketball_nba|billing|pricing/.test(err.message));
    assert.strictEqual(scriptCache._store.size, 0);
    assert.strictEqual(fetchLog.length, 1);
  }
});

test('credit refusal keeps the existing account path and no automatic retry', () => {
  for (const error of ['OUT_OF_USAGE_CREDITS', 'CREDIT_LIMIT_REACHED', 'INSUFFICIENT_CREDITS']) {
    resetWorld();
    scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
    route('/v1/', 403, JSON.stringify({error, message:'private-link'}));
    assert.throws(() => context.PARLAY_ODDS('nba'), err =>
      err.message.includes('check your allowance') &&
      err.message.includes('/dashboard/billing') && !/private-link|pricing/.test(err.message));
    assert.strictEqual(fetchLog.length, 1);
  }
});

test('401 responses identify an invalid key and mention the menu', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'bad-key');
  route('/v1/sports/basketball_nba/odds', 401,
    '{"detail":{"error":"INVALID_KEY","message":"API key not recognized","status":401}}');
  assertThrowsMessage(() => context.PARLAY_ODDS('nba'), 'INVALID_KEY: API key not recognized');
  assertThrowsMessage(() => context.PARLAY_ODDS('nba'), 'ParlayAPI menu');
});

test('429 responses preserve the rate-limit status and ask readers to wait', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'k');
  route('/v1/sports/basketball_nba/odds', 429,
    '{"error":"RATE_LIMITED","message":"Too many requests"}');
  assertThrowsMessage(() => context.PARLAY_ODDS('nba'), 'HTTP 429 RATE_LIMITED: Too many requests');
  assertThrowsMessage(() => context.PARLAY_ODDS('nba'), 'wait for the rate limit');
});

test('only an identified credit refusal gets the allowance hint on HTTP 403', () => {
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const path = '/v1/sports/basketball_nba/odds';
  route(path, 403, JSON.stringify({detail: {error:'OUT_OF_USAGE_CREDITS'}}));
  assertThrowsMessage(() => context.PARLAY_ODDS('nba'), 'check your allowance');
  resetWorld();
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  route(path, 403, JSON.stringify({detail: {error:'PLAN_LIMIT', message:'Unavailable on this plan'}}));
  assert.throws(() => context.PARLAY_ODDS('nba'), e =>
    e.message.includes('HTTP 403 PLAN_LIMIT') && !e.message.includes('allowance'));
});

test('non-JSON error bodies fall back to the HTTP status', () => {
  route('/v1/calc/kelly', 500, '<html>oops</html>');
  assertThrowsMessage(() => context.PARLAY_KELLY(1000, -110, 0.55), 'HTTP 500');
});

/* ------------------------------------------------------------------ */

console.log('public archive coverage');

const tablePath = '/v1/historical/coverage?sport_key=table_tennis';
const nbaArchivePath = '/v1/historical/coverage?sport_key=basketball_nba&source=draftkings_an';
function archiveReply(sport, source, total, first, last) {
  return {
    filters_applied: { sport_key: sport, source },
    coverage_scope: { counts_and_dates: 'sport_source_intersection' },
    summary: { total_rows: total, earliest_date: first, latest_date: last },
  };
}
test('zero table-tennis rows have blank dates and never send a stored credential', () => {
  route(tablePath, 200, JSON.stringify(archiveReply('table_tennis', null, 0, '', '')));
  scriptProps.setProperty('PARLAY_API_KEY', 'fixture-only');
  const rows = context.PARLAY_ARCHIVE_COVERAGE('table_tennis');
  assertSameJson(rows[1], ['table_tennis','All sources',0,'','']);
  assertSameJson(context.PARLAY_ARCHIVE_COVERAGE('table_tennis'), rows);
  assert.strictEqual(fetchLog.length, 1);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com'+tablePath);
  assertSameJson(fetchLog[0].headers, {});
});
test('source-scoped summary keeps the two reported game dates', () => {
  route(nbaArchivePath, 200, JSON.stringify(archiveReply('basketball_nba','draftkings_an',4142,'2023-10-24','2026-05-12')));
  assertSameJson(context.PARLAY_ARCHIVE_COVERAGE('NBA','draftkings_an')[1],
    ['basketball_nba','draftkings_an',4142,'2023-10-24','2026-05-12']);
  assert.strictEqual(fetchLog[0].url, 'https://parlay-api.com'+nbaArchivePath);
});
test('reject unconfirmed sport, source, scope or counts instead of reporting a zero', () => {
  const scope = context.parlayArchiveScope_('table_tennis');
  const base = () => archiveReply('table_tennis',null,0,'','');
  for (const change of [
    a=>a.filters_applied.sport_key='tennis', a=>delete a.filters_applied.source,
    a=>a.filters_applied.source='other', a=>delete a.coverage_scope.counts_and_dates,
    a=>a.summary.total_rows=null, a=>a.summary.total_rows='0', a=>a.summary.total_rows=-1,
  ]) {
    const data=base(); change(data);
    assertThrowsMessage(()=>context.parlayArchiveRows_(data,scope),'did not confirm');
  }
});
test('reject impossible dates, reversed spans and dates on an empty scope', () => {
  const scope=context.parlayArchiveScope_('table_tennis');
  for (const args of [[1,'2026-02-30',''],[1,'2026-05-02','2026-04-01'],[0,'2026-01-01','']]) {
    assertThrowsMessage(()=>context.parlayArchiveRows_(archiveReply('table_tennis',null,...args),scope),'game date');
  }
});
test('a rate limit cannot become zero and invalid filters make no request', () => {
  assertThrowsMessage(()=>context.PARLAY_ARCHIVE_COVERAGE(''),'sport key');
  assertThrowsMessage(()=>context.PARLAY_ARCHIVE_COVERAGE('table_tennis','north&x=1'),'catalogue keys');
  assertThrowsMessage(()=>context.PARLAY_ARCHIVE_COVERAGE(['nba']),'sport key');
  assert.strictEqual(fetchLog.length,0);
  route(tablePath,429,'{}');
  assertThrowsMessage(()=>context.PARLAY_ARCHIVE_COVERAGE('table_tennis'),'HTTP 429');
});

console.log('');
console.log(passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
