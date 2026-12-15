'use strict';
const assert = require('node:assert/strict');
const { estimate, csv } = require('../nba-props-budget/plan');
const defaults = { credits: 1000, nights: 10, hours: 3, pages: 1, gap: 5 };
const sample = estimate(defaults);
assert.equal(sample.even.total, 1080);
assert.equal(sample.even.balance, -80);
assert.equal(sample.late.total, 780);
assert.equal(sample.late.balance, 220);
assert.equal(sample.fit, 6);
assert.equal(estimate({...defaults, gap: sample.fit}).even.total, 900);
assert.deepEqual(sample.late.offsets.slice(-16), [30,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1]);
assert.equal(estimate({...defaults, credits: 0}).fit, null);
assert.equal(estimate({...defaults, pages: 2}).late.total, 1560);
assert.equal(estimate({...defaults, hours: 6, nights: 1, gap: 1}).even.total, 1080);
assert.equal(estimate({...defaults, hours: 1, gap: 7}).even.offsets.at(-1), 4);
for (const [name,invalid] of Object.entries({
  nights:[0,32], hours:[0,7], pages:[0,101], gap:[0,361], credits:[-1,10000001]
})) {
  for (const v of [...invalid,1.4,NaN,Infinity,null,true,'1','',undefined]) {
    assert.throws(() => estimate({...defaults,[name]:v}),RangeError);
  }
}
assert.throws(() => csv(defaults,'=OTHER()'),RangeError);
let trials = 0;
for (const hours of [1,2,3,4,5,6]) {
  for (const pages of [1,2,3,100]) {
    for (const nights of [1,10,31]) {
      const min = pages * nights * 3;
      for (const credits of [0,min-1,min,min+1,1000,10000000]) {
        const opts = {...defaults, hours, pages, nights, credits};
        const p = estimate(opts);
        if (credits < min) assert.equal(p.fit,null);
        else {
          assert.ok(p.fit>=1 && p.fit<=360);
          assert.ok(estimate({...opts, gap:p.fit}).even.balance>=0);
          if (p.fit>1) assert.ok(estimate({...opts, gap:p.fit-1}).even.balance<0);
        }
        for (const mode of ['even','late']) {
          const plan = p[mode];
          const checks = mode==='even' ? Math.ceil(hours*60/opts.gap) : (hours*4-1)+15;
          assert.equal(plan.offsets.length,checks);
          assert.equal(plan.total,checks*min);
          assert.equal(plan.balance,credits-plan.total);
          assert.equal(plan.offsets[0],hours*60);
          assert.ok(plan.offsets.every((n,i,a) => n>0 && (!i || n<a[i-1])));
          const lines = csv(opts, mode).trimEnd().split('\r\n');
          assert.equal(lines.length,checks+1);
          assert.equal(lines[0].split(',').length,8);
          for (const [i,line] of lines.slice(1).entries()) {
            assert.deepEqual(line.split(','),[mode,i+1,plan.offsets[i],pages,pages*3,(i+1)*pages*3,'',''].map(String));
          }
        }
        trials++;
      }
    }
  }
}
console.log(trials + ' workload cases passed, both CSV exports checked.');

const { eventCost } = require('../nba-props-budget/plan');
const singleGame = {balance:1000, games:8, markets:4, regions:2, passes:16};
assert.deepEqual(eventCost(singleGame), {perGame:8, lap:64, total:1024, fit:15, left:-24, single:128});
let eventCases = 0;
for (const balance of [0, 1, 63, 64, 65, 1000, 10000000]) {
  for (const games of [1, 8, 1000]) {
    for (const markets of [1, 4, 100]) {
      for (const regions of [1, 2, 50]) {
        for (const passes of [1, 16, 10000]) {
          const cost = eventCost({balance, games, markets, regions, passes});
          assert.equal(cost.lap, games * markets * regions);
          assert.equal(cost.total, cost.lap * passes);
          assert.equal(cost.left, balance - cost.total);
          assert.equal(cost.single, games * passes);
          assert.equal(cost.perGame, markets * regions);
          assert.ok(cost.lap * cost.fit <= balance && cost.lap * (cost.fit + 1) > balance);
          assert.ok(Number.isSafeInteger(cost.total));
          eventCases++;
        }
      }
    }
  }
}
for (const field of Object.keys(singleGame)) {
  for (const bad of [null, undefined, NaN, true, 1.1, -1, '1', Infinity, 10000001]) {
    assert.throws(() => eventCost({...singleGame, [field]:bad}), RangeError);
  }
  if (field !== 'balance') assert.throws(() => eventCost({...singleGame, [field]:0}), RangeError);
}
console.log(eventCases + ' single-event budgets passed');

{
  const {dailyPlan, dailyCsv} = require('../nba-props-budget/plan');
  const example = {balance:1000, games:8, markets:4, regions:2, passes:16};
  assert.deepEqual(dailyPlan(example, 7, 0), {
    days:7, reserve:0, lap:64, passes:2, daily:128, spend:896, left:104
  });
  let count = 0;
  for (const balance of [0,1,63,64,127,128,447,448,895,896,1000,10000000]) {
    for (const days of [1,2,7,31]) {
      for (const reserve of new Set([0,Math.floor(balance / 2),balance])) {
        for (const passes of [1,16,10000]) {
          for (const shape of [[1,1,1],[8,4,2],[1000,100,50]]) {
            const [games,markets,regions] = shape;
            const input = {games,markets,regions,balance,passes};
            const schedule = dailyPlan(input,days,reserve);
            const lap = games*markets*regions;
            assert.equal(schedule.daily, schedule.passes*lap);
            assert.equal(schedule.spend, schedule.daily*days);
            assert.equal(schedule.left, balance - schedule.spend);
            assert(schedule.left >= reserve && schedule.passes <= passes);
            assert(schedule.passes === passes || schedule.left < reserve + lap*days);
            if (!schedule.passes) assert.throws(() => dailyCsv(input,days,reserve),RangeError);
            else {
              const lines = dailyCsv(input,days,reserve).trim().split('\r\n');
              assert.equal(lines.length,days+1);
              for (let d=1; d<=days; d++) assert.deepEqual(lines[d].split(',').map(Number),
                [d,games,markets,regions,schedule.passes,lap,schedule.daily,balance-d*schedule.daily,reserve]);
            }
            count++;
          }
        }
      }
    }
  }
  for (const bad of [NaN, Infinity, -1, 1.5, '3', null, undefined, 1001]) {
    assert.throws(() => dailyPlan(example,bad,0),RangeError);
    assert.throws(() => dailyCsv(example,7,bad),RangeError);
  }
  for (const bad of [0,32]) assert.throws(() => dailyPlan(example,bad,0),RangeError);
  console.log(count+' daily plans and CSV limits passed');
}
