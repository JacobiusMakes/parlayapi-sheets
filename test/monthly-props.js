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
