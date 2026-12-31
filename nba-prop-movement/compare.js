(function () {
  'use strict';
  const model = window.PropPairs;
  if (!model || !window.TextDecoder || !window.TextEncoder || !window.BigInt || !File.prototype.arrayBuffer) return;
  const byId = id => document.getElementById(id);
  const first = byId('first'), second = byId('second'), msg = byId('message'), cards = byId('cards');
  const status = (s,issue=false) => { msg.textContent=s; msg.toggleAttribute('data-issue',issue); };
  const panel=byId('snapshot'), when=byId('when'), save=byId('calendar');
  // A cached older model or page must still support its original two-file workflow.
  const canInspect=Boolean(panel && model.inspectFirst && model.calendarFile);
  const search=byId('find'), choice=byId('selection'), preview=byId('preview');
  let sides=[];
  function resetPlan() {
    when.value='';
    save.disabled=true;
    byId('planned').textContent='Choose a time before downloading.';
    byId('plan').open=false;
  }
  function resetFirst() {
    if (!canInspect) return;
    sides=[];
    panel.hidden=true;
    search.value='';
    choice.replaceChildren();
    preview.replaceChildren();
    byId('count').textContent='';
    resetPlan();
  }
  function selected() {
    return choice.selectedIndex<0 ? null : sides[Number(choice.value)];
  }
  const book=p=>p.book==='fanduel'?'FanDuel':'DraftKings';
  const extended=byId('export-observed');
  const market=p=>p.market==='player_points_alternate'?'Alternate points':'Points';
  function caption(p) {
    return p.player+' · '+(p.side==='over'?'Over':'Under')+' '+p.line;
  }
  function showPrice() {
    resetPlan();
    preview.replaceChildren();
    const p=selected();
    byId('pick').hidden=!p;
    if (!p) return;
    const top=node('div','');
    top.className='row';
    top.append(node('b',book(p)+' · '+market(p)),node('strong',(p.price>0?'+':'−')+Math.abs(p.price)));
    preview.append(top,node('b',caption(p)),
      node('small',p.away+' at '+p.home+' · '+p.day),
      node('small','Game ID · '+p.event),
      node('small','Updated · '+reported(p.reported).replace(' UTC','\u00a0UTC')));
    if (p.observed) preview.append(node('small','Observed · '+reported(p.observed)));
    byId('plan').hidden=Date.now()>=lastPossible(p) || !window.crypto?.getRandomValues;
  }
  function filter() {
    const query=search.value.trim().toLowerCase();
    const options=document.createDocumentFragment();
    sides.forEach((p,i)=>{
      const title=caption(p)+' · '+book(p)+' · '+market(p);
      if (![title,p.away,p.home].join(' ').toLowerCase().includes(query)) return;
      const item=node('option',title+' · '+p.day+' · '+p.away+' at '+p.home);
      item.value=String(i);
      options.append(item);
    });
    choice.replaceChildren(options);
    const n=choice.options.length;
    byId('count').textContent=n ? n+' of '+sides.length+' usable '+(sides.length===1?'price':'prices')+' shown.' :
      'No match in this file. Check the spelling, market and filters before spending more credits.';
    showPrice();
  }
  function showFirst(items) {
    if (!items.length) {
      status('No usable full-game player points prices in this file. Check the filters, timestamps and available sides before spending more credits.',true);
      return;
    }
    sides=items;
    filter();
    panel.hidden=false;
    status('First page checked locally. Check your selection below or add the later file to compare all matches.');
  }
  // Even in UTC−12, this game date has ended by noon UTC the following day.
  function lastPossible(p) {return Date.parse(p.day+'T00:00:00Z')+36*3600000;}
  function schedule() {
    save.disabled=true;
    const info=byId('planned'), p=selected();
    if (!p || panel.hidden) return;
    const value=when.value, moment=new Date(value);
    const local=new Date(moment.getTime()-moment.getTimezoneOffset()*60000);
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) || !Number.isFinite(moment.getTime()) ||
        local.toISOString().slice(0,16)!==value || moment.getTime()<=Date.now()) {
      info.textContent='Choose a valid future time on this device.';
      return;
    }
    if (moment.getTime()>=lastPossible(p)) {
      info.textContent='That time is after the game date. Check tipoff and choose an earlier time.';
      return;
    }
    const fmt=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'long'});
    info.textContent='Return '+fmt.format(moment)+' ('+moment.toISOString().slice(0,16).replace('T',' ')+' UTC). Check that this is before tipoff.';
    save.disabled=false;
    return moment.getTime();
  }
  if (canInspect) {
    search.addEventListener('input',filter);
    choice.addEventListener('change',showPrice);
    when.addEventListener('input',schedule);
    save.addEventListener('click',()=>{
      const start=schedule();
      if (!start) return;
      try {
        const nonce=Array.from(window.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        const body=model.calendarFile(start,Date.now(),nonce);
        const link=document.createElement('a');
        link.download='nba-snapshot-check.ics';
        link.href=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      } catch {
        byId('planned').textContent='Could not create this calendar file. Check the time or set a reminder manually.';
      }
    });
  }
  const target=byId('target');
  const canPrice=Boolean(target && byId('stake-control') && model.stakeLabel);
  function updateStakes() {
    if (!canPrice || !download) return;
    const profit=Number(target.value);
    const rows=cards.querySelectorAll('.stake');
    download.result.pairs.forEach((p,i)=>{
      const values=node('span',model.stakeLabel(p.earlier,profit)+' → '+model.stakeLabel(p.later,profit));
      rows[i].replaceChildren('Stake for $'+profit+' profit ',values);
    });
  }
  if (canPrice) {
    byId('stake-control').hidden=false;
    target.addEventListener('change', updateStakes);
  }
  let generation=0, download=null;
  function clear(clearInputs) {
    generation++;
    resetFirst();
    if (canPrice) target.value='100';
    if (clearInputs) first.value=second.value='';
    byId('output').hidden=true;
    if (byId('update-check')) {
      byId('update-check').hidden=true;
      byId('updates').textContent='';
    }
    cards.replaceChildren();
    byId('label').textContent=byId('hint').textContent='';
    byId('export').disabled=true;
    if (extended) extended.hidden=true;
    download=null;
  }
  function node(tag,txt) {
    const e=document.createElement(tag);
    e.textContent=txt;
    return e;
  }
  function reported(str) {
    const iso = new Date(str).toISOString();
    const fraction = (str.match(/\.(\d+)/) || [,''])[1].replace(/0+$/,'');
    return iso.slice(0,10)+' '+iso.slice(11,19)+(fraction?'.'+fraction:'')+' UTC';
  }
  function render(raw,demo) {
    const result=model.compare(...raw);
    const n=result.pairs.length;
    const total=result.firstAvailable+result.laterAvailable-2*n;
    const name=demo?'Fictional example':'Your saved pages';
    if (!n) {
      status('No comparable prices. Movement is unknown. Check game, book, line, side, selection IDs and timestamps. An empty or partial page may have no matches.',true);
      return;
    }
    const price=p=>p>0?'+'+p:String(p);
    const frag=document.createDocumentFragment();
    for (const p of result.pairs) {
      const card=node('div',''), top=node('div','');
      card.className='card';
      top.className='row';
      top.append(node('b',caption(p)+' · '+market(p)),
        node('strong',price(p.earlier)+' → '+price(p.later)+' · '+(p.changed?'Changed':'Same')));
      card.append(top,node('small',p.away+' at '+p.home+' · '+p.day+' · '+p.book+' · '+p.event),
        node('small','Earlier · '+reported(p.reportedFirst)),node('small','Later · '+reported(p.reportedLater)));
      if (p.observedFirst || p.observedLater) {
        const observed=v=>v?reported(v):'unknown';
        card.append(node('small','Observed in file 1 · '+observed(p.observedFirst)),
          node('small','Observed in file 2 · '+observed(p.observedLater)));
      }
      if (canPrice) {
        const stake=node('div','');
        stake.className='stake';
        card.append(stake);
      }
      frag.append(card);
    }
    cards.replaceChildren(frag);
    // A second file may repeat an earlier quote. Count sides, not independent book updates.
    const updates=byId('update-check');
    if (updates && result.pairs.every(p=>typeof p.advanced==='boolean')) {
      const newer=result.pairs.filter(p=>p.advanced).length;
      const even=result.pairs.some(p=>!p.changed && p.earlier!==p.later);
      byId('updates').textContent='Later update time on '+newer+' of '+n+' matched '+(n===1?'side. ':'sides. ')+(newer
          ? (newer-result.changed)+' with a later time kept the same payout.'
          : 'Check the reported times before spending credits on more frequent requests.')+
        (even?' +100 and −100 pay the same.':'');
      updates.hidden=false;
    }
    status(name+' · '+n+' comparable '+(n===1?'side':'sides')+' · '+result.changed+' changed · '+(n-result.changed)+' same');
    byId('label').textContent=demo?'Example result':'Matched prices';
    byId('hint').textContent=demo
      ? 'The second page also has Over and Under 23.5. Those two prices have no earlier match, so they stay out of the CSV.'
      : (total === 0 ? 'All usable prices have a match.' : total === 1 ? 'One price has no reliable match.' : total+' prices have no reliable match.') + ' The CSV includes only matched pairs. Check both reported times.';
    download={result,demo};
    updateStakes();
    byId('export').disabled=false;
    if (extended) extended.hidden=!(model.observationExport && result.pairs.some(p=>p.observedFirst || p.observedLater));
    byId('output').hidden=false;
  }
  async function load() {
    clear(false);
    const turn=generation;
    const files=[first.files[0],second.files[0]];
    if (files[0] && !files[1] && canInspect) {
      const file=files[0];
      if (!file.size || file.size>model.limit) {status('Choose a nonempty file up to 2 MB.',true);return;}
      status('Checking the earlier page in this tab…');
      try {
        const raw = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if (turn===generation) showFirst(model.inspectFirst(raw));
      } catch {
        if (turn===generation) status('Could not read the first page. Check the format before making another request. Use an ungrouped NBA points or alternate points array from FanDuel or DraftKings with at most 2,000 rows.',true);
      }
      return;
    }
    if (!files.every(Boolean)) {status('Choose the earlier page first.');return;}
    if (files.some(f=>!f.size || f.size>model.limit)) {status('Choose two nonempty JSON files, at most 2 MB each.',true);return;}
    if (files[0]===files[1]) {status('Choose two separately saved pages.',true);return;}
    status('Reading both files locally…');
    try {
      const raw=await Promise.all(files.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())));
      if (generation!==turn) return;
      if (raw[0]===raw[1]) {status('These files are identical. Check that you chose two different snapshots.',true);return;}
      render(raw,false);
    } catch {
      if (generation===turn) status('Could not compare. Choose ungrouped NBA points or alternate points JSON arrays from FanDuel or DraftKings, up to 2,000 rows each. Check for malformed or duplicate fields.',true);
    }
  }
  for (const field of [first,second]) field.addEventListener('change',load);
  byId('demo').addEventListener('click',()=>{clear(true);render(model.example(),true);});
  byId('clear').addEventListener('click',()=>{clear(true);status('Cleared. Start another comparison or try the example.');});
  function exportFile(withObservations) {
    if (!download || (withObservations && (!extended || extended.hidden))) return;
    const {result,demo}=download;
    const a=document.createElement('a');
    a.download=withObservations?'nba-points-observations.csv':demo?'fictional-nba-points.csv':'nba-points-comparison.csv';
    a.href=URL.createObjectURL(new Blob([model.csv(result,demo,withObservations)],{type:'text/csv;charset=utf-8'}));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  byId('export').addEventListener('click',()=>exportFile(false));
  if (extended) extended.addEventListener('click',()=>exportFile(true));
  addEventListener('pagehide',()=>{clear(true);status('Choose the earlier page first.');});
  clear(true);
  byId('instant').addEventListener('click',()=>{
    byId('demo').click();
    byId('label').focus({preventScroll:true});
    msg.scrollIntoView({block:'start'});
  });
  byId('instant').hidden=false;
  byId('app').hidden=false;
  byId('boot').hidden=true;
})();
