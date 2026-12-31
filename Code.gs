/**
 * ParlayAPI for Google Sheets
 * ---------------------------------------------------------------
 * Custom functions that pull live sports odds and betting math
 * straight into Google Sheets. No coding required: copy this one
 * file into Extensions > Apps Script, save, and start typing
 * =PARLAY_ functions in your sheet.
 *
 * Functions:
 *   =PARLAY_ARCHIVE_COVERAGE(sport, [source]) archive counts and dates, no key
 *   =PARLAY_NBA_PREVIEW()                  one public NBA moneyline sample, no key
 *   =PARLAY_ODDS(sport, market)            full odds board, books across columns
 *   =PARLAY_BEST_LINE(team, [sport])       best available price for a team
 *   =PARLAY_DEVIG(oddsA, oddsB, [oddsC])   two or three outcomes
 *   =PARLAY_KELLY(bankroll, odds, prob)    Kelly criterion stake sizing
 *   =PARLAY_HEDGE(stake, odds, hedgeOdds)  hedge calculator
 *   =PARLAY_FREEBET(amount, odds, hedgeOdds) free bet conversion
 *   =PARLAY_STATUS()                       shows demo vs live mode
 *
 * Without an API key PARLAY_ODDS and PARLAY_BEST_LINE use the ParlayAPI sandbox
 * (synthetic demo data, clearly labeled). The calculator functions
 * (DEVIG, KELLY, HEDGE, FREEBET) run locally or through keyless endpoints and never
 * use a key or spend credits.
 *
 * With a free API key (parlay-api.com, 1,000 credits a month, no
 * card required) PARLAY_ODDS and PARLAY_BEST_LINE request account data.
 * Coverage depends on the event, market and plan. Store the key via the ParlayAPI menu;
 * it lives in Script Properties and never appears in a cell.
 *
 * Project: https://github.com/JacobiusMakes/parlayapi-sheets
 * Maintained by the founder of ParlayAPI (parlay-api.com).
 * License: MIT
 */

/* eslint-disable no-var */

var PARLAY_BASE_ = 'https://parlay-api.com';
var PARLAY_CACHE_SECONDS_ = 60; // do not hammer the API from a sheet full of formulas
var PARLAY_CACHE_MAX_BYTES_ = 90000; // CacheService values cap at 100 KB; skip caching above this
var PARLAY_KEY_PROP_ = 'PARLAY_API_KEY';
var PARLAY_GEN_PROP_ = 'PARLAY_CACHE_GEN';
var PARLAY_SETTINGS_SHEET_ = 'ParlaySettings';
var PARLAY_VERSION_ = '1.3.3';

// Friendly names -> live API sport keys.
var PARLAY_SPORT_ALIASES_ = {
  nba: 'basketball_nba',
  wnba: 'basketball_wnba',
  ncaab: 'basketball_ncaab',
  nfl: 'americanfootball_nfl',
  ncaaf: 'americanfootball_ncaaf',
  cfl: 'americanfootball_cfl',
  mlb: 'baseball_mlb',
  nhl: 'icehockey_nhl',
  epl: 'soccer_epl',
  laliga: 'soccer_spain_la_liga',
  bundesliga: 'soccer_germany_bundesliga',
  seriea: 'soccer_italy_serie_a',
  ligue1: 'soccer_france_ligue_one',
  mls: 'soccer_usa_mls',
  atp: 'tennis_atp',
  wta: 'tennis_wta',
  mma: 'mma',
  ufc: 'mma_mixed_martial_arts',
  boxing: 'boxing_boxing'
};

// Live sport key -> sandbox sport key, for demo mode (no API key).
// The sandbox covers a small, stable set of sports with synthetic data.
var PARLAY_SANDBOX_MAP_ = {
  basketball_nba: 'basketball_nba',
  americanfootball_nfl: 'americanfootball_nfl',
  baseball_mlb: 'baseball_mlb',
  icehockey_nhl: 'icehockey_nhl',
  soccer_epl: 'soccer_england_premier_league',
  soccer_england_premier_league: 'soccer_england_premier_league',
  tennis: 'tennis',
  tennis_atp: 'tennis',
  tennis_wta: 'tennis'
};

var PARLAY_MARKET_ALIASES_ = {
  h2h: 'h2h',
  moneyline: 'h2h',
  ml: 'h2h',
  money: 'h2h',
  spreads: 'spreads',
  spread: 'spreads',
  ats: 'spreads',
  handicap: 'spreads',
  totals: 'totals',
  total: 'totals',
  ou: 'totals',
  'o/u': 'totals',
  overunder: 'totals'
};

// Sports scanned by PARLAY_BEST_LINE when no sport is given.
// Kept short on purpose: with a key each fresh scan of one sport costs 1 credit.
var PARLAY_SCAN_SPORTS_LIVE_ = [
  'americanfootball_nfl', 'basketball_nba', 'baseball_mlb', 'icehockey_nhl'
];
var PARLAY_SCAN_SPORTS_SANDBOX_ = [
  'americanfootball_nfl', 'basketball_nba', 'baseball_mlb', 'icehockey_nhl',
  'soccer_england_premier_league', 'tennis'
];

/* ================================================================
 * Pure math helpers (unit tested under node, see test/run-tests.js)
 * ================================================================ */

/**
 * American odds -> decimal odds. Throws on values between -100 and 100
 * (exclusive), which are not valid American prices.
 */
function parlayAmericanToDecimal_(a) {
  a = Number(a);
  if (!isFinite(a) || (a > -100 && a < 100)) {
    throw new Error('ParlayAPI: "' + a + '" is not a valid American price. Use -110, +150, etc.');
  }
  return a > 0 ? 1 + a / 100 : 1 + 100 / (-a);
}

/** Decimal odds -> American odds (rounded to nearest integer). */
function parlayDecimalToAmerican_(d) {
  d = Number(d);
  if (!isFinite(d) || d <= 1) {
    throw new Error('ParlayAPI: "' + d + '" is not a valid decimal price. Must be greater than 1.');
  }
  return d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));
}

/**
 * Accepts American (-110, "+150") or decimal (1.91) input and returns
 * decimal odds. Values with absolute value >= 100 are treated as American,
 * matching how the ParlayAPI calc endpoints parse odds.
 */
