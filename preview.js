(() => {
  'use strict';
  const url = 'https://parlay-api.com/v1/try/basketball_nba/odds';
  const load = document.getElementById('load');
  const download = document.getElementById('download');
  const status = document.getElementById('status');
  const caption = document.getElementById('caption');
  const body = document.getElementById('rows');
  let exportRows = null;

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

  async function fetchRows() {
    if (load.disabled) return;
    load.disabled = true;
    download.disabled = true;
    exportRows = null;
    body.replaceChildren();
    caption.textContent = 'Public NBA preview';
    status.textContent = 'Fetching one NBA sample…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { credentials: 'omit', signal: controller.signal, cache: 'no-store' });
      if (!response.ok) {
        const retry = response.status === 429 ? ' Wait before trying again.' : '';
        throw new Error('The preview returned HTTP ' + response.status + '.' + retry);
      }
      const board = await response.json();
      const table = parlayPreviewRows_(board);
      if (table.length === 1) {
        status.textContent = table[0][0];
        return;
      }

      const fragment = document.createDocumentFragment();
      for (const row of table.slice(1)) {
        const tr = document.createElement('tr');
        for (const value of row) {
          const td = document.createElement('td');
          td.textContent = String(value);
          tr.append(td);
        }
        fragment.append(tr);
      }
      body.replaceChildren(fragment);
      exportRows = table;
      download.disabled = false;
      status.textContent = (table.length - 1) + ' price rows. The sample returned ' +
        board.events.length + (board.events.length === 1 ? ' NBA event.' : ' NBA events.');
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? 'The preview timed out.' :
        'Could not load price rows. ' + error.message;
    } finally {
      clearTimeout(timer);
      load.disabled = false;
    }
  }

  load.addEventListener('click', fetchRows);
  download.addEventListener('click', () => {
    if (!exportRows) return;
    const csv = exportRows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    const href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = 'nba-moneyline-preview.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  document.getElementById('controls').hidden = false;
})();
