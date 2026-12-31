// node test/nba-prop-movement.js • local examples only
'use strict';
const assert=require('node:assert/strict');
const {example,compare,csv}=require('../nba-prop-movement/match.js');
const [[first],[later,other]]=example().map(s=>JSON.parse(s));
const raw=JSON.stringify;
const from=(a,b)=>compare(raw(a),raw(b));
let checks=0;
function equal(a,b) {assert.deepEqual(a,b);checks++;}
function rejects(f) {assert.throws(f);checks++;}
const baseline=compare(...example());
equal(baseline.pairs.map(x=>[x.side,x.earlier,x.later,x.changed]),
      [['over',-105,-120,true],['under',-115,-115,false]]);
equal([baseline.changed,baseline.firstAvailable,baseline.laterAvailable],[1,2,4]);
equal(from([],[]).pairs,[]);
equal(from([first],[other]).pairs,[]);
equal(from([first],[first]).changed,0);
equal(from([later],[first]).pairs,[]);
equal(from([first,first],[later]).pairs,[]);
equal(from([first],[later,{...later,suspended:true}]).pairs,[]);
equal(from([first],[other,later]).pairs,baseline.pairs);
for(const delta of [{line:23},{line:22.1},{line:-.5},{line:1000},{line:null},{line:'22.5'},
 {market:'x',period:'Q1'},{canonical_event_id:'other'},{home_team:'other'},{away_team:'other'},
 {player:'ari vale'},{game_date:'2026-12-17'},{bookmaker:'draftkings'},
 {suspended:true},{is_suspended:1},{is_dfs_flat_payout:true},{dfs_normalized:'yes'},
 ...[null,0,'2026-02-29T15:00:00Z','2026-12-18T16:00:00','2026-12-18','2026-12-18T24:00:00Z',
 '2026-12-18T16:01:00+24:00','2026-12-18T16:00:60Z','2026-12-16T15:00:00Z'].map(last_update=>({last_update}))]){
  equal(from([first],[{...later,...delta}]).pairs,[]);
}
for(const over_price of [null,'-120',1,0,99,-99,true,-120.5,1e9]){
 const r=from([first],[{...later,over_price}]);
 equal(r.pairs.map(p=>p.side),['under']);
}
for(const delta of [{over_sid:null},{over_sid:'example-B'},{over_sid:''},{over_sid:12},{last_update:first.last_update},{last_update:'2026-12-17T10:00:00-05:00'}]){
 equal(from([first],[{...later,...delta}]).pairs.map(p=>p.side),['under']);
}
equal(from([first],[{...later,under_sid:'present'}]).pairs.map(p=>p.side),['over']);
equal(from([first],[{...later,last_update:'2026-12-17T16:00:00.000001+01:00'}]).changed,1);
equal(from([{...first,over_sid:null}],[{...later,over_sid:null}]).changed,1);
for (const val of [null,1,'text',{},[{}],[null],...[
 {sport_key:'baseball_mlb'},{market_key:'points'},{bookmaker:'other'},
 {game_date:'2026-13-45'},{home_team:''},{player:' '},{under_price:undefined},
 {canonical_event_id:42}].map(x=>[{...first,...x}])]) rejects(()=>from([first],val));
for(const bad of ['[','[NaN]','{"rows":[]}',raw([first]).replace('"-missing-"','').replace('"line":','"l\\u0069ne":23,"line":'),
   ' '.repeat(2000001)+'[]',raw(Array(2001).fill(first))]) rejects(()=>compare(bad,'[]'));