function parlayToDecimalAny_(v) {
  var n = Number(String(v).replace('+', ''));
  if (!isFinite(n)) {
    throw new Error('ParlayAPI: could not read odds "' + v + '". Use American (-110, +150) or decimal (1.91).');
  }
  if (Math.abs(n) >= 100) return parlayAmericanToDecimal_(n);
  if (n > 1) return n;
  throw new Error('ParlayAPI: could not read odds "' + v + '". Use American (-110, +150) or decimal (1.91).');
}

/** Implied win probability of a price (any format). */
function parlayImpliedProb_(v) {
  return 1 / parlayToDecimalAny_(v);
}

/** Odds value normalized to a string the API accepts. */
function parlayOddsParam_(v) {
  parlayToDecimalAny_(v); // validate early with a friendly error
  return String(v).trim();
}

function parlayRound_(x, places) {
  var f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

/** Resolve a user-typed sport into an API sport key. */
function parlayResolveSport_(input, sandbox) {
  if (input === null || input === undefined || String(input).trim() === '') {
    throw new Error('ParlayAPI: sport is required. Try "nba", "nfl", "mlb", "nhl", "epl" or a full key like basketball_nba.');
  }
  var s = String(input).trim().toLowerCase().replace(/[\s.-]+/g, '');
  var key = PARLAY_SPORT_ALIASES_[s] || String(input).trim().toLowerCase();
  if (!sandbox) return key;
  var sb = PARLAY_SANDBOX_MAP_[key];
  if (!sb) {
    throw new Error('ParlayAPI: demo mode covers nba, nfl, mlb, nhl, epl and tennis only. ' +
      'Set a free API key (ParlayAPI menu) for "' + input + '" and every other sport.');
  }
  return sb;
}

/** Resolve a user-typed market into an API market key. */
function parlayResolveMarket_(input) {
  if (input === null || input === undefined || String(input).trim() === '') return 'h2h';
  var m = String(input).trim().toLowerCase().replace(/[\s_-]+/g, '');
  var key = PARLAY_MARKET_ALIASES_[m];
  if (!key) {
    throw new Error('ParlayAPI: unknown market "' + input + '". Use "moneyline", "spreads" or "totals".');
  }
  return key;
}

/** The word a sheet user types for an API market key. */
function parlayMarketName_(marketKey) {
  return marketKey === 'h2h' ? 'moneyline' : marketKey;
}

/** Label for one outcome row, e.g. "Over 221.5" or "Boston Celtics -3.5". */
function parlayOutcomeLabel_(outcome) {
  var label = String(outcome.name);
  if (outcome.point !== undefined && outcome.point !== null) {
    var p = Number(outcome.point);
    if (outcome.name === 'Over' || outcome.name === 'Under' || p <= 0) {
      label += ' ' + p;
    } else {
      label += ' +' + p;
    }
  }
  return label;
}

/** Accept finite American prices or their decimal-string representation. */
function parlayBookPrice_(raw) {
  if (typeof raw === 'string') {
    raw = raw.trim().replace(/^−/, '-');
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return null;
    raw = Number(raw);
  }
  return typeof raw === 'number' && isFinite(raw) && Math.abs(raw) >= 100 ? raw : null;
}

/** -100 and +100 both pay even money. Preserve the first book on a tie. */
function parlayBetterBookPrice_(price, best) {
  return price > best && !(price === 100 && best === -100);
}

/**
 * One price per book, side and exact line. A book can repeat the same
 * market for each alternate line. Group across duplicate book blocks too.
 */
function parlayLineBooks_(books, marketKey) {
  var totals = marketKey === 'totals';
  var moneyline = marketKey === 'h2h';
  var grouped = Object.create(null);
  var keys = [];
  books.forEach(function (bk) {
    if (!bk || typeof bk.key !== 'string' || !bk.key.trim()) return;
    var key = bk.key.trim();
    if (!grouped[key]) {
      keys.push(key);
      grouped[key] = { title: bk.title || key, offers: Object.create(null) };
    }
    var offers = grouped[key].offers;
    (bk.markets || []).forEach(function (mk) {
      if (!mk || mk.key !== marketKey) return;
      (mk.outcomes || []).forEach(function (oc) {
        if (!oc || typeof oc.name !== 'string') return;
        var side = oc.name.trim();
        if (!side) return;
        if (totals) {
          if (!/^(over|under)$/i.test(side)) return;
          side = side.toLowerCase() === 'over' ? 'Over' : 'Under';
        }
        var price = parlayBookPrice_(oc.price);
        if (price === null) return;
        var offer = { name: side, price: price };
        var id = side;
        if (moneyline) {
          // A handicap cannot be compared with a straight win price.
          if (oc.point !== undefined && oc.point !== null) return;
        } else {
          var raw = oc.point;
          if (typeof raw === 'string') {
            raw = raw.trim();
            if (!totals) raw = raw.replace(/^−/, '-');
            if (!(totals ? /^\d+(?:\.\d+)?$/ : /^[+-]?\d+(?:\.\d+)?$/).test(raw)) return;
          } else if (typeof raw !== 'number') return;
          var line = Number(raw);
          if (!isFinite(line) || (totals && line <= 0)) return;
          offer.point = line;
          id += ':' + line;
        }
        if (offers[id] === undefined) {
          offers[id] = offer;
        } else if (offers[id] && offers[id].price !== price && !(Math.abs(price) === 100 &&
                   Math.abs(offers[id].price) === 100)) {
          // Without an ordering signal neither price can represent this book.
          offers[id] = null;
        }
      });
    });
  });
  return keys.map(function (key) {
    var b = grouped[key];
    var outcomes = Object.keys(b.offers).map(function (id) { return b.offers[id]; }).filter(Boolean);
    return { key: key, title: b.title, markets: [{ key: marketKey, outcomes: outcomes }] };
  });
}

/**
 * Build the line-shopping grid from an events payload.
 * Rows: one per event outcome. Columns: Matchup, Start, Side, Best,
 * Best Book, then one column per sportsbook.
 */
function parlayOddsGrid_(events, marketKey, demo) {
  var books = []; // [{key, title}] in order of first appearance
  var seenBook = Object.create(null);
  var rows = [];

  events.forEach(function (ev) {
    var matchup = (ev.away_team && ev.home_team)
      ? ev.away_team + ' @ ' + ev.home_team
      : (ev.home_team || ev.away_team || ev.id || 'event');
    var start = ev.commence_time || '';
    var outcomeOrder = [];
    var priceByOutcome = Object.create(null); // label -> {bookKey: price}

    var eventBooks = parlayLineBooks_(ev.bookmakers || [], marketKey);
    eventBooks.forEach(function (bk) {
      var market = null;
      (bk.markets || []).forEach(function (mk) {
        if (mk.key === marketKey) market = mk;
      });
      if (!market) return;
      if (!seenBook[bk.key]) {
        seenBook[bk.key] = true;
        books.push({ key: bk.key, title: bk.title || bk.key });
      }
      (market.outcomes || []).forEach(function (oc) {
        var price = parlayBookPrice_(oc && oc.price);
        if (price === null) return;
        var label = parlayOutcomeLabel_(oc);
        if (!priceByOutcome[label]) {
          priceByOutcome[label] = Object.create(null);
          outcomeOrder.push(label);
        }
        priceByOutcome[label][bk.key] = price;
      });
    });

    outcomeOrder.forEach(function (label) {
      rows.push({ matchup: matchup, start: start, label: label, prices: priceByOutcome[label] });
    });
  });

  if (rows.length === 0) {
    if (demo && marketKey !== 'h2h') {
      throw new Error('ParlayAPI: the demo (sandbox) returned no ' + parlayMarketName_(marketKey) +
        ' prices for that sport. Set a free API key via the ParlayAPI menu for real odds.');
    }
    throw new Error('ParlayAPI: no ' + parlayMarketName_(marketKey) + ' odds returned for that sport right now. ' +
      'It may be out of season, or no games are posted yet.');
  }

  var header = ['Matchup' + (demo ? ' [DEMO DATA]' : ''), 'Start (UTC)', 'Side', 'Best', 'Best Book'];
  books.forEach(function (b) { header.push(b.title); });

  var grid = [header];
  rows.forEach(function (r) {
    var best = null;
    var bestBook = '';
    books.forEach(function (b) {
      var p = r.prices[b.key];
      if (p !== undefined && (best === null || parlayBetterBookPrice_(p, best))) {
        best = p;
        bestBook = b.title;
      }
    });
    var row = [r.matchup, r.start, r.label, best === null ? '' : best, bestBook];
    books.forEach(function (b) {
      var p = r.prices[b.key];
      row.push(p === undefined ? '' : p);
    });
    grid.push(row);
  });
  return grid;
}

/**
 * Find the best available price for a team (case-insensitive substring
 * match on outcome names). For game totals the team identifies the
 * fixture. An explicit Over or Under instead selects that side across games.
 * Returns data rows: [side, best price, book, matchup, start].
 */
function parlayBestRows_(events, team, marketKey) {
  var t = String(team).trim().toLowerCase();
  var out = [];

  events.forEach(function (ev) {
    var matchup = (ev.away_team && ev.home_team)
      ? ev.away_team + ' @ ' + ev.home_team
      : (ev.home_team || ev.away_team || ev.id || 'event');
    var start = ev.commence_time || '';
    var bestByLabel = Object.create(null); // label -> {price, book}
    var order = [];

    var totals = marketKey === 'totals';
    var byTeam = totals && t !== 'over' && t !== 'under';
    if (byTeam && ![ev.home_team, ev.away_team].some(function (name) {
      return typeof name === 'string' && name.toLowerCase().indexOf(t) !== -1;
    })) return;
    var eventBooks = parlayLineBooks_(ev.bookmakers || [], marketKey);
    eventBooks.forEach(function (bk) {
      (bk.markets || []).forEach(function (mk) {
        if (mk.key !== marketKey) return;
        (mk.outcomes || []).forEach(function (oc) {
          var p = parlayBookPrice_(oc && oc.price);
          if (p === null || (!byTeam && String(oc.name).toLowerCase().indexOf(t) === -1)) return;
          var label = parlayOutcomeLabel_(oc);
          if (!bestByLabel[label]) {
            bestByLabel[label] = { price: p, book: bk.title || bk.key };
            order.push(label);
          } else if (parlayBetterBookPrice_(p, bestByLabel[label].price)) {
            bestByLabel[label] = { price: p, book: bk.title || bk.key };
          }
        });
      });
    });

    order.forEach(function (label) {
      out.push([label, bestByLabel[label].price, bestByLabel[label].book, matchup, start]);
    });
  });
  return out;
}

/* ================================================================
 * Fetch layer: quota-aware caching over UrlFetchApp
 * ================================================================ */

/** Read the stored API key, or null when running keyless. */
function parlayGetKey_() {
  try {
    var k = PropertiesService.getScriptProperties().getProperty(PARLAY_KEY_PROP_);
    return k && String(k).trim() ? String(k).trim() : null;
  } catch (e) {
    return null;
  }
}

/** Small deterministic string hash (djb2 x2) so cache keys stay under limits. */
function parlayHash_(s) {
  var h1 = 5381;
  var h2 = 52711;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    h1 = ((h1 * 33) ^ c) >>> 0;
    h2 = ((h2 * 31) + c) >>> 0;
  }
  return h1.toString(36) + h2.toString(36) + s.length.toString(36);
}

