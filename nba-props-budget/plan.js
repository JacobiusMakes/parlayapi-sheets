/* An offline estimate. The only inputs are five whole numbers. */
(function () {
  'use strict';
  const limits = { credits: [0, 10000000], nights: [1, 31], hours: [1, 6], pages: [1, 100], gap: [1, 360] };
  const fields = Object.keys(limits);
  const perPage = 3;
  const valid = (key, n) => Number.isInteger(n) && n >= limits[key][0] && n <= limits[key][1];

  function estimate(inputs) {
    if (!fields.every(key => valid(key, inputs[key]))) throw new RangeError('Invalid plan');
    const {credits, nights, hours, pages, gap} = inputs;
    const minutes = hours * 60;
    const perCheck = pages * perPage;
    const maxChecks = Math.floor(credits / (nights * perCheck));
    const fit = maxChecks ? Math.ceil(minutes / maxChecks) : null;
    function schedule(late) {
      const offsets = [];
      for (let t = minutes; t > 0; t -= (late ? (t > 15 ? 15 : 1) : gap)) offsets.push(t);
      const nightly = offsets.length * perCheck;
      const total = nights * nightly;
      return {offsets, nightly, total, balance: credits - total};
    }
    return {minutes, perCheck, fit, even: schedule(false), late: schedule(true)};
  }

  function csv(inputs, mode) {
    if (mode !== 'even' && mode !== 'late') throw new RangeError('Invalid schedule');
    const plan = estimate(inputs);
    const selection = plan[mode];
    const rows = [['Schedule', 'Check', 'Minutes before tipoff', 'Planned pages', 'Planned credits',
      'Running credits this night', 'Actual pages (fill in)', 'Actual credits (fill in)']];
    selection.offsets.forEach((t, i) => {
      rows.push([mode, i + 1, t, inputs.pages, plan.perCheck, plan.perCheck * (i + 1), '', '']);
    });
    return rows.map(row => row.join(',')).join('\r\n') + '\r\n';
  }

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = {estimate, csv};
    return;
  }

  const byId = id => document.getElementById(id);
  const fmt = n => n.toLocaleString('en-US');
  const every = n => n === 1 ? 'every minute' : 'every ' + fmt(n) + ' minutes';
  const defaults = fields.map(k => Number(byId(k).defaultValue));
  function read() {
    const inputs = {};
    const errors = [];
    for (const k of fields) {
      const el = byId(k);
      const n = el.valueAsNumber;
      const ok = valid(k, n) && el.validity.valid;
      el.setAttribute('aria-invalid', String(!ok));
      if (!ok) errors.push(el.labels[0].textContent + ' needs a whole number from ' +
        fmt(limits[k][0]) + ' to ' + fmt(limits[k][1]) + '.');
      inputs[k] = n;
    }
    byId('error').hidden = errors.length === 0;
    byId('error').textContent = errors.join(' ');
    byId('out').hidden = errors.length > 0;
    return errors.length ? null : inputs;
  }

  function paint(mode, plan, inputs) {
    const data = plan[mode];
    const root = byId(mode);
    const select = selector => root.querySelector(selector);
    if (mode === 'even') {
      select('.desc').textContent = inputs.gap >= plan.minutes
        ? 'One check at the start of the window.'
        : 'Check ' + every(inputs.gap) + ' until tipoff.';
    }
    const amount = select('.total');
    const unit = document.createElement('small');
    unit.textContent = 'credits';
    amount.replaceChildren(fmt(data.total), unit);
    const balance = select('.balance');
    balance.classList.toggle('over', data.balance < 0);
    balance.textContent = data.balance === 0 ? 'Exactly on budget' :
      fmt(Math.abs(data.balance)) + (data.balance < 0 ? ' over budget' : ' left');
    const n = data.offsets.length;
    select('.details').textContent = n + (n === 1 ? ' check' : ' checks') +
      ' × ' + fmt(plan.perCheck) + ' credits = ' + fmt(data.nightly) + ' per night';
    const ns = 'http://www.w3.org/2000/svg';
    const chart = document.createElementNS(ns, 'svg');
    chart.setAttribute('viewBox', '0 0 400 34');
    chart.setAttribute('preserveAspectRatio', 'none');
    const bars = document.createElementNS(ns, 'path');
    bars.setAttribute('stroke', 'currentColor');
    bars.setAttribute('stroke-width', '1.4');
    bars.setAttribute('d', data.offsets.map(t =>
      'M' + (1 + (plan.minutes - t) * 398 / plan.minutes) + ' 34v-' + (t % 15 === 0 ? 33 : 22)
    ).join(' '));
    chart.appendChild(bars);
    select('.ruler').replaceChildren(chart);
  }

  function render() {
    const inputs = read();
    byId('save-note').textContent = '';
    byId('bookmark').removeAttribute('href');
    if (!inputs) return;
    const plan = estimate(inputs);
    paint('even', plan, inputs);
    paint('late', plan, inputs);
    const note = byId('fit-note');
    const button = byId('fit');
    button.hidden = !plan.fit || plan.fit === inputs.gap;
    if (!plan.fit) {
      note.textContent = 'Even one check per night needs ' + fmt(plan.perCheck * inputs.nights) +
        ' credits. Reduce the nights or pages before planning a run.';
    } else {
      note.textContent = plan.fit === plan.minutes
        ? 'Your budget covers one check per night.'
        : 'With this budget, you can check ' + every(plan.fit) + ' on an even schedule.';
      button.textContent = 'Use ' + plan.fit + ' min interval';
    }
    byId('bookmark').href = '#plan-' + fields.map(k => inputs[k]).join('-');
  }

  function load() {
    const match = /^#plan-([0-9]{1,8}(?:-[0-9]{1,8}){4})$/.exec(location.hash);
    const values = match && match[1].split('-').map(Number);
    const good = values && fields.every((k, i) => valid(k, values[i]));
    fields.forEach((k, i) => { byId(k).value = good ? values[i] : defaults[i]; });
    render();
    if (location.hash.startsWith('#plan-')) {
      byId('save-note').textContent = good ?
        'This address contains your five settings. Bookmark it to reopen the plan.' :
        'Invalid plan link. Showing the example instead.';
    }
  }

  function edit() {
    if (location.hash.startsWith('#plan-')) history.replaceState(null, '', location.pathname + location.search);
    render();
  }

  fields.forEach(k => byId(k).addEventListener('input', edit));
  byId('reset').addEventListener('click', () => {
    fields.forEach((k, i) => { byId(k).value = defaults[i]; });
    edit();
  });
  byId('fit').addEventListener('click', () => {
    const inputs = read();
    if (!inputs) return;
    const gap = estimate(inputs).fit;
    if (!gap) return;
    byId('gap').value = gap;
    edit();
    byId('gap').focus();
  });
  for (const mode of ['even', 'late']) {
    byId(mode).querySelector('.download').addEventListener('click', () => {
      const inputs = read();
      if (!inputs) return;
      const file = new Blob([csv(inputs, mode)], {type:'text/csv;charset=utf-8'});
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'nba-props-' + mode + '.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
  }
  window.addEventListener('hashchange', load);
  load();
  byId('controls').hidden = false;
  byId('fallback').hidden = true;
})();
