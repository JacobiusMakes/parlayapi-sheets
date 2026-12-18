'use strict';
const assert = require('node:assert/strict');
const {priceGrid: build, asTsv} = require('../price-grid.js');
const at = Date.parse('2026-12-18T11:10:00Z');
const priceGrid = b => build(b, at);

const sport_key = 'basketball_nba';
function book(key, away = 120, home = -130) {
  return {key, markets: [{key: 'h2h', last_update: '2026-12-18T11:00:00Z',
    outcomes: [{name: 'Owls', price: away}, {name: 'Meteors', price: home}]}]};
}
function game(id, ...bookmakers) {
  return {id, sport_key, commence_time: '2026-12-18T11:30:00Z', away_team: 'Owls', home_team: 'Meteors', bookmakers};
}
function board(...events) {
  return {demo: true, sport_key, events_returned: events.length, events};
}

const south = book('south');
const north = book('north', 125, -135);
north.markets[0].outcomes.reverse();
const first = game('event-1', south, north);
const second = game('event-2', book('north', -105, -115));
const expected = [
  ['Event ID', 'Away', 'Home', 'Team', 'south', 'north'],
  ['event-1', 'Owls', 'Meteors', 'Owls', 120, 125],
  ['event-1', 'Owls', 'Meteors', 'Meteors', -130, -135],
  ['event-2', 'Owls', 'Meteors', 'Owls', '', -105],
  ['event-2', 'Owls', 'Meteors', 'Meteors', '', -115]
];
const {table} = priceGrid(board(first, second));
assert.deepEqual(table, expected);
assert.equal(asTsv(table).replace(/\r\n/g, '\n').replace(/\n$/, ''),
  expected.map(row => row.join('\t')).join('\n'));

for (const invalid of [
  board(first, {...second, id: first.id}),
  {...board(first), demo: false},
  {...board(first), sport_key: 'icehockey_nhl'},
  board({...first, sport_key: 'icehockey_nhl'})
]) assert.throws(() => priceGrid(invalid));

// An ambiguous pair is missing for this game only. No averaging or fallback.
const changes = [
  (books, b) => books.push(book(b.key, 150, -160)),
  (books, b, m) => b.markets.push(m),
  (books, b, m, rows) => rows.push({...rows[0], price: 150}),
  (books, b, m, rows) => rows.pop(),
  (books, b) => { b.suspended = true; },
  (books, b, m) => { m.suspended = true; },
  (books, b, m, rows) => { rows[0].suspended = true; },
  (books, b) => { b.in_play = true; },
  (books, b) => { b.status = 'live'; },
  ...[undefined, '2026-02-30T10:00:00Z', '2026-12-18T11:08:00', '2026-12-18T11:11:00Z'].map(clock =>
    (books, b, m) => { m.last_update = clock; }),
  ...[null, '125', 0, 99, -99, 125.5, 1e12].map(price =>
    (books, b, m, rows) => { rows[0].price = price; })
];
for (const change of changes) {
  const b = book('north'), m = b.markets[0], books = [south, b];
  change(books, b, m, m.outcomes);
  const bad = game(first.id, ...books);
  const only = priceGrid(board(bad)).table;
  assert.deepEqual(only, expected.slice(0, 3).map(row => row.slice(0, -1)));
  const both = priceGrid(board(bad, second)).table;
  assert.deepEqual(both, expected.map((row, i) =>
    i === 1 || i === 2 ? [...row.slice(0, -1), ''] : row));
}
assert.ok(priceGrid(board(game('empty'))).table.length <= 1);
for (const clock of [null, undefined, '2026-12-18T10:00:00Z', '2026-12-18T11:10:00Z',
    '2026-12-18T12:00:00', '2026-12-32T12:00:00Z']) {
  const after = priceGrid(board({...first, commence_time: clock}, second));
  assert.equal(after.games, 1);
  assert.equal(after.table[1][0], second.id);
}
assert.equal(priceGrid(board({...first, commence_time:'2026-12-18T11:10:00.010+00:00'})).games,1);
assert.throws(() => build(board(first), NaN));
for (const text of ['=2+2', '+1', '-130', '@name', "'text", '"text', 'a\tb', 'a\nb', 'a\rb', 'a\0b']) {
  assert.throws(() => asTsv(table.map((row, i) => i === 1 ? [row[0], text, ...row.slice(2)] : row)));
}
console.log('Price grid, ' + changes.length + ' ambiguous or invalid pairs and TSV checks passed');
