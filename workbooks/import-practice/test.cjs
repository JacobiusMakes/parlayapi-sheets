'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const source = fs.readFileSync(path.join(__dirname, 'Practice.gs'), 'utf8');
const scope = vm.createContext({});
vm.runInContext(source, scope);
const run = (...args) => JSON.parse(JSON.stringify(scope.PARLAY_IMPORT_PRACTICE(...args)));
const partial = [[1, 2, 'Synthetic Home', 2.1, 'reported', '2030-01-01T17:00:00Z', ''],
                 [1, 2, 'Synthetic Away', '', 'missing', '2030-01-01T17:00:00Z', '']];
test('the default and named partial fixture preserve both sides and the missing price', () => {
  assert.deepEqual(run().slice(1), partial);
  assert.deepEqual(run('partial'), run());
  assert.deepEqual(run(''), run());
});
test('an event with no book remains distinct from an empty sport board', () => {
  assert.deepEqual(run('no_book').slice(1), [[1,0,'','','','','']]);
  assert.deepEqual(run('no_events').slice(1), [[0,0,'','','','','']]);
});
test('a scenario is isolated from the next calculation', () => {
  run('no_events'); run('no_book');
  assert.deepEqual(run().slice(1), partial);
});
test('a mistyped or non-scalar fixture selector reports the allowed names', () => {
  for (const arg of ['no_bok', 3, [['partial']]]) {
    assert.throws(()=>run(arg), /Choose partial, no_book or no_events/);
  }
});
test('each output row lines up with the seven published fields', () => {
  for (const scenario of ['partial','no_book','no_events']) {
    const data = run(scenario);
    assert.deepEqual(data[0], ['Events','Outcomes','Selection','Decimal price','Price state','Book timestamp (UTC)','Market timestamp (UTC)']);
    assert.ok(data.every(row=>row.length===7));
  }
});
