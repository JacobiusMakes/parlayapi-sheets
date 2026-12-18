(() => {
  'use strict';
  const url = 'https://parlay-api.com/v1/try/basketball_nba/odds';
  const el = id => document.getElementById(id);
  const status = el('status'), body = el('rows'), load = el('load');
  const rawHeaders = Array.from(document.querySelectorAll('.sheet thead th'), th => th.textContent);
  const kit = window.ParlaySheet;
  let prices, grid, sampleSize, showingGrid, fictional, revision = 0;

  if (typeof parlayPreviewRows_ !== 'function') {
    status.textContent = 'The preview reader could not load. Use the source JSON link or reload this page.';
    return;
  }

  function csvCell(value) {
    if (typeof value === 'number') return String(value);
    let field = String(value);
    // Keep text from being interpreted as a spreadsheet formula on import.
    if (/^\s*[=+@-]|^[\t\r\n]/.test(field)) field = "'" + field;
    return '"' + field.replace(/"/g, '""') + '"';
  }

  function header(labels) {
    document.querySelector('.sheet thead tr').replaceChildren(...labels.map(text => {
      const th = document.createElement('th');
      th.textContent = text;
      th.scope = 'col';
      return th;
    }));
  }

  function clear() {
    ++revision;
    prices = grid = null;
    showingGrid = false;
    el('exports').hidden = el('notes').hidden = el('schedule').hidden = true;
    el('download').disabled = true;
    el('feedback').textContent = '';
    body.replaceChildren();
    header(rawHeaders);
    body.closest('.sheet').classList.remove('grid');
    el('caption').textContent = 'Public NBA preview';
  }

  function display(useGrid) {
    ++revision;
    showingGrid = useGrid;
    const table = useGrid ? grid : prices;
    const mode = fictional ? 'Fictional example' : 'Public NBA preview';
    const layout = useGrid ? 'Sportsbook grid' : 'Price rows';
    el('caption').textContent = mode + ' · ' + layout;
    header(useGrid ? table[0].slice(3) : rawHeaders);
    const rows = document.createDocumentFragment();
    table.slice(1).forEach((row, i) => {
      if (useGrid && i % 2 === 0) {
        const th = document.createElement('th');
        th.colSpan = row.length - 3;
        th.textContent = row[1] + ' at ' + row[2] + ' · ' + row[0];
        rows.appendChild(document.createElement('tr')).append(th);
      }
      const tr = document.createElement('tr');
      for (const value of (useGrid ? row.slice(3) : row)) {
        const td = document.createElement('td');
        td.textContent = String(value);
        tr.append(td);
      }
      rows.append(tr);
    });
    body.replaceChildren(rows);
    const sheet = body.closest('.sheet');
    sheet.classList.toggle('grid', useGrid);
    sheet.scrollTo(0, 0);
    el('feedback').textContent = '';
    el('exports').hidden = el('download').disabled = false;
    el('switch').hidden = !grid;
    el('switch').textContent = useGrid ? 'View price rows' : 'View sportsbook grid';
    el('copy').hidden = el('notes').hidden = !useGrid;
    el('download').textContent = useGrid ? 'Download grid CSV' : 'Download price CSV';
    el('schedule').hidden = fictional || !grid;
    const games = (table.length - 1) / 2;
    const columns = table[0].length - 4;
    const detail = useGrid ? games + ' of ' + sampleSize + (sampleSize === 1 ? ' game' : ' games') +
      ' · ' + columns + (columns === 1 ? ' book.' : ' books.') +
      (fictional ? '' : ' Scheduled after this fetch. Quotes can be old. Check times in View price rows.') :
      (table.length - 1) + ' price rows from a sample of ' + sampleSize +
      (sampleSize === 1 ? ' game.' : ' games.') + (grid ? '' : ' No eligible grid available. Check scheduled starts, timestamps and pairs.');
    status.textContent = mode + ' · ' + detail;
  }

  function render(board, practice) {
    const table = parlayPreviewRows_(board);
    if (table.length === 1) {
      status.textContent = table[0][0];
      return;
    }
    fictional = practice;
    sampleSize = board.events.length;
    prices = table;
    if (practice) prices[0][0] = 'Event ID [FICTIONAL EXAMPLE]';
    if (kit) {
      try {
        const result = kit.priceGrid(board, practice ? Date.parse('2030-01-14T18:00:02Z') : Date.now());
        if (result.table.length > 1) grid = result.table;
      } catch {
        // Keep the original price rows available when the stricter grid cannot be built.
      }
    }
    display(!!grid);
  }

  async function fetchRows() {
    if (load.disabled) return;
    load.disabled = el('practice').disabled = true;
    clear();
    status.textContent = 'Fetching one NBA sample…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { credentials: 'omit', signal: controller.signal,
        cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (response.status !== 200) {
        const retry = response.status === 429 ? ' Wait before trying again.' : '';
        throw new Error('The preview returned HTTP ' + response.status + '.' + retry);
      }
      const board = await response.json();
      if (board?.demo !== true) throw new Error('Expected the public preview.');
      render(board, false);
    } catch (error) {
      clear();
      status.textContent = error.name === 'AbortError' ? 'The preview timed out.' :
        'Could not load price rows. ' + error.message;
    } finally {
      clearTimeout(timer);
      load.disabled = el('practice').disabled = false;
    }
  }

  load.addEventListener('click', fetchRows);
  el('practice').addEventListener('click', () => {
    if (load.disabled) return;
    clear();
    const book = (key, away, home) => ({key, markets: [{key:'h2h',last_update:'2030-01-14T18:00:01Z',
      outcomes:[{name:'Comets',price:away},{name:'Owls',price:home}]}]});
    render({demo:true,sport_key:'basketball_nba',events_returned:1,events:[{
      commence_time:'2030-01-14T20:00:00Z',sport_key:'basketball_nba',id:'fictional-01',away_team:'Comets',home_team:'Owls',
      bookmakers:[book('north',105,-118),book('south',110,-124)]
    }]}, true);
  });
  el('switch').addEventListener('click', () => {
    if (grid) display(!showingGrid);
  });
  el('copy').addEventListener('click', async () => {
    if (!showingGrid || !grid || el('copy').disabled) return;
    const current = revision;
    el('copy').disabled = true;
    el('feedback').textContent = '';
    try {
      await navigator.clipboard.writeText(kit.asTsv(grid));
      if (revision === current) el('feedback').textContent = 'Grid copied. Paste into cell A1.';
    } catch {
      if (revision === current) el('feedback').textContent = 'Copy unavailable. Use Download grid CSV instead.';
    } finally {
      el('copy').disabled = false;
    }
  });
  el('download').addEventListener('click', () => {
    const exportRows = showingGrid ? grid : prices;
    if (!exportRows) return;
    const csv = exportRows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    const href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = (fictional ? 'fictional-' : '') +
      (showingGrid ? 'nba-moneyline-grid.csv' : 'nba-moneyline-preview.csv');
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  el('practice').hidden = !kit;
  el('controls').hidden = false;
})();