function parlayGeneration_() {
  var gen = '0';
  try {
    gen = PropertiesService.getScriptProperties().getProperty(PARLAY_GEN_PROP_) || '0';
  } catch (e) { /* run cacheless */ }
  return gen;
}

// Read the generation before the key. A menu change during a multi-sport
// scan must not populate the next generation with the earlier key's results.
function parlayBoardContext_() {
  return {generation: parlayGeneration_(), key: parlayGetKey_()};
}

function parlayCacheKey_(url, board) {
  var gen = board ? board.generation : parlayGeneration_();
  return 'pav1:' + gen + ':' + (board && board.key ? 'k' : 'a') + ':' + parlayHash_(url);
}

// Formula errors are visible to readers of a shared spreadsheet. Classify
// machine fields locally. Never echo messages, URLs or transport exceptions.
function parlayRefusal_(status, body, withKey) {
  var payload = {};
  try { payload = JSON.parse(body) || {}; } catch (ignore) { /* HTTP status only */ }
  var detail = payload.detail || payload;
  var reason = detail.error || payload.error;
  var result = 'HTTP ' + status;
  var billing = PARLAY_BASE_ + '/dashboard/billing';
  if (status === 401) {
    if (reason === 'INVALID_KEY') result += ' INVALID_KEY: API key not recognized';
    else if (reason === 'MISSING_KEY') result += ' MISSING_KEY';
    return result + (withKey ? '. Open the ParlayAPI menu and use "Set API key" to check the stored key.' : '');
  }
  if (status === 429) {
    if (reason === 'RATE_LIMITED') result += ' RATE_LIMITED';
    return result + ': Too many requests. Please wait for the rate limit to reset before refreshing.';
  }
  if (status === 402 || status === 403) {
    var bill = [detail, payload].some(function (item) {
      return item.payment_failed === true || item.reason === 'payment_overdue' ||
        item.error === 'BILLING_PAST_DUE_SUSPENDED' || item.error === 'BILLING_PAST_DUE_SOFT_CAP';
    });
    if (bill || status === 402) {
      return result + '. Account owner: review billing privately at ' + billing;
    }
    if (['OUT_OF_USAGE_CREDITS', 'CREDIT_LIMIT_REACHED', 'INSUFFICIENT_CREDITS'].indexOf(reason) >= 0) {
      return result + ' ' + reason + '. Pause refreshes and check your allowance at ' +
        PARLAY_BASE_ + '/dashboard or review your plan at ' + billing;
    }
    if (reason === 'PLAN_LIMIT' || reason === 'HISTORICAL_LIMIT') {
      return result + ' ' + reason + '. Check access for this request before retrying.';
    }
    return result + '. Check account access at ' + PARLAY_BASE_ + '/dashboard.';
  }
  return result;
}

