/* Two independent offline estimates. Only the props schedule goes into a plan link. */
(function () {
  'use strict';
  const limits = { credits: [0, 10000000], nights: [1, 31], hours: [1, 6], pages: [1, 100], gap: [1, 360] };
  const fields = Object.keys(limits);
  const perPage = 3;
  const valid = (key, n) => Number.isInteger(n) && n >= limits[key][0] && n <= limits[key][1];

  const eventLimits = {balance:[0, 10000000], games:[1, 1000], markets:[1, 100],
    regions:[1, 50], passes:[1, 10000]};

  function eventCost(plan) {
    for (const [key, [min, max]] of Object.entries(eventLimits)) {
      if (!Number.isInteger(plan[key]) || plan[key] < min || plan[key] > max) {
        throw new RangeError('Invalid event estimate');
      }
    }
    const {balance, games, markets, regions, passes} = plan;
    const perGame = markets * regions;
    const lap = perGame * games;
    const total = lap * passes;
    return {perGame, lap, total, fit:Math.floor(balance / lap), left:balance - total,
      single:games * passes};
  }

  // Keep the estimate separate from actual usage. Never round up to a partial pass.
  function dailyPlan(plan, days, reserve) {
    const {lap} = eventCost(plan);
    if (!Number.isInteger(days) || days < 1 || days > 31 ||
        !Number.isInteger(reserve) || reserve < 0 || reserve > plan.balance) {
      throw new RangeError('Invalid days or reserve');
    }
    const passes = Math.min(plan.passes, Math.floor((plan.balance - reserve) / (days * lap)));
    const daily = passes * lap;
    const spend = daily * days;
    return {days, reserve, lap, passes, daily, spend, left:plan.balance - spend};
  }

  function dailyCsv(plan, days, reserve) {
    const row = dailyPlan(plan, days, reserve);
    if (row.passes === 0) throw new RangeError('No full pass fits each day');
    const table = [['active_day','games','billable_markets','regions','max_passes',
      'credits_per_pass','daily_credit_limit','estimated_balance_after_day','credits_set_aside']];
    for (let day = 1; day <= days; day++) {
      table.push([day, plan.games, plan.markets, plan.regions, row.passes,
        row.lap, row.daily, plan.balance - day * row.daily, reserve]);
    }
    return table.map(r => r.join(',')).join('\r\n') + '\r\n';
  }

  function eventCalculator() {
    const panel = byId('event-odds');
    if (!panel) return;
    const hasPace = Boolean(byId('event-pace'));
    const keys = Object.keys(eventLimits);
    const input = key => byId('event-' + key);
    const quantity = n => fmt(n) + (n === 1 ? ' credit' : ' credits');
    function pace(plan) {
      const daysField = input('days');
      const reserveField = input('reserve');
      const days = daysField.valueAsNumber;
      const reserve = reserveField.valueAsNumber;
      const badDays = !daysField.validity.valid || !Number.isInteger(days) || days < 1 || days > 31;
      const badReserve = !reserveField.validity.valid || !Number.isInteger(reserve) ||
        reserve < 0 || reserve > plan.balance;
      daysField.setAttribute('aria-invalid', String(badDays));
      reserveField.setAttribute('aria-invalid', String(badReserve));
      const error = badDays ? 'Enter 1 to 31 whole days.'
        : badReserve ? 'Set aside a whole number from 0 to ' + fmt(plan.balance) + '.' : '';
      input('pace-error').textContent = error;
      input('pace-error').hidden = !error;
      input('plan').hidden = Boolean(error);
      input('export').disabled = true;
      if (error) return;
      const result = dailyPlan(plan, days, reserve);
      const dayText = days === 1 ? 'one day' : fmt(days) + ' days';
      const bar = input('days-bar');
      bar.replaceChildren();
      if (!result.passes) {
        input('cap').textContent = 'No full pass fits every day.';
        input('spend').textContent = 'One pass a day for ' + dayText + ' needs ' +
          quantity(result.lap * days) + '. You have ' + quantity(plan.balance - reserve) + ' available.';
        input('stop').textContent = 'Reduce the number of games, markets, regions or days before starting.';
        return;
      }
      input('cap').textContent = 'Stop after ' + fmt(result.passes) +
        (result.passes === 1 ? ' pass' : ' passes') + (days === 1 ? ' today.' : ' per day.');
      for (let day = 1; day <= days; day++) {
        const segment = document.createElement('span');
        segment.style.flexGrow = String(result.daily);
        bar.appendChild(segment);
      }
      if (result.left) {
        const balance = document.createElement('span');
        balance.className = 'unspent';
        balance.style.flexGrow = String(result.left);
        bar.appendChild(balance);
      }
      input('spend').textContent = quantity(result.daily) + ' a day for ' + dayText +
        ' uses ' + quantity(result.spend) + '. ' + quantity(result.left) + ' left' +
        (reserve ? ', including ' + quantity(reserve) + ' set aside.' : '.');
      input('stop').textContent = 'Keep at least ' + quantity(plan.balance - result.daily) +
        ' after today’s checks. Recalculate if your costs change.';
      input('export').disabled = false;
      return {plan, days, reserve};
    }
    function refresh() {
      const plan = {};
      let error = '';
      for (const key of keys) {
        const field = input(key);
        const [min, max] = eventLimits[key];
        const n = field.valueAsNumber;
        const ok = field.validity.valid && Number.isInteger(n) && n >= min && n <= max;
        field.setAttribute('aria-invalid', String(!ok));
        if (!ok && !error) {
          error = field.labels[0].textContent + ' needs a whole number from ' + fmt(min) + ' to ' + fmt(max) + '.';
        }
        plan[key] = n;
      }
      input('error').textContent = error;
      input('error').hidden = !error;
      input('receipt').hidden = input('option').hidden = input('cut').hidden = Boolean(error);
      if (hasPace) {
        input('pace').hidden = Boolean(error);
        input('export').disabled = true;
      }
      if (error) return;
      const result = eventCost(plan);
      for (const key of ['total','lap','fit']) input(key).textContent = fmt(result[key]);
      input('detail').textContent = fmt(result.single) +
        (result.single === 1 ? ' request' : ' requests') + ' × ' + quantity(result.perGame) + ' each';
      input('risk').textContent = result.left < 0
        ? quantity(-result.left) + ' over budget. ' + (result.fit ? 'Balance runs short at pass ' + fmt(result.fit + 1) + '.' : 'One full pass does not fit.')
        : quantity(result.left) + ' left after the planned passes.';
      input('risk').classList.toggle('too-much', result.left < 0);
      input('option').textContent = 'Need only one market in one region? The same number of requests would cost ' + quantity(result.single) + '.';
      input('option').hidden = result.perGame === 1;
      input('cut').disabled = result.perGame === 1;
      if (hasPace) return pace(plan);
    }
    const controls = hasPace ? keys.concat(['days', 'reserve']) : keys;
    controls.forEach(key => input(key).addEventListener('input', refresh));
    if (hasPace) input('export').addEventListener('click', () => {
      const current = refresh();
      if (!current) return;
      const file = new Blob([dailyCsv(current.plan, current.days, current.reserve)], {type:'text/csv;charset=utf-8'});
      const link = document.createElement('a');
      const url = URL.createObjectURL(file);
      link.href = url;
      link.download = 'event-odds-daily-limits.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
    input('cut').addEventListener('click', () => {
      input('markets').value = input('regions').value = '1';
      refresh();
      input('markets').focus();
    });
    input('reset').addEventListener('click', () => {
      controls.forEach(key => { input(key).value = input(key).defaultValue; });
      refresh();
      input('balance').focus();
    });
    refresh();
    input('tool').hidden = false;
    if (location.hash === '#event-odds') panel.open = true;
  }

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
    if (typeof module !== 'undefined') module.exports = {estimate, csv, eventCost, dailyPlan, dailyCsv};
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
  window.addEventListener('hashchange', () => {
    if (location.hash === '#event-odds' && byId('event-odds')) { byId('event-odds').open = true; return; }
    load();
  });
  load();
  byId('controls').hidden = false;
  byId('fallback').hidden = true;
  eventCalculator();
})();
