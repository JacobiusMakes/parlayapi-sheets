// The comparison sheet is a projection of one response. A missing pair stays blank.
(function () {
  'use strict';
  const cleanText = s => typeof s === 'string' && s && s === s.trim() &&
    !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(s) && !/^["'=+@-]/.test(s);
  const validPrice = n => Number.isSafeInteger(n) && Math.abs(n) >= 100 && Math.abs(n) <= 5000;
  function eligible(row) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    if (['period','period_key','regulation','settlement_type','scope','overtime','market_type',
         'market_scope','line','point','handicap','player'].some(k => row[k] != null)) return false;
    if (['regulation_only','draw_no_bet','is_alternate','suspended','is_suspended','withdrawn',
         'cancelled','closed','locked','is_locked','is_closed','removed','inactive','completed',
         'in_play','is_live','live','started','is_started','is_estimate','estimated','synthetic','is_stale','stale','delayed','is_delayed']
        .some(k => row[k])) return false;
    if (['active','available','is_active','is_available','is_open','includes_overtime']
        .some(k => k in row && row[k] !== true)) return false;
    return !('status' in row) || ['open','active','scheduled','upcoming','pregame']
      .includes(String(row.status).toLowerCase());
  }

  // Public preview clocks use UTC. Reject normalized invalid dates and local wall times.
  function utc(value) {
    if (typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(value)) return NaN;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19)
      ? time : NaN;
  }

  function priceGrid(board, at = Date.now()) {
    if (!Number.isFinite(at)) throw Error('Missing comparison time.');
    if (board?.demo !== true || board.sport_key !== 'basketball_nba' ||
        !Array.isArray(board.events) || board.events.length > 5 ||
        board.events_returned !== board.events.length) throw Error('Expected one NBA preview.');
    const ids = new Set(), books = new Set(), games = [];
    for (const game of board.events) {
      if (game?.sport_key !== board.sport_key || !cleanText(game.id) || ids.has(game.id) ||
          !cleanText(game.home_team) || !cleanText(game.away_team) ||
          game.away_team.toLowerCase() === game.home_team.toLowerCase() ||
          !Array.isArray(game.bookmakers)) throw Error('Check the event IDs, teams and league.');
      ids.add(game.id);
      if (!eligible(game) || !(utc(game.commence_time) > at)) continue;
      const teams = [game.away_team, game.home_team];
      const pairs = new Map(), counts = new Map();
      for (const book of game.bookmakers) {
        if (!cleanText(book?.key)) continue;
        const key = book.key.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      for (const book of game.bookmakers) {
        if (!cleanText(book?.key) || !eligible(book) || !Array.isArray(book.markets) ||
            counts.get(book.key.toLowerCase()) !== 1) continue;
        const markets = book.markets.filter(m => m?.key === 'h2h');
        const market = markets[0];
        if (markets.length !== 1 || !eligible(market) || !Array.isArray(market.outcomes) ||
            market.outcomes.length !== 2 || !(utc(market.last_update) <= at)) continue;
        const prices = teams.map(name => market.outcomes.find(o => o?.name === name));
        if (!prices.every(o => eligible(o) && validPrice(o.price))) continue;
        pairs.set(book.key, prices.map(o => o.price));
        books.add(book.key);
      }
      if (pairs.size) games.push({game, teams, pairs});
    }
    if (!books.size) return {table: [], games: 0, books: 0};
    const table = [['Event ID', 'Away', 'Home', 'Team', ...books]];
    for (const {game, teams, pairs} of games) {
      teams.forEach((team, i) => table.push([
        game.id, ...teams, team, ...Array.from(books, key => pairs.get(key)?.[i] ?? '')
      ]));
    }
    return {table, games: games.length, books: books.size};
  }

  function asTsv(table) {
    if (!Array.isArray(table) || !table.length) throw Error('No prices to copy.');
    return table.map(row => {
      if (!Array.isArray(row) || row.length !== table[0].length) throw Error('Invalid sheet.');
      return row.map(cell => {
        if (cell === '' || validPrice(cell) || cleanText(cell)) return String(cell);
        throw Error('Cannot safely paste this cell.');
      }).join('\t');
    }).join('\n');
  }

  if (typeof module === 'object' && module.exports) module.exports = {priceGrid, asTsv};
  else window.ParlaySheet = {priceGrid, asTsv};
}());
