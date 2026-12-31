/* Compare only the selections present on both saved NBA player-points pages. */
(function (root) {
  'use strict';
  const limit = 2000000;
  const identity = ['canonical_event_id','game_date','home_team','away_team','bookmaker','player','market_key','period'];
  const text = v => typeof v === 'string' && v.trim().length > 0 &&
    v.length <= 300 && !/[\p{C}\p{Zl}\p{Zp}]/u.test(v);
  const requireThat = condition => { if (!condition) throw new Error('Unsupported response'); };

  // Run only after JSON.parse has checked the grammar. Check escaped key aliases too.
  function uniqueKeys(raw) {
    const stack = [];
    for (const token of raw.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]/g)) {
      if (token[0] === '{') stack.push(new Set());
      else if (token[0] === '}') stack.pop();
      else if (token[1]) {
        const key = JSON.parse(token[0].slice(0, -token[1].length));
        const names = stack[stack.length - 1];
        requireThat(!names.has(key));
        names.add(key);
      }
    }
  }
  function validDate(day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return false;
    const ms = Date.parse(day+'T00:00:00Z');
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === day;
  }
  function parse(raw) {
    requireThat(typeof raw === 'string' && new TextEncoder().encode(raw).length <= limit);
    const rows = JSON.parse(raw);
    requireThat(Array.isArray(rows) && rows.length <= 2000);
    uniqueKeys(raw);
    for (const r of rows) {
      requireThat(r && r.sport_key === 'basketball_nba' && ['player_points','player_points_alternate'].includes(r.market_key) &&
        ['fanduel','draftkings'].includes(r.bookmaker) && identity.every(k => text(r[k])) &&
        validDate(r.game_date) && 'over_price' in r && 'under_price' in r);
    }
    return rows;
  }
  function clock(raw) {
    if (!text(raw)) return null;
    const match = /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d{1,6}))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(raw);
    if (!match || !validDate(match[1])) return null;
    const ms = Date.parse(raw.replace(/\.\d+/, ''));
    if (!Number.isFinite(ms)) return null;
    return BigInt(ms)*1000n + BigInt((match[5] || '').padEnd(6,'0'));
  }
  // A later read can confirm the same price. Never use it to time a price change.
  // An older copy timestamp cannot confirm a newer quote.
  function observation(row, update) {
    if (row.last_update_type !== 'collector_observation') return null;
    const seen = clock(row.last_observed);
    return seen !== null && seen >= update ? row.last_observed : null;
  }
  function prices(rows) {
    const counts = new Map(), quotes = new Map();
    for (const r of rows) {
      if (r.period !== 'FULL' || typeof r.line !== 'number' || r.line < 0 || r.line > 999 ||
          !Number.isInteger(r.line * 2)) continue;
      const key = JSON.stringify([...identity.map(k => r[k]),r.line]);
      counts.set(key, (counts.get(key) || 0)+1);
      const tick = clock(r.last_update);
      if (tick === null || r.is_dfs_flat_payout || r.dfs_normalized || r.is_suspended || r.suspended) continue;
      for (const side of ['over','under']) {
        const price = r[side+'_price'], sid = r[side+'_sid'] ?? null;
        if (!Number.isInteger(price) || Math.abs(price) < 100 || Math.abs(price) > 1e8 ||
            (sid !== null && !text(sid))) continue;
        quotes.set(key+side, {key,r,side,tick,price,sid,observed:observation(r,tick)});
      }
    }
    for (const [k,q] of quotes) if (counts.get(q.key) !== 1) quotes.delete(k);
    return quotes;
  }
  // Use the exact same rejection, clock and duplicate rules as the two-page comparison.
  function inspectFirst(raw) {
    return Array.from(prices(parse(raw)).values(), ({r,side,price,observed}) => ({
      market:r.market_key,observed,
      day:r.game_date, event:r.canonical_event_id, away:r.away_team, home:r.home_team,
      book:r.bookmaker, player:r.player, line:r.line, side, price, reported:r.last_update
    }));
  }
  function calendarFile(start,now,nonce) {
    // All body fields are constants. Dates are UTC. No file values enter the calendar.
    requireThat(Number.isSafeInteger(start) && Number.isSafeInteger(now) && start>now &&
      start%60000===0 && now>0 && start<Date.UTC(9999,11,30) &&
      typeof nonce==='string' && /^[a-f0-9]{32}$/.test(nonce));
    const utc = n => new Date(n).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
    return [
      'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ParlayAPI//Snapshot check//EN',
      'BEGIN:VEVENT','UID:'+nonce+'@parlay-api.com','DTSTAMP:'+utc(now),
      'DTSTART:'+utc(start),'DURATION:PT5M','TRANSP:TRANSPARENT',
      'SUMMARY:Compare a second NBA snapshot',
      'DESCRIPTION:Check tipoff and credits first. Reopen your first file.\\n',
      ' https://jacobiusmakes.github.io/parlayapi-sheets/',
      ' nba-prop-movement/#compare',
      'URL:https://jacobiusmakes.github.io/parlayapi-sheets/nba-prop-movement/',
      'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:Check your NBA snapshot',
      'END:VALARM','END:VEVENT','END:VCALENDAR',''
    ].join('\r\n');
  }
  function compare(first,second) {
    const a = prices(parse(first)), b = prices(parse(second)), pairs = [];
    for (const [k,q] of a) {
      const next = b.get(k);
      if (!next || next.sid !== q.sid || next.tick < q.tick) continue;
      // American +100 and -100 both pay one unit per unit staked.
      const even = Math.abs(q.price) === 100 && Math.abs(next.price) === 100;
      const changed = q.price !== next.price && !even;
      const advanced = next.tick > q.tick;
      if (changed && !advanced) continue;
      const r = q.r;
      pairs.push({day:r.game_date, event:r.canonical_event_id, away:r.away_team, home:r.home_team,
        book:r.bookmaker, player:r.player, line:r.line, side:q.side,
        market:r.market_key,observedFirst:q.observed,observedLater:next.observed,
        earlier:q.price, later:next.price, changed, advanced,
        reportedFirst:r.last_update, reportedLater:next.r.last_update});
    }
    pairs.sort((l,r) => Number(r.changed)-Number(l.changed));
    return {pairs, changed:pairs.filter(p=>p.changed).length, firstAvailable:a.size, laterAvailable:b.size};
  }
  function field(v) {
    if (typeof v === 'number') return String(v);
    let str = String(v);
    if (/^[\s\p{C}]*[+=@\-＝＋－＠]/u.test(str)) str = "'"+str;
    return '"'+str.replace(/"/g,'""')+'"';
  }
  function csv(result,demo,withObservations=false) {
    requireThat(result.pairs.length > 0);
    const header = 'source,game_date,event_id,away,home,book,player,market,period,line,side,earlier_american,later_american,price_status,earlier_last_update,later_last_update'+
      (withObservations?',earlier_last_observed,later_last_observed':'');
    const stamp = value => value ? field(value) : '';
    return [header,...result.pairs.map(p=>[demo?'fictional example':'saved pages',p.day,p.event,p.away,p.home,p.book,
      p.player,p.market,'FULL',p.line,p.side,p.earlier,p.later,p.changed?'different':'same',
      p.reportedFirst,p.reportedLater].map(field).join(',')+
      (withObservations?','+stamp(p.observedFirst)+','+stamp(p.observedLater):''))].join('\r\n')+'\r\n';
  }
  function example() {
    const row = {sport_key:'basketball_nba',canonical_event_id:'sample',game_date:'2026-12-18',
      home_team:'Stars',away_team:'Moons',player:'Ari Vale',bookmaker:'fanduel',market_key:'player_points',
      period:'FULL',last_update:'2026-12-17T15:00:00Z',line:22.5,over_price:-105,under_price:-115,over_sid:'example-A'};
    const later = {...row,over_price:-120,last_update:'2026-12-18T16:00:00Z'};
    return [[row],[later,{...later,line:23.5,over_sid:'example-B',over_price:110}]].map(x=>JSON.stringify(x));
  }
  // Invert American odds at a fixed profit. Round only the displayed stake to cents.
  function stakeLabel(price, profit) {
    requireThat(Number.isInteger(price) && Math.abs(price)>=100 && Math.abs(price)<=1e8 &&
      [10,50,100].includes(profit));
    if (price<0) return '$'+(-price*profit/100).toFixed(2);
    const units = profit*10000;
    if (units<price) return 'under $0.01';
    // Round the ratio in integer cents, including half-cent ties.
    const cents = Math.floor((2*units+price)/(2*price));
    return '$'+(cents/100).toFixed(2);
  }
  const api = Object.freeze({observationExport:true,stakeLabel,compare,example,csv,limit,inspectFirst,calendarFile});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PropPairs = api;
})(globalThis);