/**
 * GET a ParlayAPI path and return parsed JSON.
 * Cache small responses for up to PARLAY_CACHE_SECONDS_. Concurrent misses
 * and large responses can still cost one request per formula. Reuse a
 * single board from ordinary spreadsheet formulas for a consistent snapshot.
 *
 * Only the odds formulas supply a board context. Public requests pass
 * false and never read the private key.
 */
function parlayFetchJson_(path, board) {
  var url = PARLAY_BASE_ + path;
  var key = board ? board.key : null;
  var cacheKey = parlayCacheKey_(url, board);
  var cache = null;

  try {
    cache = CacheService.getScriptCache();
    var hit = cache.get(cacheKey);
    if (hit) return JSON.parse(hit);
  } catch (e) {
    cache = null; // cache unavailable; carry on with a real fetch
  }

  var options = { muteHttpExceptions: true, headers: {} };
  if (key) options.headers['X-API-Key'] = key;

  var code, body;
  try {
    var resp = UrlFetchApp.fetch(url, options);
    code = resp.getResponseCode();
    body = resp.getContentText();
  } catch (e) {
    throw new Error('ParlayAPI: network error. Check connectivity and the Google URL Fetch quota.');
  }
  if (code < 200 || code >= 300) {
    throw new Error('ParlayAPI: ' + parlayRefusal_(code, body, !!key));
  }
  var data;
  try {
    data = JSON.parse(body);
  } catch (e) {
    throw new Error('ParlayAPI: unreadable response. Check the service before refreshing.');
  }

  if (cache && body.length <= PARLAY_CACHE_MAX_BYTES_) {
    try {
      cache.put(cacheKey, body, PARLAY_CACHE_SECONDS_);
    } catch (e) { /* value too large or cache busy; fine */ }
  }
  return data;
}

function parlayArchiveScope_(sport, source) {
  if (typeof sport !== 'string' || !sport.trim()) {
    throw new Error('ParlayAPI: supply one sport key, such as table_tennis.');
  }
  var key = parlayResolveSport_(sport, false);
  var filter = source === undefined || source === null ? '' : source;
  if (typeof filter !== 'string') throw new Error('ParlayAPI: supply one source key or leave it blank.');
  filter = filter.trim().toLowerCase();
  if (typeof key !== 'string' || !/^[a-z0-9][a-z0-9_.-]{0,99}$/.test(key) ||
      (filter && !/^[a-z0-9][a-z0-9_.-]{0,99}$/.test(filter))) {
    throw new Error('ParlayAPI: enter a sport and optional source as catalogue keys.');
  }
  return {sport: key, source: filter, path: '/v1/historical/coverage?sport_key=' +
    encodeURIComponent(key) + (filter ? '&source=' + encodeURIComponent(filter) : '')};
}

function parlayArchiveRows_(payload, scope) {
  var filters = payload && payload.filters_applied;
  var summary = payload && payload.summary;
  if (!filters || filters.sport_key !== scope.sport || filters.source !== (scope.source || null) ||
      !payload.coverage_scope || payload.coverage_scope.counts_and_dates !== 'sport_source_intersection' ||
      !summary || !Number.isSafeInteger(summary.total_rows) || summary.total_rows < 0) {
    throw new Error('ParlayAPI: the archive did not confirm this filter and row count.');
  }
  function gameDate(value) {
    if (value === '' || value === null) return '';
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
      throw new Error('ParlayAPI: the archive returned an invalid game date.');
    }
    return value;
  }
  var first = gameDate(summary.earliest_date);
  var last = gameDate(summary.latest_date);
  if ((first && last && first > last) || (summary.total_rows === 0 && (first || last))) {
    throw new Error('ParlayAPI: the archive returned inconsistent game dates.');
  }
  return [['Sport key', 'Source filter', 'Archive rows', 'First game date', 'Last game date'],
          [scope.sport, scope.source || 'All sources', summary.total_rows, first, last]];
}

/**
 * Read the public archive row count and game-date bounds for a sport and optional source.
 * @param {string} sport Sport key, for example "table_tennis", or alias such as "nba".
 * @param {string} source Optional archive source key, for example "draftkings".
 * @return {Array<Array>} Column headers and one summary row. Missing dates are blank.
 * @customfunction
 */
