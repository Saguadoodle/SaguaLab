(() => {
  'use strict';

  const { labs } = globalThis.MachineLabSettings;
  const { disciplines, parseHash } = globalThis.SaguaLabDisciplines;
  const machine = globalThis.MachineLab;
  const ui = globalThis.MachineLabUi;
  const assist = globalThis.MachineLabAssist;
  const byId = id => document.getElementById(id);
  const text = (id, value) => {
    const element = byId(id);
    if (element.textContent !== value) element.textContent = value;
  };
  const sessionSeed = Math.random() * 2 * Math.PI;
  const createSession = id => new globalThis.MachineExperimentSession(id, sessionSeed + id);
  const sessions = new Map([5, 7, 8, 9].map(id => [id, createSession(id)]));
  const simulation = globalThis.machineLabSimulation;
  const realismControl = byId('simulation-realism');
  const storageKey = 'machine-lab-simulation';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const disciplineNav = byId('discipline-nav');
  const labNav = byId('machine-nav');
  const labLinks = [...labNav.querySelectorAll('[data-lab-link]')];
  const digitalNav = byId('digital-nav');
  const digitalLinks = [...digitalNav.querySelectorAll('[data-digital-link]')];
  const digitalWorkbench = globalThis.DigitalWorkbench;
  const peNav = byId('pe-nav');
  const peLinks = [...peNav.querySelectorAll('[data-pe-link]')];
  const peWorkbench = globalThis.PowerElectronicsWorkbench;
  const disciplineLinks = disciplines.map(discipline => {
    const link = document.createElement('a');
    link.className = 'lab-link';
    link.href = '#' + discipline.id;
    link.textContent = discipline.name;
    return link;
  });
  disciplineNav.replaceChildren(...disciplineLinks);
  let activeDiscipline;
  let active = 0;
  let activeDigital = 14;
  let activePower = 1;
  let renderRevision = -1;
  let outputs = new Map();
  let yIndex = 0;
  let beforeFrame = performance.now();
  let beforeRender = 0;
  const wiringPanel = globalThis.MachineUnitWiring.setup(currentSession, renderLive);

  function savedRealism() {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === 'real' ? 50 : Math.round(machine.limit(Number(saved) || 0, 0, 100));
    } catch {
      return 0;
    }
  }

  function setRealism(realism) {
    simulation.realism = realism;
    for (const session of sessions.values()) session.setRealism(realism);
    realismControl.value = realism;
    const label = realism + '%';
    realismControl.setAttribute('aria-valuetext', realism === 0 ? '0%，理想模型' : label);
    text('simulation-value', label);
    text('simulation-description', '当前拟真程度 ' + label);
    window.dispatchEvent(new Event('lab-realism-change'));
    if (active !== 6 && active) renderLive();
  }

  function valueText(value, field, blank = '—') {
    if (typeof value === 'number' && Number.isFinite(value)) return value.toFixed(field.places);
    if (typeof value === 'string') return value;
    return blank;
  }

  function fullLabel(field) {
    return field.name + (field.unit ? ' (' + field.unit + ')' : '');
  }

  function currentSession() {
    return sessions.get(active);
  }

  function setUnitView(view) {
    document.querySelectorAll('[data-unit-view]').forEach(tab => {
      const current = tab.dataset.unitView === view;
      tab.setAttribute('aria-selected', String(current));
      tab.tabIndex = current ? 0 : -1;
      byId('unit-view-' + tab.dataset.unitView).hidden = !current;
    });
    if (view === 'run') {
      renderRevision = -1;
      renderLive();
    }
  }

  function markCurrent(link, current) {
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  function renderDisciplineHub(discipline) {
    text('discipline-title', discipline.name);
    text('discipline-description', discipline.description);
    text('discipline-status', '筹备中 · 待补充实验指导书');
    byId('discipline-directions').replaceChildren(...discipline.directions.map(direction => {
      const item = document.createElement('li');
      item.className = 'panel';
      const title = document.createElement('h3');
      title.textContent = direction.title;
      const description = document.createElement('p');
      description.textContent = direction.description;
      item.append(title, description);
      return item;
    }));
  }

  function navigate(hash = location.hash) {
    const { discipline, lab: next } = parseHash(hash, active, activeDigital);
    const changedDiscipline = activeDiscipline !== discipline;
    const changedMachineLab = discipline === 'machines' && next !== null && active !== next;
    const changedDigitalLab = discipline === 'digital' && next !== null && activeDigital !== next;
    const changedPowerLab = discipline === 'power-electronics' && activePower !== next;
    if (!changedDiscipline && !changedMachineLab && !changedDigitalLab && !changedPowerLab) return;

    activeDiscipline = discipline;
    const showMachines = discipline === 'machines';
    const showDigital = discipline === 'digital';
    const showPower = discipline === 'power-electronics';
    const hub = byId('discipline-hub');
    hub.hidden = showMachines || showDigital || showPower;
    labNav.hidden = !showMachines;
    digitalNav.hidden = !showDigital;
    byId('digital-lab').hidden = !showDigital;
    peNav.hidden = !showPower;
    byId('pe-lab').hidden = !showPower;
    byId('machine-controls').hidden = !showMachines;
    byId('lab-six').hidden = !showMachines || next !== 6;
    byId('unit-lab').hidden = !showMachines || next === 6;
    disciplineLinks.forEach((link, index) => markCurrent(link, disciplines[index].id === discipline));
    labLinks.forEach(link => markCurrent(link, showMachines && Number(link.dataset.labLink) === next));
    digitalLinks.forEach(link => markCurrent(link, showDigital && Number(link.dataset.digitalLink) === next));

    peLinks.forEach(link => markCurrent(link, showPower && Number(link.dataset.peLink) === next));

    if (!showDigital) digitalWorkbench.hide();
    if (!showPower) peWorkbench.hide();
    if (showPower) {
      activePower = next;
      peWorkbench.show(next);
      return;
    }
    if (showDigital) {
      activeDigital = next;
      digitalWorkbench.show(next);
      return;
    }

    if (!showMachines) {
      renderDisciplineHub(disciplines.find(item => item.id === discipline));
      return;
    }

    active = next;
    for (const id of ['help-open', 'reset-open']) byId(id).hidden = next !== 6;
    for (const id of ['unit-help-open', 'unit-reset-open']) byId(id).hidden = next === 6;
    if (next === 6) return;
    if (changedMachineLab) renderStation();
    else {
      renderRevision = -1;
      renderLive();
    }
  }

  function renderStation() {
    const session = currentSession();
    const lab = labs[active];
    const spec = session.spec;
    const selectedTab = document.activeElement?.dataset?.unitTest;
    text('unit-number', '实验' + ({ 5: '五', 7: '七', 8: '八', 9: '九' })[active]);
    text('unit-title', lab.name);
    text('unit-lead', lab.description);
    text('unit-rating', lab.rating);
    text('unit-instruction', spec.instruction);
    text('unit-point', spec.point);
    text('unit-help-title', spec.label + '操作步骤');
    text('unit-help-instruction', spec.instruction);
    text('unit-help-method', spec.point);
    const tabs = Object.entries(lab.tests).map(([key, test]) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'btn quiet';
      tab.dataset.unitTest = key;
      tab.setAttribute('aria-pressed', String(key === session.test));
      tab.textContent = test.label;
      return tab;
    });
    byId('unit-tabs').replaceChildren(...tabs);
    if (selectedTab) tabs.find(tab => tab.dataset.unitTest === selectedTab)?.focus({ preventScroll: true });

    byId('unit-circuit').replaceChildren(...spec.circuit.map(label => {
      const node = document.createElement('span');
      node.textContent = label;
      return node;
    }));
    byId('unit-knobs').innerHTML = spec.controls.filter(control => !control.options || control.live)
      .map(control => controlHTML(control, session.controls[control.key])).join('');
    byId('unit-knobs').querySelectorAll('input[type=range]').forEach(ui.refreshDial);
    byId('unit-meters').innerHTML = spec.meters.map(field =>
      '<div class="readout"><div class="label">' + field.name + '</div><output data-meter="' + field.key +
      '">—</output><span class="unit">' + field.unit + '</span></div>').join('');
    outputs = new Map([...byId('unit-meters').querySelectorAll('[data-meter]')].map(output => [output.dataset.meter, output]));
    const starting = machine.startupTest(session.test);
    byId('unit-trace-wrap').hidden = session.test !== 'slip' && !starting;
    const traceName = starting ? '起动电流波形' : '定子电流包络';
    byId('unit-trace').setAttribute('aria-label', traceName + '，横轴秒，纵轴安培');
    text('unit-trace-caption', traceName + ' I (A) · t (s)');
    byId('unit-strobe').hidden = session.test !== 'strobe';

    const plotSelect = byId('unit-plot-select');
    const [, ...series] = spec.plot;
    plotSelect.hidden = series.length < 2;
    plotSelect.replaceChildren(...series.map((field, index) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = fullLabel(field);
      return option;
    }));
    yIndex = 0;
    plotSelect.value = '0';
    renderRevision = -1;
    setUnitView('wire');
    wiringPanel.show();
    renderLive();
  }

  function controlHTML(control, value) {
    const id = 'unit-value-' + control.key;
    const label = '<label for="' + id + '">' + control.name + '</label>';
    if (control.options) {
      const options = control.options.map((name, index) =>
        '<option value="' + index + '"' + (index === value ? ' selected' : '') + '>' + name + '</option>').join('');
      return '<div class="unit-knob">' + label + '<select class="unit-select" id="' + id +
        '" data-knob="' + control.key + '">' + options + '</select></div>';
    }
    const bounds = ' min="' + control.min + '" max="' + control.max + '" step="' + control.step + '" value="' + value + '"';
    return '<div class="unit-knob">' + label +
      ui.dial('<input type="range" aria-label="' + control.name + '旋钮" data-slider="' + control.key + '"' + bounds + '>') +
      '<input type="number" inputmode="decimal" id="' + id + '" data-knob="' + control.key + '"' + bounds + '>' +
      '<span class="fine">' + control.unit + '</span></div>';
  }

  function syncKnob(key, session) {
    const number = byId('unit-value-' + key);
    if (number) number.value = session.controls[key];
    const slider = byId('unit-knobs').querySelector('[data-slider="' + key + '"]');
    if (slider) {
      slider.value = session.controls[key];
      ui.refreshDial(slider);
    }
  }

  function renderLive() {
    const session = currentSession();
    if (!session) return;
    const r = session.read();
    const spec = session.spec;
    const { energized, n } = session.dynamics;
    const connected = session.connection.ready;
    const moving = !energized && n > 5;
    wiringPanel.updateLock(session);
    for (const control of spec.controls) {
      if (control.live) syncKnob(control.key, session);
    }
    for (const field of spec.meters) {
      const output = outputs.get(field.key);
      const value = valueText(r[field.key], field);
      if (output.textContent !== value) output.textContent = value;
    }
    byId('unit-circuit').dataset.state = energized ? 'energized' : connected ? 'connected' : 'off';
    byId('unit-state').dataset.tone = energized ? 'ok' : connected ? 'active' : '';
    text('unit-state', energized ? '运行中' : moving ? '减速中' : connected ? '接线就绪' : '待接线');
    text('unit-thermal', session.realism ? '绕组 ' + r.temperature.toFixed(1) + ' °C' : '理想仪表');
    text('unit-power', energized ? '断电停机' : '上电');
    byId('unit-power').classList.toggle('red', energized);
    byId('unit-power').disabled = moving;
    byId('unit-zero').disabled = energized;

    const prompt = session.guard(r);
    const c = session.collection;
    const capture = session.test === 'slip' ? '记录配对峰谷' : session.test === 'strobe' ? '记录 5 秒' : '记录读数';
    text('unit-capture', c ? '采样中' : capture);
    byId('unit-capture').disabled = Boolean(c);
    byId('unit-progress').hidden = !c;
    byId('unit-progress').value = c ? c.elapsed / c.duration : 0;
    const heatWarning = energized && session.test === 'rotorStart' && r.runTime >= 8 ? ' · 即将触发堵转过热保护' : '';
    text('unit-ready', c ? '采样剩余 ' + Math.max(0, c.duration - c.elapsed).toFixed(1) + ' s'
      : energized ? (prompt || '工况可记录。') + heatWarning : connected ? '接线就绪，可以上电。' : '请先到接线台完成各组连线。');
    if (session.test === 'slip' || machine.startupTest(session.test)) drawTrace(session);
    if (session.test === 'strobe') {
      const degrees = energized && n > 100 && !motion.matches ? -session.dynamics.angle * 90 / Math.PI : 0;
      byId('unit-disc').style.transform = 'rotate(' + degrees + 'deg)';
      text('unit-strobe-note', energized && n > 100 ? '四条标记相对同步位置后移' : '电机转动后观察频闪标记');
    }
    if (session.revision !== renderRevision) {
      renderRevision = session.revision;
      byId('unit-message').dataset.tone = session.tone;
      text('unit-message', session.feedback);
      renderTable(session);
      drawSeries(session);
    }
  }

  function renderTable(session) {
    const fields = session.spec.table;
    const allRows = session.station.rows;
    const rows = allRows.map((row, index) => {
      const tr = document.createElement('tr');
      const values = [index + 1, ...fields.map(field => valueText(row[field.key], field)), row.realism + '%', row.source ?? assist.manualSource];
      values.forEach((value, position) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        if (position >= values.length - 2) cell.className = 'unit-mode-cell';
        tr.append(cell);
      });
      return tr;
    });
    const heads = ['序号', ...fields.map(fullLabel), '拟真程度', '数据来源'].map(label => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      return th;
    });
    byId('unit-table-head').replaceChildren(...heads);
    byId('unit-table-body').replaceChildren(...rows);
    byId('unit-table-wrap').hidden = rows.length === 0;
    text('unit-count', allRows.length ? rows.length + ' 组' : '暂无记录');
    byId('unit-undo').disabled = !!session.collection || allRows.length === 0;
    byId('unit-export').disabled = allRows.length === 0;
    byId('unit-excel').disabled = allRows.length === 0;
    const summary = session.summary();
    text('unit-summary', summary);
    byId('unit-summary').hidden = !summary;
  }

  function surface(canvas) {
    const { width, height } = canvas.getBoundingClientRect();
    if (width === 0 || height === 0) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function domain(values) {
    const a = Math.min(...values);
    const b = Math.max(...values);
    const pad = a === b ? Math.max(Math.abs(a) * 0.1, 0.004) : (b - a) * 0.09;
    return [Math.max(0, a - pad), b + pad];
  }

  function drawPlot(canvas, groups, xLabel, yLabel, compact = false) {
    const view = surface(canvas);
    if (!view) return;
    const { ctx, width, height } = view;
    const points = groups.flatMap(group => group.points);
    if (points.length === 0) return;
    const [xmin, xmax] = domain(points.map(point => point[0]));
    const [ymin, ymax] = domain(points.map(point => point[1]));
    const left = 53;
    const right = width - 17;
    const top = compact ? 8 : 24;
    const bottom = height - (compact ? 22 : 39);
    const sx = value => left + (right - left) * (value - xmin) / (xmax - xmin);
    const sy = value => bottom - (bottom - top) * (value - ymin) / (ymax - ymin);
    const tick = (value, span) => value.toFixed(span >= 15 ? 0 : span >= 1.2 ? 1 : span >= 0.14 ? 2 : 3);
    ctx.font = '11px ui-monospace, monospace';
    ctx.lineWidth = 1;
    const columns = width < 330 ? 3 : 4;
    const divisions = compact ? 2 : 4;
    for (let j = 0; j <= divisions; j++) {
      const y = ymin + (ymax - ymin) * j / divisions;
      ctx.strokeStyle = '#34494d';
      ctx.beginPath();
      ctx.moveTo(left, sy(y));
      ctx.lineTo(right, sy(y));
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a8b6b7';
      ctx.fillText(tick(y, ymax - ymin), left - 7, sy(y) + 4);
    }
    for (let j = 0; j <= columns; j++) {
      const x = xmin + (xmax - xmin) * j / columns;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a8b6b7';
      ctx.fillText(tick(x, xmax - xmin), sx(x), bottom + 15);
    }
    ctx.font = '12px system-ui';
    if (!compact) {
      ctx.textAlign = 'left';
      ctx.fillText(yLabel, 8, 13);
      ctx.textAlign = 'center';
      ctx.fillText(xLabel, (left + right) / 2, height - 6);
    }
    for (const group of groups) {
      ctx.strokeStyle = group.color;
      ctx.fillStyle = group.color;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      group.points.forEach(([x, y], index) => index ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y)));
      ctx.stroke();
      if (!compact) {
        for (const [x, y] of group.points) {
          ctx.beginPath();
          ctx.arc(sx(x), sy(y), 3.8, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
  }

  function drawSeries(session) {
    const [x, ...series] = session.spec.plot;
    const y = series[yIndex];
    const rows = session.station.rows;
    const levels = [...new Set(rows.map(row => row.realism))].sort((a, b) => a - b);
    const colors = ['#efbc78', '#a6b7e0', '#e2a7b6', '#b9cc8f'];
    const groups = levels.map((realism, index) => ({
      realism,
      color: realism === 0 ? '#84dec8' : colors[index % colors.length],
      points: rows.filter(row => row.realism === realism && Number.isFinite(row[x.key]) && Number.isFinite(row[y.key]))
        .map(row => [row[x.key], row[y.key]]).sort((a, b) => a[0] - b[0])
    })).filter(group => group.points.length);
    const empty = groups.length === 0;
    const canvas = byId('unit-plot');
    canvas.hidden = empty;
    byId('unit-plot-empty').hidden = !empty;
    const legend = byId('unit-legend');
    legend.hidden = empty;
    legend.replaceChildren(...groups.map(({ realism, color }) => {
      const item = document.createElement('span');
      item.textContent = realism === 0 ? '0% 理想' : realism + '%';
      item.style.setProperty('--key', color);
      return item;
    }));
    canvas.setAttribute('aria-label', fullLabel(y) + ' 随 ' + fullLabel(x) + ' 变化。数据见本页实验记录表。');
    if (!empty) drawPlot(canvas, groups, fullLabel(x), fullLabel(y));
  }

  function drawTrace(session) {
    const canvas = byId('unit-trace');
    const origin = session.trace[0]?.time ?? 0;
    const points = session.trace.map(sample => [sample.time - origin, sample.i]);
    drawPlot(canvas, [{ color: '#84dec8', points }], '', '', true);
  }

  function exportRows(session, excel = false) {
    const columns = session.spec.table;
    const rows = session.station.rows;
    if (rows.length === 0) return;
    const headers = ['序号', ...columns.map(fullLabel), '拟真程度', '数据来源'];
    const list = rows.map((row, index) => [
      index + 1,
      ...columns.map(field => typeof row[field.key] === 'number'
        ? machine.rounded(row[field.key], field.places) : valueText(row[field.key], field, '')),
      row.realism + '%',
      row.source ?? assist.manualSource
    ]);
    const filename = '实验' + active + '_' + session.spec.label.replaceAll('/', '与') + '_仿真';
    if (excel) {
      globalThis.MachineLabExcel.save(filename, [{ name: '实验数据', headers, rows: list }]);
      return;
    }
    const csv = [headers, ...list].map(row =>
      row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')
    ).join('\r\n');
    globalThis.downloadLabCsv(csv, filename + '.csv');
  }

  function activateButton(id, action) {
    byId(id).addEventListener('click', () => {
      const session = currentSession();
      if (!session) return;
      session[action]();
      renderLive();
    });
  }

  realismControl.addEventListener('input', () => setRealism(realismControl.valueAsNumber));
  realismControl.addEventListener('change', () => {
    try {
      localStorage.setItem(storageKey, realismControl.value);
    } catch {
      // The slider also works in browsers with storage disabled.
    }
  });
  byId('simulation-info').addEventListener('click', () => byId('model-dialog').showModal());
  byId('unit-tabs').addEventListener('click', event => {
    const button = event.target.closest('[data-unit-test]');
    const session = currentSession();
    if (!button || !session || button.dataset.unitTest === session.test) return;
    session.choose(button.dataset.unitTest);
    renderStation();
  });
  byId('unit-knobs').addEventListener('input', event => {
    const input = event.target;
    if (!input.dataset.slider) return;
    const session = currentSession();
    session.control(input.dataset.slider, input.valueAsNumber);
    syncKnob(input.dataset.slider, session);
    renderLive();
  });
  byId('unit-knobs').addEventListener('change', event => {
    const input = event.target;
    const key = input.dataset.knob;
    if (!key) return;
    const session = currentSession();
    session.control(key, input instanceof HTMLSelectElement ? Number(input.value) : input.valueAsNumber);
    if (key === 'mode' && session.canWire) wiringPanel.refresh();
    syncKnob(key, session);
    renderLive();
  });
  byId('unit-plot-select').addEventListener('change', event => {
    yIndex = Number(event.target.value);
    drawSeries(currentSession());
  });
  document.querySelectorAll('[data-unit-view]').forEach(tab => {
    tab.addEventListener('click', () => setUnitView(tab.dataset.unitView));
  });
  byId('unit-wire-next').addEventListener('click', () => {
    setUnitView('run');
    byId('unit-tab-run').focus();
  });
  byId('unit-back-wire').addEventListener('click', () => {
    setUnitView('wire');
    byId('unit-tab-wire').focus();
  });
  activateButton('unit-power', 'power');
  activateButton('unit-capture', 'capture');
  activateButton('unit-undo', 'undo');
  byId('unit-zero').addEventListener('click', () => {
    const session = currentSession();
    session.zeroControls();
    for (const key of Object.keys(session.controls)) syncKnob(key, session);
    renderLive();
  });
  byId('unit-export').addEventListener('click', () => exportRows(currentSession()));
  byId('unit-excel').addEventListener('click', () => exportRows(currentSession(), true));
  byId('overview-open').addEventListener('click', () => ui.overview(active));
  ui.steps(byId('unit-steps'), false, step => {
    const session = currentSession();
    const done = assist.skip(session, step);
    for (const key of Object.keys(session.controls)) syncKnob(key, session);
    wiringPanel.refresh();
    if (step === 'connect') {
      setUnitView('wire');
      wiringPanel.notice(done ? '示范接线已接通。可前往操作台。' : session.feedback, done ? 'ok' : 'warn');
      renderLive();
    } else {
      setUnitView('run');
    }
  });
  const generateButton = byId('unit-generate');
  generateButton.addEventListener('click', () => {
    const session = currentSession();
    const rows = assist.generate(session);
    if (rows.length) {
      session.station.rows = session.station.rows.filter(row => row.source !== assist.generatedSource || row.realism !== session.realism);
      session.station.rows.push(...rows);
      session.notify('已生成 ' + rows.length + ' 组演示仿真数据。再次生成会更新当前拟真程度的自动数据。', 'ok');
    } else {
      session.notify('本次未得到可记录的演示工况，可以再试一次。', 'warn');
    }
    renderLive();
  });
  generateButton.disabled = false;
  byId('unit-help-open').addEventListener('click', () => byId('unit-help-dialog').showModal());
  byId('unit-reset-open').addEventListener('click', () => {
    const dialog = byId('unit-reset-dialog');
    dialog.returnValue = '';
    dialog.showModal();
  });
  byId('unit-reset-dialog').addEventListener('close', event => {
    if (event.currentTarget.returnValue !== 'reset' || !currentSession()) return;
    const session = createSession(active);
    session.setRealism(simulation.realism);
    sessions.set(active, session);
    renderStation();
  });

  const returnLink = byId('discipline-return');
  [...disciplineLinks, ...labLinks, ...digitalLinks, ...peLinks, returnLink].forEach(link => {
    link.addEventListener('click', event => {
      if (event.button > 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const hash = link.getAttribute('href');
      navigate(hash);
      if (link === returnLink) disciplineNav.querySelector('[aria-current="page"]').focus();
      try {
        if (location.hash !== hash) window.history.pushState(null, '', hash);
      } catch {
        // Sandboxed previews can switch stations without modifying the address bar.
      }
    });
  });
  window.addEventListener('hashchange', () => navigate());
  window.addEventListener('popstate', () => navigate());
  window.addEventListener('resize', () => {
    const session = currentSession();
    if (session && !byId('unit-lab').hidden) drawSeries(session);
  });

  function animate(now) {
    const dt = machine.limit((now - beforeFrame) / 1000, 0, 0.09);
    beforeFrame = now;
    for (const session of sessions.values()) {
      if (session.dynamics.energized || session.dynamics.n > 0 || session.dynamics.heat > 0.025) session.advance(dt);
    }
    if (!byId('unit-lab').hidden && now - beforeRender >= 105) {
      beforeRender = now;
      renderLive();
    }
    requestAnimationFrame(animate);
  }

  setRealism(savedRealism());
  navigate();
  requestAnimationFrame(animate);
})();
