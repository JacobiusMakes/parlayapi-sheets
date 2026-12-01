/* ParlayAPI team. MIT. All practice data is fictional. */

function practiceFixture_() {
  return [{id: 'synthetic-event-1', sport_key: 'baseball_mlb',
    commence_time: '2030-01-01T18:00:00Z', home_team: 'Synthetic Home',
    away_team: 'Synthetic Away', bookmakers: [{key: 'synthetic_book',
      last_update: '2030-01-01T17:00:00Z', markets: [{key: 'h2h', outcomes: [
        {name: 'Synthetic Home', price: 2.1}, {name: 'Synthetic Away', price: null}
      ]}]}]}];
}

/**
 * Show how an invented odds response becomes spreadsheet rows.
 * @param {string} scenario A fixture name: partial, no_book or no_events.
 * @return {Array<Array<string|number>>} Counts, selections, prices and source clocks.
 * @customfunction
 */
function PARLAY_IMPORT_PRACTICE(scenario) {
  const events = practiceFixture_();
  const choice = scenario === undefined || scenario === '' ? 'partial' : scenario;
  if (choice === 'no_book') {
    events[0].bookmakers = [];
  } else if (choice === 'no_events') {
    events.length = 0;
  } else if (choice !== 'partial') {
    throw new Error('Choose partial, no_book or no_events.');
  }

  const quotes = [];
  for (const event of events) {
    for (const book of event.bookmakers) {
      for (const market of book.markets) {
        for (const outcome of market.outcomes) {
          const hasPrice = typeof outcome.price === 'number' && Number.isFinite(outcome.price);
          quotes.push([outcome.name, hasPrice ? outcome.price : '',
            hasPrice ? 'reported' : 'missing', book.last_update || '', market.last_update || '']);
        }
      }
    }
  }

  const fields = ['Events', 'Outcomes', 'Selection', 'Decimal price', 'Price state',
    'Book timestamp (UTC)', 'Market timestamp (UTC)'];
  if (quotes.length === 0) return [fields, [events.length, 0, '', '', '', '', '']];
  return [fields, ...quotes.map(quote => [events.length, quotes.length, ...quote])];
}
