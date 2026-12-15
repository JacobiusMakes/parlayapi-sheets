'use strict';
const assert=require('node:assert/strict');
const {example,inspectFirst,compare,calendarFile}=require('../nba-prop-movement/match.js');
const [demo,other]=example();
const [p]=JSON.parse(demo);
const raw=JSON.stringify;
assert.equal(inspectFirst(demo).length,2);
assert.equal(inspectFirst(other).length,4);
assert.deepEqual(inspectFirst(demo).map(x=>[x.player,x.side,x.price]),[['Ari Vale','over',-105],['Ari Vale','under',-115]]);
assert.deepEqual(inspectFirst('[]'),[]);
for(const input of ['{}','[null]',demo.replace('"line":','"line":23,"line":'),raw([{...p,sport_key:'football'}]),raw(Array(2001).fill(p))]) {
  assert.throws(()=>inspectFirst(input));
}
const failures=[{suspended:true},{is_suspended:true},{dfs_normalized:true},{is_dfs_flat_payout:true},
  {period:'Q1'},{last_update:'2026-02-29T01:01:00Z'},{last_update:'2026-02-28T01:01:00'},{line:1.25}];
for(const change of failures) assert.deepEqual(inspectFirst(raw([{...p,...change}])),[]);
assert.deepEqual(inspectFirst(raw([p,p])),[]);
let count=0;
for (const over_price of [null,0,-99,100,-170,-120.5]) for (const under_price of [null,101,99,-150])
 for (const bookmaker of ['draftkings','fanduel']) for (const over_sid of [null,'',23,'abc']) {
   const input=raw([{...p,bookmaker,over_price,under_price,over_sid}]);
   const one=inspectFirst(input);
   const result=compare(input,input);
   assert.deepEqual(result.pairs.map(x=>[x.book,x.side,x.earlier]),one.map(x=>[x.book,x.side,x.price]));
   assert.equal(result.firstAvailable,one.length);
   count++;
 }
const now=Date.UTC(2026,11,18,12,23,59,83), start=Date.UTC(2026,11,19,3,21), nonce='abcdef09'.repeat(4);
const cal=calendarFile(start,now,nonce);
assert(cal.endsWith('END:VCALENDAR\r\n'));
for(const line of cal.split('\r\n')) assert(Buffer.byteLength(line)<=75 && !/[\n\r]/.test(line),line);
assert(cal.includes('DTSTAMP:20261218T122359Z\r\n'));
assert(cal.includes('DTSTART:20261219T032100Z\r\n'));
assert(cal.replace(/\r\n /g,'').includes('\\nhttps://jacobiusmakes.github.io/parlayapi-sheets/nba-prop-movement/#compare'));
for (const value of ['Ari Vale','example-A','@fanduel','-105','Stars','Moons','ATTENDEE','ORGANIZER','RRULE']) assert(!cal.includes(value));
for (const bad of [now,now-1,NaN,Infinity,start+1]) assert.throws(()=>calendarFile(bad,now,nonce));
for (const bad of [null,'',nonce+'\r\nURL:https://invalid.example']) assert.throws(()=>calendarFile(start,now,bad));
console.log(count+' first-file parity cases passed, plus rejection and calendar tests');