function PARLAY_ARCHIVE_COVERAGE(sport, source) {
  var scope = parlayArchiveScope_(sport, source);
  return parlayArchiveRows_(parlayFetchJson_(scope.path, false), scope);
}

/** Fetch the odds payload for a sport, live when a key is set, sandbox otherwise. */
function parlayFetchOdds_(sportInput, marketKey, board) {
  if (board.key) {
    var liveKey = parlayResolveSport_(sportInput, false);
    return {
      demo: false,
      events: parlayFetchJson_('/v1/sports/' + encodeURIComponent(liveKey) +
        '/odds?regions=us&markets=' + encodeURIComponent(marketKey) + '&oddsFormat=american', board)
    };
  }
  var sbKey = parlayResolveSport_(sportInput, true);
  return {
    demo: true,
    events: parlayFetchJson_('/v1/sandbox/sports/' + encodeURIComponent(sbKey) +
      '/odds?markets=' + encodeURIComponent(marketKey) + '&oddsFormat=american', board)
  };
}

/* ================================================================
 * Custom functions (what you type in a cell)
 * ================================================================ */

function parlayTextPresent_(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * List returned NBA moneyline observations from one public preview.
 * Each row identifies the fixture, teams, bookmaker, outcome, American price
 * and the market's reported timestamp, when present.
 *
 * @param {*} refresh Optional. Reference ParlaySettings!$B$1 to recalculate manually.
 * @return {Array<Array>} Rows with a header, or a single message for an empty sample.
 * @customfunction
 */
function PARLAY_NBA_PREVIEW(refresh) {
  return parlayPreviewRows_(parlayFetchJson_('/v1/try/basketball_nba/odds', false));
}

function parlayPreviewRows_(board) {
  if (!board || board.sport_key !== 'basketball_nba' || !Array.isArray(board.events) ||
      board.events_returned !== board.events.length || board.events.length > 5) {
    throw new Error('ParlayAPI: unexpected NBA preview response. Check the public preview before using these rows.');
  }
  if (!board.events.length) return [['Public NBA preview: 0 events returned.']];

  var rows = [['Event ID [PUBLIC NBA PREVIEW]', 'Away', 'Home', 'Book key', 'Outcome',
               'American price', 'Reported market time']];
  board.events.forEach(function (event) {
    if (!event || typeof event !== 'object' || Array.isArray(event) ||
        (event.sport_key !== undefined && event.sport_key !== 'basketball_nba')) {
      throw new Error('ParlayAPI: unexpected NBA preview event. Check the response before using these rows.');
    }
    if (!parlayTextPresent_(event.id) || !parlayTextPresent_(event.home_team) ||
        !parlayTextPresent_(event.away_team) || event.home_team === event.away_team ||
        !Array.isArray(event.bookmakers)) return;

    event.bookmakers.forEach(function (book) {
      if (!book || !parlayTextPresent_(book.key) || !Array.isArray(book.markets)) return;
      book.markets.forEach(function (market) {
        if (!market || market.key !== 'h2h' || !Array.isArray(market.outcomes)) return;
        var clock = parlayTextPresent_(market.last_update) ? market.last_update : '';
        market.outcomes.forEach(function (outcome) {
          if (!outcome || (outcome.name !== event.home_team && outcome.name !== event.away_team) ||
              typeof outcome.price !== 'number' || !isFinite(outcome.price) ||
              Math.abs(outcome.price) < 100) return;
          rows.push([event.id, event.away_team, event.home_team, book.key, outcome.name, outcome.price, clock]);
        });
      });
    });
  });
  if (rows.length > 1) return rows;
  var count = board.events.length;
  return [['Public NBA preview: ' + count + (count === 1 ? ' event' : ' events') +
           ' returned with no identified team moneyline prices.']];
}

/**
 * Full odds board for a sport: one row per side of each game, books
 * across the columns, with Best price and Best Book computed for you.
 *
 * @param {string} sport Sport, e.g. "nba", "nfl", "mlb", "nhl", "epl" or a full key like basketball_nba.
 * @param {string} market Optional. "moneyline" (default), "spreads" or "totals".
 * @param {*} refresh Optional. Point this at ParlaySettings!$B$1 so the menu item "Refresh now" recalculates the board.
 * @return {Array<Array>} A table that spills down and right from the formula cell.
 * @customfunction
 */
function PARLAY_ODDS(sport, market, refresh) {
  var marketKey = parlayResolveMarket_(market);
  var res = parlayFetchOdds_(sport, marketKey, parlayBoardContext_());
  return parlayOddsGrid_(res.events, marketKey, res.demo);
}

/**
 * Compare returned prices for a team. For totals, show game Over and Under
 * prices separately at each line for the matching fixtures.
 *
 * @param {string} team Team name or part of it, e.g. "Lakers".
 * @param {string} sport Optional but recommended. e.g. "nba". Without it the major US sports are scanned, which uses more credits.
 * @param {string} market Optional. "moneyline" (default), "spreads" or "totals".
 * @param {*} refresh Optional. Point this at ParlaySettings!$B$1 to make "Refresh now" recalculate.
 * @return {Array<Array>} Header row plus one row per matching side: Side, Best Price, Book, Matchup, Start.
 * @customfunction
 */
function PARLAY_BEST_LINE(team, sport, market, refresh) {
  if (team === null || team === undefined || String(team).trim() === '') {
    throw new Error('ParlayAPI: give me a team, e.g. =PARLAY_BEST_LINE("Lakers", "nba")');
  }
  var marketKey = parlayResolveMarket_(market);
  var board = parlayBoardContext_();
  var demo = !board.key;
  var header = [['Side' + (demo ? ' [DEMO DATA]' : ''), 'Best Price', 'Book', 'Matchup', 'Start (UTC)']];

  var sportsToScan;
  if (sport !== null && sport !== undefined && String(sport).trim() !== '') {
    sportsToScan = [String(sport)];
  } else {
    sportsToScan = demo ? PARLAY_SCAN_SPORTS_SANDBOX_ : PARLAY_SCAN_SPORTS_LIVE_;
  }

  for (var i = 0; i < sportsToScan.length; i++) {
    var res = parlayFetchOdds_(sportsToScan[i], marketKey, board);
    var rows = parlayBestRows_(res.events, team, marketKey);
    if (rows.length > 0) return header.concat(rows);
  }
  if (!demo && sportsToScan.length > 1) {
    throw new Error('ParlayAPI: no matching ' + parlayMarketName_(marketKey) +
      ' line for "' + team + '". Without a sport the account search checks NFL, NBA, MLB and NHL only. ' +
      'Try passing the sport as argument two, e.g. "epl" for Premier League. Keep your market in argument three.');
  }
  if (marketKey === 'totals') {
    if (demo) {
      throw new Error('ParlayAPI: no matching game total in this fictional demo. ' +
        'For a real board, add a key via the ParlayAPI menu and specify the sport.');
    }
    throw new Error('ParlayAPI: no priced game total matched "' + team + '". ' +
      'Check the matchup and sport. A game may have moneylines without a game total.');
  }
  var named = sport !== null && sport !== undefined && String(sport).trim() !== '';
  throw new Error('ParlayAPI: no upcoming ' + parlayMarketName_(marketKey) + ' line found for "' + team + '". ' +
    (named ? 'Check the spelling and the sport. The sport may be out of season, or the game not posted yet.'
      : 'Try passing the sport, e.g. =PARLAY_BEST_LINE("' + team + '", "nba"), and check the spelling.'));
}

/**
 * Remove the margin from one complete market at a single book.
 * Two prices use the keyless calculator. Three prices are normalized
 * proportionally here because the edge endpoint only accepts a pair.
 *
 * @param {*} oddsA First price, American (-110, "+150") or decimal (1.91).
 * @param {*} oddsB Second price, e.g. the draw in a home/draw/away market.
 * @param {*} oddsC Optional third price, e.g. the away win.
 * @return {Array<Array>} Implied and fair probabilities, fair odds and overround.
 * @customfunction
 */
function PARLAY_DEVIG(oddsA, oddsB, oddsC) {
  if (arguments.length === 3) {
    var prices = [oddsA, oddsB, oddsC];
    var implied = prices.map(function (value) {
      var text = String(value).trim().replace(/^−/, '-');
      if ((typeof value !== 'number' && typeof value !== 'string') ||
          !/^[+-]?\d+(?:\.\d+)?$/.test(text) || !isFinite(Number(text)) ||
          (/^[+-]/.test(text) ? Math.abs(Number(text)) < 100 : Number(text) <= 1)) {
        throw new Error('ParlayAPI: enter all three prices in separate cells. Use 410, 330, -165 or decimal odds above 1.');
      }
      return parlayImpliedProb_(text);
    });
    var total = implied[0] + implied[1] + implied[2];
    var rows = [['Side', 'Odds', 'Implied Prob', 'Fair Prob', 'Fair Odds (American)']];
    implied.forEach(function (prob, index) {
      var fair = prob / total;
      rows.push(['ABC'[index], String(prices[index]), parlayRound_(prob, 4),
        parlayRound_(fair, 4), parlayDecimalToAmerican_(1 / fair)]);
    });
    rows.push(['Overround', '', parlayRound_(total - 1, 4), '', '']);
    return rows;
  }
  if (arguments.length !== 2) {
    throw new Error('ParlayAPI: supply two or three separate prices from one complete market.');
  }
  var a = parlayOddsParam_(oddsA);
  var b = parlayOddsParam_(oddsB);
  var r = parlayFetchJson_('/v1/calc/edge?odds=' + encodeURIComponent(a) +
    '&sharp_over_odds=' + encodeURIComponent(a) +
    '&sharp_under_odds=' + encodeURIComponent(b), false);

  var impliedA = (r.odds_implied_prob !== undefined) ? r.odds_implied_prob : parlayRound_(parlayImpliedProb_(a), 4);
  var impliedB = parlayRound_(parlayImpliedProb_(b), 4);
  var fairA = r.fair_prob;
  var fairB = parlayRound_(1 - fairA, 4);
  var fairAmerA = r.fair_american;
  var fairAmerB = parlayDecimalToAmerican_(1 / fairB);
  var hold = parlayRound_(impliedA + impliedB - 1, 4);

  return [
    ['Side', 'Odds', 'Implied Prob', 'Fair Prob', 'Fair Odds (American)'],
    ['A', String(oddsA), impliedA, fairA, fairAmerA],
    ['B', String(oddsB), impliedB, fairB, fairAmerB],
    ['Hold (vig)', '', hold, '', '']
  ];
}

/**
 * Kelly criterion stake for a bet, given your bankroll, the price and
 * your estimated win probability. Returns the recommended stake in
 * dollars. Defaults to quarter Kelly (fraction 0.25), which is the
 * sane setting for noisy win-prob estimates.
 *
 * Uses the keyless ParlayAPI calculator endpoint: free, no key, no credits.
 *
 * @param {number} bankroll Your total bankroll in dollars, e.g. 1000.
 * @param {*} odds The price, American (-110, "+150") or decimal (1.91).
 * @param {number} prob Your estimated win probability between 0 and 1 (55% = 0.55).
 * @param {number} fraction Optional Kelly multiplier, default 0.25. Use 1 for full Kelly (high variance).
 * @param {boolean} details Optional. TRUE returns a full breakdown table instead of a single number.
 * @return {number|Array<Array>} Recommended stake in dollars, or a breakdown table when details is TRUE.
 * @customfunction
 */
function PARLAY_KELLY(bankroll, odds, prob, fraction, details) {
  var bk = Number(bankroll);
  if (!isFinite(bk) || bk <= 0) {
    throw new Error('ParlayAPI: bankroll must be a positive number of dollars, e.g. 1000.');
  }
  var p = Number(prob);
  if (!isFinite(p) || p <= 0 || p >= 1) {
    throw new Error('ParlayAPI: win probability must be between 0 and 1. For 55% enter 0.55.');
  }
  var o = parlayOddsParam_(odds);
  var f = (fraction === null || fraction === undefined || fraction === '') ? 0.25 : Number(fraction);
  if (!isFinite(f) || f <= 0 || f > 1) {
    throw new Error('ParlayAPI: fraction must be between 0 and 1 (0.25 = quarter Kelly).');
  }

  var r = parlayFetchJson_('/v1/calc/kelly?bankroll=' + encodeURIComponent(bk) +
    '&odds=' + encodeURIComponent(o) +
    '&win_prob=' + encodeURIComponent(p) +
    '&fraction=' + encodeURIComponent(f), false);

  if (!details) return r.kelly_stake_usd;

  return [
    ['Metric', 'Value'],
    ['Recommended stake (USD)', r.kelly_stake_usd],
    ['Kelly multiplier used', r.kelly_fraction_multiplier],
    ['Full Kelly (share of bankroll)', r.kelly_fraction_full],
    ['Implied prob at this price', r.implied_prob],
    ['Your edge vs implied', r.edge_vs_implied],
    ['Expected value of stake (USD)', r.expected_value_usd],
    ['Positive EV?', r.is_plus_ev ? 'Yes' : 'No']
  ];
}

/**
 * Hedge calculator: you already have a bet on, the other side is now
 * available at some price, how much do you put on it and what does
 * that lock in?
 *
 * Uses the keyless ParlayAPI calculator endpoint: free, no key, no credits.
 *
 * @param {number} originalStake Dollars already staked on the original bet.
 * @param {*} originalOdds The price you took, American or decimal.
 * @param {*} hedgeOdds The price now available on the other side.
 * @param {string} target Optional. "equal_profit" (default), "guaranteed_minimum" or "free_roll".
 * @return {Array<Array>} Breakdown table with the hedge stake and locked-in outcomes.
 * @customfunction
 */
function PARLAY_HEDGE(originalStake, originalOdds, hedgeOdds, target) {
  var stake = Number(originalStake);
  if (!isFinite(stake) || stake <= 0) {
    throw new Error('ParlayAPI: original stake must be a positive number of dollars.');
  }
  var o1 = parlayOddsParam_(originalOdds);
  var o2 = parlayOddsParam_(hedgeOdds);
  var t = (target === null || target === undefined || String(target).trim() === '')
    ? 'equal_profit' : String(target).trim().toLowerCase();

  var r = parlayFetchJson_('/v1/calc/hedge?original_stake=' + encodeURIComponent(stake) +
    '&original_odds=' + encodeURIComponent(o1) +
    '&hedge_odds=' + encodeURIComponent(o2) +
    '&target=' + encodeURIComponent(t), false);

  return [
    ['Metric', 'Value'],
    ['Hedge stake (USD)', r.hedge_stake_usd],
    ['Guaranteed profit (USD)', r.guaranteed_profit_usd],
    ['Profit if original bet wins', r.profit_if_original_wins],
    ['Profit if hedge wins', r.profit_if_hedge_wins],
    ['Total staked (USD)', r.total_stake_usd],
    ['True arbitrage?', r.is_arb ? 'Yes' : 'No']
  ];
}

/**
 * Free bet conversion: how to hedge a free bet into guaranteed cash,
 * and what share of the face value you keep.
 *
 * Uses the keyless ParlayAPI calculator endpoint: free, no key, no credits.
 *
 * @param {number} freeBetAmount Face value of the free bet in dollars.
 * @param {*} betOdds The price you would take with the free bet (higher converts better).
 * @param {*} hedgeOdds The price on the other side at a different book.
 * @return {Array<Array>} Breakdown table with the hedge stake, guaranteed cash and conversion rate.
 * @customfunction
 */
function PARLAY_FREEBET(freeBetAmount, betOdds, hedgeOdds) {
  var amt = Number(freeBetAmount);
  if (!isFinite(amt) || amt <= 0) {
    throw new Error('ParlayAPI: free bet amount must be a positive number of dollars.');
  }
  var o1 = parlayOddsParam_(betOdds);
  var o2 = parlayOddsParam_(hedgeOdds);

  var r = parlayFetchJson_('/v1/calc/free-bet?free_bet_usd=' + encodeURIComponent(amt) +
    '&bet_odds=' + encodeURIComponent(o1) +
    '&hedge_odds=' + encodeURIComponent(o2), false);

  return [
    ['Metric', 'Value'],
    ['Hedge stake (USD)', r.hedge_stake_usd],
    ['Guaranteed cash (USD)', r.guaranteed_cash_usd],
    ['Conversion of face value', r.conversion_pct / 100],
    ['Profit if free bet wins', r.profit_if_free_bet_wins],
    ['Profit if hedge wins', r.profit_if_hedge_wins]
  ];
}

/**
 * Shows whether the sheet is in demo mode or live mode.
 *
 * @return {string} A one-line status message.
 * @customfunction
 */
function PARLAY_STATUS() {
  if (parlayGetKey_()) {
    return 'LIVE mode selected. Saved key unchecked by this cell. Use Test connection and check credits. PARLAY_ODDS and PARLAY_BEST_LINE request account data. PARLAY_NBA_PREVIEW uses the public NBA sample. ' +
      'Calculator functions stay keyless and free. Kit v' + PARLAY_VERSION_ + '.';
  }
  return 'DEMO mode: no API key set. PARLAY_ODDS and PARLAY_BEST_LINE use fictional sandbox data. PARLAY_NBA_PREVIEW uses the public NBA sample. ' +
    'Get a free key at parlay-api.com (1,000 credits a month, no card) and add it via the ParlayAPI menu. ' +
    'Kit v' + PARLAY_VERSION_ + '.';
}

/* ================================================================
 * Menu: key setup, connection test, refresh
 * The API key lives in Script Properties, never in a cell.
 * ================================================================ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('ParlayAPI')
    .addItem('Set API key...', 'parlayMenuSetKey')
    .addItem('Test connection and check credits', 'parlayMenuTestConnection')
    .addItem('Refresh now', 'parlayMenuRefreshNow')
    .addItem('Clear API key', 'parlayMenuClearKey')
    .addItem('Help', 'parlayMenuHelp')
    .addToUi();
}

function parlayMenuSetKey() {
  var ui = SpreadsheetApp.getUi();
  var resp = ui.prompt('ParlayAPI key',
    'Using PARLAY_BEST_LINE? With a key, leaving the sport blank searches NFL, NBA, MLB and NHL only ' +
    '(up to four fresh requests per lookup). For Premier League or tennis, cancel and specify the sport first. ' +
    'Example: =PARLAY_BEST_LINE("Arsenal","epl")\n\n' +
    'Only use a private sheet. Editors can read this key. ' +
    'Paste your API key from parlay-api.com. It is stored in this script\'s ' +
    'Script Properties, never in a cell. Free tier: 1,000 credits a month, no card required.',
    ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var key = String(resp.getResponseText() || '').trim();
  if (!key) {
    ui.alert('ParlayAPI', 'No key entered. Nothing was changed.', ui.ButtonSet.OK);
    return;
  }
  PropertiesService.getScriptProperties().setProperty(PARLAY_KEY_PROP_, key);
  parlayBumpCacheGen_();
  ui.alert('ParlayAPI', 'Key saved. Use Test connection and check credits before requesting account odds. ' +
    'Recalculating account boards may use credits.', ui.ButtonSet.OK);
}

function parlayMenuClearKey() {
  PropertiesService.getScriptProperties().deleteProperty(PARLAY_KEY_PROP_);
  parlayBumpCacheGen_();
  SpreadsheetApp.getUi().alert('ParlayAPI',
    'Key removed. Odds functions are back on demo (sandbox) data.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// Only the explicit menu action may read usage. The reply also contains
// profile fields. Keep it out of CacheService, cells, errors and logs.
function parlayCheckUsage_(key) {
  var unknown = 'Could not verify account usage. Check your dashboard at ' + PARLAY_BASE_ + '/dashboard.';
  try {
    var response = UrlFetchApp.fetch(PARLAY_BASE_ + '/v1/usage', {
      headers: {'X-API-Key': key},
      muteHttpExceptions: true,
      followRedirects: false
    });
    var status = response.getResponseCode();
    if (status === 401) return 'HTTP 401. Key rejected. Use Set API key to enter a valid key.';
    if (status === 429) return 'HTTP 429. Wait for the rate limit to reset before checking again.';
    if (status === 402 || status === 403) {
      return parlayRefusal_(status, response.getContentText(), true);
    }
    if (status !== 200) return 'HTTP ' + status + '. ' + unknown;

    var usage = JSON.parse(response.getContentText());
    var left = usage && usage.credits_remaining;
    if (!usage || !Number.isSafeInteger(left) || left < 0) return unknown;
    var message = 'Key accepted. ' + left + (left === 1 ? ' credit' : ' credits') + ' remaining.';
    var end = usage.period_end;
    if (typeof end === 'string' && /^\d{4}-\d\d-\d\dT00:00:00(?:Z|\+00:00)$/.test(end)
        && isFinite(Date.parse(end)) && new Date(end).toISOString().slice(0, 10) === end.slice(0, 10)) {
      message += ' Current period ends ' + end.slice(0, 10) + ' at 00:00 UTC.';
    }
    if (left > 0) {
      message += '\n\nFor one US sport, budget 1 credit per fresh moneyline board or 3 for moneyline, spreads and totals together. ' +
        'That allows up to ' + Math.floor(left / 3) + ' complete three-board checks before other usage or retries.' +
        '\nEstimate your schedule at ' + PARLAY_BASE_ + '/cost';
    } else {
      message += '\n\nPause paid requests until credits reset or review your plan at ' + PARLAY_BASE_ + '/dashboard/billing';
    }
    return message;
  } catch (ignored) {
    return unknown;
  }
}

function parlayMenuTestConnection() {
  var ui = SpreadsheetApp.getUi();
  var msg;
  try {
    var key = parlayGetKey_();
    if (key) {
      msg = parlayCheckUsage_(key);
    } else {
      parlayFetchJson_('/v1/sandbox/sports', false);
      msg = 'No key set: demo mode is reachable and working. ' +
        'Use "Set API key..." to switch odds functions to live data.';
    }
  } catch (e) {
    msg = 'Problem: ' + e.message + '\n\nSee TROUBLESHOOTING.md in the project repo.';
  }
  ui.alert('ParlayAPI connection test', msg, ui.ButtonSet.OK);
}

/**
 * Invalidates the response cache and writes a fresh timestamp into
 * ParlaySettings!B1. Any formula whose optional refresh argument points
 * at that cell recalculates immediately with fresh data.
 */
function parlayMenuRefreshNow() {
  parlayBumpCacheGen_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(PARLAY_SETTINGS_SHEET_);
  if (!sheet) {
    sheet = ss.insertSheet(PARLAY_SETTINGS_SHEET_);
    sheet.getRange('A1').setValue('Last refresh (point the optional refresh argument of PARLAY_ functions at cell B1)');
  }
  sheet.getRange('B1').setValue(new Date());
  ss.toast('Cache cleared. Formulas pointing at ' + PARLAY_SETTINGS_SHEET_ + '!B1 are recalculating.', 'ParlayAPI', 5);
}

function parlayMenuHelp() {
  SpreadsheetApp.getUi().alert('ParlayAPI for Sheets v' + PARLAY_VERSION_,
    'Try these in any cell:\n\n' +
    '=PARLAY_NBA_PREVIEW()\n' +
    '=PARLAY_ARCHIVE_COVERAGE("table_tennis")\n' +
    '=PARLAY_ODDS("nba", "moneyline")\n' +
    '=PARLAY_BEST_LINE("Lakers", "nba")\n' +
    '=PARLAY_DEVIG(-108, -112)\n' +
    '=PARLAY_DEVIG(410, 330, -165)  Home / Draw / Away\n' +
    '=PARLAY_KELLY(1000, -110, 0.55)\n' +
    '=PARLAY_STATUS()\n\n' +
    'Docs and template: github.com/JacobiusMakes/parlayapi-sheets\n' +
    'API docs: parlay-api.com/docs',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/** Bump the cache generation so every cached response is orphaned. */
function parlayBumpCacheGen_() {
  try {
    var props = PropertiesService.getScriptProperties();
    var gen = Number(props.getProperty(PARLAY_GEN_PROP_) || '0');
    props.setProperty(PARLAY_GEN_PROP_, String(gen + 1));
  } catch (e) { /* cache just stays warm for up to 60 seconds */ }
}
