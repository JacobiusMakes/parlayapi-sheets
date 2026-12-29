'use strict';
const assert = require('node:assert/strict');
const {estimate,monthly} = require('../nba-props-budget/plan');
const base = {credits:1000, nights:10, hours:3, pages:1, gap:5};
const tiers=[['Free',1000,0],['Starter',20000,5],['Pro',100000,20],['Business',1000000,40],['Enterprise',5000000,100],['Scale',50000000,200]];
const home='https://www.google.com/';
let count=0;
function result(n,mode,ref,prefix) {
  const rate = monthly(n, mode, ref);
  const row=tiers.find(([name,cap])=>cap>=n);
  count++;
  if (!row) {assert.equal(rate,null);return;}
  const [name,allowance,usd]=row;
  const tier=name.toLowerCase();
  const {url,...details}=rate;
  assert.deepEqual(details, {name,allowance,usd,spare:allowance-n});
  if (!usd) {assert.equal(url, null);return;}
  const uri=new URL(url);
  assert.equal(uri.origin+uri.pathname,'https://parlay-api.com/signup');
  assert.equal(uri.hash,'');
  assert.equal([...uri.searchParams].length,6);
  assert.deepEqual(Object.fromEntries(uri.searchParams), {
    tier,billing_interval:'month',utm_source:'github_pages',utm_medium:'spreadsheet_tool',
    utm_campaign:'nba_props_budget',utm_content:prefix+mode+'_monthly_'+tier});
  assert.ok(!uri.href.includes('sensitive'));
}
for(const mode of ['even','late']){
  for(const [,cap] of tiers){
    for(const n of [cap-1,cap,cap+1]){
      for(const ref of [home,home+'search?q=sensitive',home+'?q=sensitive'])
        result(n,mode,ref,'gref_');
      for(const ref of ['',null, 'sensitive','https://www.google.com.evil.example/',home+'maps','https://a@www.google.com/', 'http://www.google.com/', 'https://example.com/'])
        result(n,mode,ref,'');
    }
  }
}
for (const bad of [0,-1,0.5,NaN,'500',null,Number.MAX_SAFE_INTEGER+1]) {
  assert.throws(()=>monthly(bad,'late',''), RangeError);
}
assert.throws(()=>monthly(12000,'1',''),RangeError);
for (const nights of [1,10,24,31]) for (const hours of [1,3,5,6]) for (const pages of [1,2,5,10,100]) for(const gap of [1,3,5,17,45,360]){
  const inputs={...base,nights,hours,pages,gap};
  const s=estimate(inputs);
  for(const mode of ['even','late']) {
    const n=nights*pages*3*(mode==='even'?Math.ceil(60*hours/gap):4*hours+14);
    assert.equal(s[mode].total,n);
    result(n,mode,'','');
    assert.equal(estimate({...inputs,credits:0})[mode].total,n);
  }
}
console.log(count+' plan fits and labels passed');

// The current balance limits today's pace. A fresh plan is priced from the
// intended workload across the chosen days, even if no pass fits today.
const {eventMonth} = require('../nba-props-budget/plan');
const example={balance:1000,games:8,markets:4,regions:2,passes:16};
let cases=0;
function verifyEvent(plan,days,reserve,referrer,source) {
  const {usage,total,rate}=eventMonth(plan,days,reserve,referrer);
  const requested=plan.games*plan.passes*plan.markets*plan.regions*days;
  assert.equal(usage,requested);
  assert.equal(total,requested+reserve);
  const row=tiers.find(t=>t[1]>=total);
  cases++;
  if (!row) return assert.equal(rate,null);
  const [name,cap,usd]=row;
  assert.equal(rate.name,name);
  assert.equal(rate.spare,cap-total);
  assert.equal(rate.usd,usd);
  const link=new URL(rate.url);
  assert.equal(link.origin+link.pathname,'https://parlay-api.com/signup');
  assert.equal(link.hash,'');
  const tier=name.toLowerCase();
  assert.deepEqual(Object.fromEntries(link.searchParams),{
    ...(usd ? {tier,billing_interval:'month'} : {}),
    utm_source:'github_pages',utm_medium:'spreadsheet_tool',utm_campaign:'single_event_budget',
    utm_content:source+(reserve>plan.balance?'fresh_':'requested_')+tier
  });
}
for (const days of [1,7,20,31]) for (const balance of [0,1000,10000000]) {
  for (const reserve of [0,Math.floor(balance/2),balance]) {
    for (const markets of [1,4,100]) for (const regions of [1,2,50]) {
      for(const passes of [1,16,10000]) {
        for (const [referrer,prefix] of [[home+'search?q=private','gref_'],['',''],[home+'maps',''],['https://www.google.com.invalid/','']]) {
          verifyEvent({...example,balance,markets,regions,passes},days,reserve,referrer,prefix);
        }
      }
    }
  }
}
for (const [,cap] of tiers) {
  const games=cap>10000000 ? 1000 : 1;
  const markets=games===1000 ? 5 : 1;
  const passes=cap/(markets*games)>10000 ? 10000 : cap/(markets*games);
  const plan={...example,games,markets,passes,regions:1,balance:10000000};
  for (const delta of [-1,0,1]) {
    const adjust={...plan,passes:passes-1};
    verifyEvent(adjust,1,cap-(passes-1)*games*markets+delta,'','');
  }
}
assert.equal(eventMonth(example,7,0,'').total,7168);
assert.equal(eventMonth({...example,markets:1,regions:1},7,0,'').rate.name,'Free');
assert.throws(()=>eventMonth(example,0,0,''),RangeError);
// A monthly plan can fund a reserve that today's balance cannot cover.
const {dailyCsv,dailyPlan} = require('../nba-props-budget/plan');
for (const balance of [0,80,104,1000]) {
  const plan = {...example,balance};
  verifyEvent(plan,7,104,home,'gref_');
  verifyEvent(plan,7,1001,'','');
  assert.equal(eventMonth(plan,7,104,'').total,7272);
  assert.throws(()=>dailyCsv(plan,7,1001),RangeError);
  assert.throws(()=>dailyPlan(plan,7,1001),RangeError);
}
for (const bad of [-1,0.5,10000001,Infinity,NaN,undefined,'0',null]) {
  assert.throws(()=>eventMonth(example,7,bad,''),RangeError);
}
assert.throws(()=>eventMonth({...example,games:0},7,0,''),RangeError);
console.log(cases+' event schedule and signup checks passed');