rejects(()=>csv({pairs:[]},false));
for(const prefix of ['=',' =','@','-','+','＝','＋','－','＠']){
 const name=prefix+'SUM(1,2)"';
 const result=from([{...first,player:name}],[{...later,player:name}]);
 equal(csv(result,false).includes('"\''+name.replace(/"/g,'""')+'"'),true);
}
equal(csv(baseline,true).split('\r\n').length,4);
equal(csv(baseline,true).includes('fictional example'),true);
equal(csv(baseline,false).includes('example-A'),false);
equal(csv(baseline,false).includes('23.5'),false);
for(const bookmaker of ['draftkings','fanduel']) for(const line of [0,0.5,22,22.5,999])
 for (const over_price of [100,-100,-120,101,200,-105]) for (const under_price of [null,-115,115]){
   const r=from([{...first,bookmaker,line}],[{...later,bookmaker,line,over_price,under_price}]);
   equal(r.pairs.length,under_price===null?1:2);
   equal(r.changed,Number(over_price!==first.over_price)+Number(under_price===115));
 }
console.log(checks+' NBA comparison checks passed');

const {stakeLabel}=require('../nba-prop-movement/match.js');
for(const [odds,target,want] of [
 [-105,100,'$105.00'],[-120,50,'$60.00'],[-115,10,'$11.50'],[125,50,'$40.00'],
 [110,100,'$90.91'],[100,100,'$100.00'],[-100,10,'$10.00'],[320,10,'$3.13'],
 [100000000,100,'under $0.01'],[-100000000,100,'$100000000.00']
]) equal(stakeLabel(odds,target),want);
for (const p of [99,-99,0,100.5,'110',null,NaN,Infinity,100000001]) rejects(()=>stakeLabel(p,100));
for (const t of [0,-10,25,'50',NaN,Infinity]) rejects(()=>stakeLabel(110,t));
console.log('25 fixed-profit checks passed');

// Normalize only true even money, preserve the original quotes for export.
for (const [start,end] of [[100,-100],[-100,100]]) {
  for (const side of ['over','under']) {
    for (const [time,advanced] of [
      ['2026-12-17T10:00:00-05:00',false],['2026-12-17T15:00:00.000001Z',true]
    ]) {
      const one = {...first,over_price:null,under_price:null,[side+'_price']:start};
      const two = {...one,last_update:time,[side+'_price']:end};
      const result=from([one],[two]);
      equal(result.pairs.length,1);
      equal(result.changed,0);
      equal(result.pairs[0].advanced,advanced);
      equal(csv(result,false).includes(','+start+','+end+',"same",'),true);
      equal(from([two],[one]).pairs.length,advanced?0:1);
      for (const price of [-101,101]) {
        const other=from([one],[{...two,[side+'_price']:price}]);
        equal(other.changed,advanced?1:0);
        equal(other.pairs.length,advanced?1:0);
      }
    }
  }
}
equal(baseline.pairs.map(p=>p.advanced),[true,true]);
equal(from([first],[first]).pairs.map(p=>p.advanced),[false,false]);
console.log('Even-money and timestamp cases passed, '+checks+' total checks');

// A separate market can quote the same number. Never carry a price across keys.
const alt = {...first,market_key:'player_points_alternate',under_price:null};
const follow = {...alt,over_price:130,last_update:later.last_update};
const tagged = (row,time)=>({...row,last_update_type:'collector_observation',last_observed:time});
const stamp='2026-12-18T17:00:00.123456Z';
const mixed=from([first,alt],[later,tagged(follow,stamp)]);
equal(mixed.pairs.map(p=>p.market),['player_points','player_points_alternate','player_points']);
equal(from([first],[follow]).pairs,[]);
equal(from([alt],[later]).pairs,[]);
equal(from([alt],[follow,follow]).pairs,[]);
equal(from([alt],[{...follow,line:23.5}]).pairs,[]);
equal(from([alt],[{...follow,over_sid:'new'}]).pairs,[]);
equal(from([alt],[{...follow,bookmaker:'draftkings'}]).pairs,[]);
equal(csv(mixed,false).includes('"player_points_alternate"'),true);
equal(csv(mixed,false).split('\r\n')[0].split(',').length,16);
const extended=csv(mixed,false,true).split('\r\n');
equal(extended[0].split(',').slice(16),['earlier_last_observed','later_last_observed']);
equal(extended[2].endsWith(',,"'+stamp+'"'),true);
equal(extended[3].endsWith(',,'),true);
for(const row of [follow,{...follow,last_observed:stamp},tagged(follow,'2026-02-29T12:00:00Z'),
    tagged(follow,'=1+1'),tagged(follow,'2026-12-17T10:00:00Z'),{...tagged(follow,stamp),last_update_type:'other'}]){
  const result=from([alt],[row]);
  equal(result.pairs.length,1);
  equal(result.pairs[0].observedLater,null);
  equal(csv(result,false,true).split('\r\n')[1].endsWith(',,'),true);
}
const repeat=from([tagged(alt,first.last_update)],[tagged(alt,stamp)]);
equal(repeat.changed,0);
equal(repeat.pairs[0].advanced,false);
equal(repeat.pairs[0].observedLater,stamp);
equal(repeat.pairs[0].observedFirst,first.last_update);
equal(require('../nba-prop-movement/match.js').inspectFirst(raw([tagged(alt,stamp)]))[0].observed,stamp);
console.log('Alternate markets and observation clocks passed, '+checks+' total checks');
