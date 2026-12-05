(() => {
  const select = document.getElementById('scope');
  const button = document.getElementById('check');
  const result = document.getElementById('result');
  const formula = document.getElementById('formula');
  const direct = document.getElementById('direct');
  let request = null;

  function scope() {
    return parlayArchiveScope_(select.value, select.value === 'basketball_nba' ? 'draftkings_an' : '');
  }

  function updateSelection() {
    if (request) request.abort();
    request = null;
    const filter = scope();
    direct.href = 'https://parlay-api.com' + filter.path;
    formula.textContent = '=PARLAY_ARCHIVE_COVERAGE("' + filter.sport + '"' +
      (filter.source ? ', "' + filter.source + '"' : '') + ')';
    result.textContent = 'Check the archive to get this filter’s current summary.';
    button.disabled = false;
  }

  async function check() {
    if (request) return;
    const filter = scope();
    const active = new AbortController();
    request = active;
    const timeout = setTimeout(() => active.abort(new Error('The request timed out')), 15000);
    button.disabled = true;
    result.textContent = 'Checking the archive…';
    try {
      const response = await fetch(direct.href, { credentials: 'omit', signal: active.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (request !== active) return;
      const row = parlayArchiveRows_(data, filter)[1];
      const count = row[2];
      result.textContent = count === 0 ? 'The archive reported 0 rows for this filter.' :
        count.toLocaleString('en-US') + (count === 1 ? ' archive row.' : ' archive rows.') +
        ' First game date: ' + (row[3] || 'unreported') + '. Last game date: ' + (row[4] || 'unreported') + '.';
    } catch (error) {
      if (request === active) result.textContent = 'Row count unknown. ' + error.message + '.';
    } finally {
      clearTimeout(timeout);
      if (request === active) { request = null; button.disabled = false; }
    }
  }

  updateSelection();
  select.addEventListener('change', updateSelection);
  button.addEventListener('click', check);
  select.disabled = false;
})();
