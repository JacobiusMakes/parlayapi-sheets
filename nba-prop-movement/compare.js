(function () {
  'use strict';
  const model = window.PropPairs;
  if (!model || !window.TextDecoder || !window.TextEncoder || !window.BigInt || !File.prototype.arrayBuffer) return;
  const byId = id => document.getElementById(id);
  const first = byId('first'), second = byId('second'), msg = byId('message'), cards = byId('cards');
  const status = (s,issue=false) => { msg.textContent=s; msg.toggleAttribute('data-issue',issue); };
  let generation=0, download=null;
  function clear(clearInputs) {
    generation++;
    if (clearInputs) first.value=second.value='';
    byId('output').hidden=true;
    cards.replaceChildren();
    byId('label').textContent=byId('hint').textContent='';
    byId('export').disabled=true;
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
      top.append(node('b',p.player+' · '+p.side+' '+p.line+' points'),
        node('strong',price(p.earlier)+' → '+price(p.later)+' · '+(p.changed?'Changed':'Same')));
      card.append(top,node('small',p.away+' at '+p.home+' · '+p.day+' · '+p.book+' · '+p.event),
        node('small','Earlier · '+reported(p.reportedFirst)),node('small','Later · '+reported(p.reportedLater)));
      frag.append(card);
    }
    cards.replaceChildren(frag);
    status(name+' · '+n+' comparable '+(n===1?'side':'sides')+' · '+result.changed+' changed · '+(n-result.changed)+' same');
    byId('label').textContent=demo?'Example result':'Matched prices';
    byId('hint').textContent=demo
      ? 'The second page also has Over and Under 23.5. Those two prices have no earlier match, so they stay out of the CSV.'
      : (total === 0 ? 'All usable prices have a match.' : total === 1 ? 'One price has no reliable match.' : total+' prices have no reliable match.') + ' The CSV includes only matched pairs. Check both reported times.';
    download={result,demo};
    byId('export').disabled=false;
    byId('output').hidden=false;
  }
  async function load() {
    clear(false);
    const turn=generation;
    const files=[first.files[0],second.files[0]];
    if (!files.every(Boolean)) {status('Select both files, earlier page first.');return;}
    if (files.some(f=>!f.size || f.size>model.limit)) {status('Choose two nonempty JSON files, at most 2 MB each.',true);return;}
    if (files[0]===files[1]) {status('Choose two separately saved pages.',true);return;}
    status('Reading both files locally…');
    try {
      const raw=await Promise.all(files.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())));
      if (generation!==turn) return;
      if (raw[0]===raw[1]) {status('These files are identical. Check that you chose two different snapshots.',true);return;}
      render(raw,false);
    } catch {
      if (generation===turn) status('Could not compare. Choose ungrouped NBA player_points JSON arrays from FanDuel or DraftKings, up to 2,000 rows each. Check for malformed or duplicate fields.',true);
    }
  }
  for (const field of [first,second]) field.addEventListener('change',load);
  byId('demo').addEventListener('click',()=>{clear(true);render(model.example(),true);});
  byId('clear').addEventListener('click',()=>{clear(true);status('Cleared. Start another comparison or try the example.');});
  byId('export').addEventListener('click',()=>{
    if (!download) return;
    const {result,demo}=download;
    const a=document.createElement('a');
    a.download=demo?'fictional-nba-points.csv':'nba-points-comparison.csv';
    a.href=URL.createObjectURL(new Blob([model.csv(result,demo)],{type:'text/csv;charset=utf-8'}));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  addEventListener('pagehide',()=>{clear(true);status('Select both files, earlier page first.');});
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
