(() => {
  'use strict';

  const logic = globalThis.DigitalLab;
  const dwiring = globalThis.DigitalLabWiring;
  const wiring = globalThis.MachineLabWiring;
  const byId = id => document.getElementById(id);

  function text(id, value) {
    const el = byId(id);
    if (el && el.textContent !== value) el.textContent = value;
  }

  function createStation(labId, testKey) {
    const groups = Object.keys(dwiring.layouts[labId][testKey].groups);
    return {
      powered: false,
      state: { enBar: 0, a2: 0, a1: 0, a0: 0, a: 0, b: 0, c: 0, step: 0, seqIndex: 0 },
      running: false,
      rows: [],
      wiring: { leads: Object.fromEntries(groups.map(k => [k, []])) },
      wireHistory: [],
      connection: null
    };
  }

  const sessions = new Map([14, 26].map(labId => {
    const lab = logic.labs[labId];
    return [labId, {
      labId,
      test: lab.first,
      stations: Object.fromEntries(Object.keys(lab.tests).map(k => [k, createStation(labId, k)])),
      feedback: '',
      tone: ''
    }];
  }));

  let activeLab = 14;
  let visible = false;
  let groupKey = '';
  let selectedPort = null;
  let selectedColor = 'red';
  let checkedWiring = false;
  let timer = null;

  const board = byId('dig-wire-board');
  const wireTabs = byId('dig-wire-tabs');
  const wireGroups = byId('dig-wire-groups');

  function currentSession() { return sessions.get(activeLab); }
  function currentLab() { return logic.labs[activeLab]; }
  function currentSpec() { return currentLab().tests[currentSession().test]; }
  function currentStation() { return currentSession().stations[currentSession().test]; }
  function currentLayout() { return dwiring.layouts[activeLab][currentSession().test]; }

  function getConnection() {
    const st = currentStation();
    return st.connection ??= dwiring.evaluate(currentLayout(), st.wiring);
  }

  function setWireNotice(msg = '', tone = '') {
    const el = byId('dig-wire-feedback');
    el.textContent = msg;
    el.dataset.tone = tone;
  }

  function setRunMessage(msg = '', tone = '') {
    const s = currentSession();
    s.feedback = msg;
    s.tone = tone;
    const el = byId('dig-message');
    el.textContent = msg;
    el.dataset.tone = tone;
  }

  function stopClock() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    const st = currentStation();
    if (st) st.running = false;
  }

  function setView(view) {
    document.querySelectorAll('[data-dig-view]').forEach(tab => {
      const current = tab.dataset.digView === view;
      tab.setAttribute('aria-selected', String(current));
      tab.tabIndex = current ? 0 : -1;
      byId('dig-view-' + tab.dataset.digView).hidden = !current;
    });
    if (view === 'wire') {
      requestAnimationFrame(redrawWires);
    } else {
      renderRun();
    }
  }

  function redrawWires() {
    if (!visible || !groupKey) return;
    const st = currentStation();
    const res = getConnection().groups[groupKey];
    if (!res) return;
    wiring.drawWires(board, st.wiring.leads[groupKey], selectedPort, checkedWiring ? res.bad : []);
  }

  function refreshWiring() {
    if (!groupKey) return;
    const st = currentStation();
    const layout = currentLayout();
    const spec = layout.groups[groupKey];
    const conn = getConnection();
    const result = conn.groups[groupKey];
    const leads = st.wiring.leads[groupKey];
    const name = id => spec.ports.get(id).name;
    const route = (a, b, opts) => wiring.routeItem(name(a) + ' ↔ ' + name(b), opts);
    const locked = st.powered;
    if (locked) selectedPort = null;

    wiring.updateJacks(board, leads, selectedPort, locked);
    text('dig-wire-selection', locked ? '请先在操作台断开 +5 V 电源，再改线。'
      : selectedPort ? '已选 ' + name(selectedPort) + '。请点另一引脚。' : '请选择起始引脚。');

    let matched = 0;
    let total = 0;
    for (const row of wireGroups.children) {
      const state = conn.groups[row.dataset.digGroup];
      const req = state.variant.pairs.length;
      matched += state.matched;
      total += req;
      row.dataset.ready = state.ready;
      row.querySelector('output').textContent = state.ready ? '接通 ✓' : state.matched + ' / ' + req;
    }
    byId('dig-wire-progress').style.width = (total ? (matched / total * 100) : 0) + '%';
    text('dig-wire-count', matched + ' / ' + total + ' 处连接已接通');
    byId('dig-wire-undo').disabled = locked || !st.wireHistory.length;
    byId('dig-wire-clear').disabled = locked || leads.length === 0;
    byId('dig-wire-example').disabled = locked;

    const listItems = leads.map(([a, b], index) => {
      const item = route(a, b, { index, bad: checkedWiring && result.bad.includes(index) });
      item.querySelector('button').disabled = locked;
      return item;
    });
    if (!listItems.length) {
      const empty = document.createElement('li');
      empty.textContent = '本组还没有接线。';
      listItems.push(empty);
    }
    byId('dig-wire-list').replaceChildren(...listItems);
    byId('dig-wire-routes').replaceChildren(...result.variant.pairs.map(([a, b]) =>
      route(a, b, { connected: result.actual(a) === result.actual(b) })
    ));
    redrawWires();
  }

  function chooseWireGroup(key) {
    const layout = currentLayout();
    groupKey = key;
    selectedPort = null;
    const spec = layout.groups[key];
    wiring.renderBoard(board, spec.racks, id => spec.ports.get(id).name);
    byId('dig-wire-scroll').scrollLeft = 0;
    for (const tab of wireTabs.children) {
      const active = tab.dataset.digGroup === key;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    text('dig-wire-notes', spec.note);
    refreshWiring();
  }

  function showWiringPanel() {
    const layout = currentLayout();
    const entries = Object.entries(layout.groups);
    const tabs = [];
    const rows = [];
    for (const [key, spec] of entries) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'subtab';
      tab.dataset.digGroup = key;
      tab.setAttribute('role', 'tab');
      tab.textContent = spec.label;
      tabs.push(tab);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'group-row';
      row.dataset.digGroup = key;
      row.append(spec.label, document.createElement('output'));
      rows.push(row);
    }
    wireTabs.replaceChildren(...tabs);
    wireGroups.replaceChildren(...rows);
    text('dig-wiring-reference', layout.reference);
    checkedWiring = false;
    setWireNotice('');
    chooseWireGroup(entries[0][0]);
  }

  function mutateWiring(nextLeads, remember = true) {
    const st = currentStation();
    if (st.powered) {
      setWireNotice('请先在操作台断开电源再改线。', 'warn');
      return false;
    }
    if (remember) {
      st.wireHistory.push(st.wiring);
      if (st.wireHistory.length > 80) st.wireHistory.shift();
    }
    st.wiring = { leads: nextLeads };
    st.connection = null;
    const conn = getConnection();
    for (const grp of Object.values(conn.groups)) {
      if (grp.ready && grp.variant.settings) Object.assign(st.state, grp.variant.settings);
    }
    refreshWiring();
    return true;
  }

  function drawScope() {
    const canvas = byId('dig-scope');
    const spec = currentSpec();
    if (spec.mode !== 'dynamic') return;
    const surface = wiring.canvasSurface(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;
    const st = currentStation();
    const frames = logic.sequenceWaveform(currentSession().test, st.state.seqIndex);
    const channels = [
      { key: 'q3', label: 'Q3', color: '#f0646b' },
      { key: 'q2', label: 'Q2', color: '#f2cb61' },
      { key: 'q1', label: 'Q1', color: '#5ba6ee' },
      { key: 'y', label: activeLab === 14 ? 'Y' : 'L(Y)', color: '#65cc8b' }
    ];
    const padLeft = 48;
    const padRight = 14;
    const padTop = 14;
    const padBottom = 24;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const stepW = plotW / 8;
    const laneH = plotH / channels.length;

    // Grid and active beat highlight
    const activeBeat = st.state.step % 8;
    if (st.powered) {
      ctx.fillStyle = 'rgba(132, 222, 200, 0.10)';
      ctx.fillRect(padLeft + activeBeat * stepW, padTop, stepW, plotH);
    }
    ctx.strokeStyle = '#2c3d41';
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, monospace';
    for (let i = 0; i <= 8; i++) {
      const x = padLeft + i * stepW;
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + plotH);
      ctx.stroke();
      if (i < 8) {
        ctx.fillStyle = st.powered && i === activeBeat ? '#84dec8' : '#8ea0a3';
        ctx.textAlign = 'center';
        ctx.fillText('t' + i, x + stepW / 2, height - 6);
      }
    }

    channels.forEach((ch, idx) => {
      const top = padTop + idx * laneH;
      const highY = top + laneH * 0.24;
      const lowY = top + laneH * 0.78;
      ctx.fillStyle = ch.color;
      ctx.textAlign = 'right';
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillText(ch.label, padLeft - 8, top + laneH * 0.56);

      ctx.strokeStyle = st.powered ? ch.color : '#526569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const val = st.powered ? frames[i][ch.key] : 0;
        const y = val ? highY : lowY;
        const x0 = padLeft + i * stepW;
        const x1 = x0 + stepW;
        if (i === 0) ctx.moveTo(x0, y);
        else ctx.lineTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
    });
  }

  function renderRun() {
    const s = currentSession();
    const spec = currentSpec();
    const st = currentStation();
    const conn = getConnection();
    const out = st.powered ? logic.evaluate(activeLab, s.test, st.state) : null;

    const stateEl = byId('dig-state');
    stateEl.dataset.tone = st.powered ? 'ok' : conn.ready ? 'active' : '';
    text('dig-state', st.powered ? '+5 V 已上电' : conn.ready ? '接线就绪' : '待接线');

    const powerBtn = byId('dig-power');
    text('dig-power', st.powered ? '断开电源' : '接通 +5 V 电源');
    powerBtn.classList.toggle('red', st.powered);

    const switchWrap = byId('dig-switches');
    const dynamicWrap = byId('dig-dynamic-bar');
    const scopeWrap = byId('dig-scope-wrap');

    if (spec.mode === 'static') {
      switchWrap.hidden = false;
      dynamicWrap.hidden = true;
      scopeWrap.hidden = true;
      switchWrap.innerHTML = spec.switches.map(sw => {
        const val = st.state[sw.key] ? 1 : 0;
        return '<button type="button" class="dig-switch" data-dig-sw="' + sw.key + '" aria-pressed="' + Boolean(val) + '">' +
          '<span class="dig-sw-name">' + sw.label + '</span>' +
          '<strong class="dig-sw-val">' + val + '</strong>' +
          '<span class="fine">' + sw.hint + '</span></button>';
      }).join('');
    } else {
      switchWrap.hidden = true;
      dynamicWrap.hidden = false;
      scopeWrap.hidden = false;
      byId('dig-seq-select-wrap').hidden = !spec.hasSeqPreset;
      if (spec.hasSeqPreset) {
        const sel = byId('dig-seq-select');
        if (sel.options.length !== logic.seqPresets.length) {
          sel.replaceChildren(...logic.seqPresets.map((p, i) => new Option(p.name, String(i))));
        }
        sel.value = String(st.state.seqIndex);
      }
      text('dig-clock-toggle', st.running ? '暂停扫描' : '自动扫描');
      byId('dig-clock-toggle').disabled = !st.powered;
      byId('dig-clock-step').disabled = !st.powered;
      text('dig-beat-readout', st.powered ? '当前节拍 t' + (st.state.step % 8) : '未上电');
    }

    const leds = byId('dig-leds');
    leds.innerHTML = spec.leds.map(led => {
      const high = Boolean(out && out[led.key]);
      const valText = out ? String(out[led.key]) : '—';
      return '<div class="dig-led" data-high="' + high + '">' +
        '<span class="dig-led-bulb" aria-hidden="true"></span>' +
        '<div><div class="label">' + led.label + '</div><output>' + valText + '</output></div></div>';
    }).join('');

    text('dig-ready', st.powered
      ? (spec.mode === 'static' ? '拨动 0/1 开关后点击「记录当前状态」。' : '运行示波器观察波形，可记录当前节拍或一键记录全周期。')
      : conn.ready ? '接线就绪，请先接通 +5 V 电源。' : '请先在接线台完成各组引脚连线。');

    if (spec.mode === 'dynamic') requestAnimationFrame(drawScope);
    renderTable();
  }

  function renderTable() {
    const spec = currentSpec();
    const st = currentStation();
    const rows = st.rows;
    const heads = ['序号', ...spec.columns.map(c => c.label), '数据来源'].map(label => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      return th;
    });
    byId('dig-table-head').replaceChildren(...heads);
    const bodyRows = rows.map((row, index) => {
      const tr = document.createElement('tr');
      const vals = [index + 1, ...spec.columns.map(c => row[c.key] ?? '—'), row.source ?? logic.manualSource];
      vals.forEach((v, i) => {
        const td = document.createElement('td');
        td.textContent = String(v);
        if (i === vals.length - 1) td.className = 'unit-mode-cell';
        tr.append(td);
      });
      return tr;
    });
    byId('dig-table-body').replaceChildren(...bodyRows);
    byId('dig-table-wrap').hidden = rows.length === 0;
    text('dig-count', rows.length ? rows.length + ' 组' : '暂无记录');
    byId('dig-undo').disabled = rows.length === 0;
    byId('dig-export').disabled = rows.length === 0;
    byId('dig-excel').disabled = rows.length === 0;
  }

  function renderStation() {
    stopClock();
    const lab = currentLab();
    const s = currentSession();
    const spec = currentSpec();
    text('dig-number', lab.number);
    text('dig-title', lab.name);
    text('dig-lead', lab.description);
    text('dig-rating', lab.rating);
    text('dig-instruction', spec.instruction);
    text('dig-point', spec.point);

    const tabs = Object.entries(lab.tests).map(([key, item]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn quiet';
      btn.dataset.digTest = key;
      btn.setAttribute('aria-pressed', String(key === s.test));
      btn.textContent = item.label;
      return btn;
    });
    byId('dig-tabs').replaceChildren(...tabs);
    setRunMessage(s.feedback, s.tone);
    showWiringPanel();
    setView('wire');
    renderRun();
  }

  function show(labId) {
    visible = true;
    if (logic.labs[labId]) activeLab = labId;
    renderStation();
  }

  function hide() {
    visible = false;
    stopClock();
  }

  function openOverview() {
    const guide = currentLab().guide;
    const node = byId('lab-overview');
    node.querySelector('h2').textContent = guide.title;
    node.querySelector('[data-principle]').textContent = guide.principle;
    node.querySelector('[data-analysis]').textContent = guide.analysis;
    node.querySelector('ol').replaceChildren(...guide.steps.map(step => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    }));
    node.showModal();
  }

  function exportRows(excel = false) {
    const spec = currentSpec();
    const st = currentStation();
    if (!st.rows.length) return;
    const headers = ['序号', ...spec.columns.map(c => c.label), '数据来源'];
    const list = st.rows.map((row, idx) => [
      idx + 1,
      ...spec.columns.map(c => row[c.key] ?? ''),
      row.source ?? logic.manualSource
    ]);
    const filename = '实验' + activeLab + '_' + spec.label.replaceAll(/[\/·\s=]+/g, '_') + '_数电仿真';
    if (excel) {
      globalThis.MachineLabExcel.save(filename, [{ name: '真值表数据', headers, rows: list }]);
      return;
    }
    const csv = [headers, ...list].map(r => r.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    globalThis.downloadLabCsv(csv, filename + '.csv');
  }

  function wireExampleAndSync() {
    const st = currentStation();
    const ex = dwiring.example(currentLayout(), { seqIndex: st.state.seqIndex });
    if (mutateWiring(ex.leads)) {
      checkedWiring = false;
      setWireNotice('示范线已按芯片引脚接通，可前往「操作与记录」。', 'ok');
      return true;
    }
    return false;
  }

  function handleSkipStep(step) {
    const st = currentStation();
    const spec = currentSpec();
    if (step === 'connect') {
      if (st.powered) { st.powered = false; stopClock(); }
      wireExampleAndSync();
      setView('wire');
      renderRun();
      return;
    }
    if (!getConnection().ready) {
      if (st.powered) { st.powered = false; stopClock(); }
      wireExampleAndSync();
    }
    if (step === 'power') {
      st.powered = true;
      setView('run');
      setRunMessage('已接通 +5 V 逻辑电源。', 'ok');
      renderRun();
      return;
    }
    if (step === 'record') {
      st.powered = true;
      setView('run');
      const row = logic.evaluate(activeLab, currentSession().test, st.state);
      st.rows.push({ ...row, source: logic.assistedSource });
      if (spec.mode === 'dynamic') st.state.step = (st.state.step + 1) % 8;
      setRunMessage('已通过步骤辅助记录第 ' + st.rows.length + ' 组。', 'ok');
      renderRun();
      return;
    }
    if (step === 'stop') {
      stopClock();
      st.powered = false;
      setView('run');
      setRunMessage('已断开 +5 V 电源并停止扫描。', 'ok');
      renderRun();
    }
  }

  // Event listeners
  byId('dig-tabs').addEventListener('click', event => {
    const btn = event.target.closest('[data-dig-test]');
    if (!btn || btn.dataset.digTest === currentSession().test) return;
    stopClock();
    currentStation().powered = false;
    currentSession().test = btn.dataset.digTest;
    currentSession().feedback = '';
    renderStation();
  });

  document.querySelectorAll('[data-dig-view]').forEach(tab => {
    tab.addEventListener('click', () => setView(tab.dataset.digView));
  });
  byId('dig-wire-next').addEventListener('click', () => { setView('run'); byId('dig-tab-run').focus(); });
  byId('dig-back-wire').addEventListener('click', () => { setView('wire'); byId('dig-tab-wire').focus(); });
  byId('dig-overview-open').addEventListener('click', openOverview);

  wireTabs.addEventListener('click', e => {
    const tab = e.target.closest('[data-dig-group]');
    if (tab) chooseWireGroup(tab.dataset.digGroup);
  });
  wireGroups.addEventListener('click', e => {
    const row = e.target.closest('[data-dig-group]');
    if (row) chooseWireGroup(row.dataset.digGroup);
  });

  byId('dig-wire-colors').addEventListener('click', e => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    selectedColor = btn.dataset.color;
    byId('dig-wire-colors').querySelectorAll('[data-color]').forEach(item =>
      item.setAttribute('aria-pressed', String(item === btn))
    );
  });

  board.addEventListener('click', e => {
    const btn = e.target.closest('[data-terminal]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.terminal;
    if (!selectedPort) {
      selectedPort = id;
      refreshWiring();
      return;
    }
    if (selectedPort === id) {
      selectedPort = null;
      refreshWiring();
      return;
    }
    const st = currentStation();
    const cur = st.wiring.leads[groupKey];
    const dup = cur.some(([a, b]) => (a === selectedPort && b === id) || (a === id && b === selectedPort));
    if (dup) {
      selectedPort = null;
      setWireNotice('这两个引脚已经连通。', 'warn');
      refreshWiring();
      return;
    }
    const next = { ...st.wiring.leads, [groupKey]: [...cur, [selectedPort, id, selectedColor]] };
    selectedPort = null;
    checkedWiring = false;
    mutateWiring(next);
    setWireNotice('');
  });

  byId('dig-wire-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-remove]');
    if (!btn || btn.disabled) return;
    const idx = Number(btn.dataset.remove);
    const st = currentStation();
    const next = { ...st.wiring.leads, [groupKey]: st.wiring.leads[groupKey].filter((_, i) => i !== idx) };
    checkedWiring = false;
    mutateWiring(next);
  });

  byId('dig-wire-undo').addEventListener('click', () => {
    const st = currentStation();
    const prev = st.wireHistory.at(-1);
    if (!prev || st.powered) return;
    st.wireHistory.pop();
    st.wiring = prev;
    st.connection = null;
    checkedWiring = false;
    refreshWiring();
  });

  byId('dig-wire-clear').addEventListener('click', () => {
    const st = currentStation();
    if (st.powered || !st.wiring.leads[groupKey].length) return;
    checkedWiring = false;
    mutateWiring({ ...st.wiring.leads, [groupKey]: [] });
    setWireNotice('已清空本组连线。');
  });

  byId('dig-wire-example').addEventListener('click', wireExampleAndSync);

  byId('dig-wire-check').addEventListener('click', () => {
    checkedWiring = true;
    const conn = getConnection();
    refreshWiring();
    if (conn.ready) setWireNotice('全部引脚接线正确，可以前往「操作与记录」上电。', 'ok');
    else setWireNotice('仍有缺失或错误连线，已用虚线标出并可在下方接线表中核对。', 'warn');
  });

  byId('dig-power').addEventListener('click', () => {
    const st = currentStation();
    if (st.powered) {
      stopClock();
      st.powered = false;
      setRunMessage('已断开 +5 V 逻辑电源。', 'ok');
      refreshWiring();
      renderRun();
      return;
    }
    if (!getConnection().ready) {
      setRunMessage('请先在接线台完成各组引脚连线并检查通过。', 'warn');
      return;
    }
    st.powered = true;
    setRunMessage('已接通 +5 V 电源，可以拨动开关或运行示波器。', 'ok');
    refreshWiring();
    renderRun();
  });

  byId('dig-switches').addEventListener('click', e => {
    const btn = e.target.closest('[data-dig-sw]');
    if (!btn) return;
    const st = currentStation();
    const key = btn.dataset.digSw;
    st.state[key] = st.state[key] ? 0 : 1;
    renderRun();
  });

  byId('dig-seq-select').addEventListener('change', e => {
    const st = currentStation();
    const nextIdx = Number(e.target.value);
    st.state.seqIndex = nextIdx;
    // Sync wiring to match selected sequence preset if already wired with example
    if (!st.powered && getConnection().ready) {
      const ex = dwiring.example(currentLayout(), { seqIndex: nextIdx });
      mutateWiring(ex.leads, false);
    }
    setRunMessage('已切换至 ' + logic.seqPresets[nextIdx].name + '。', 'ok');
    renderRun();
  });

  byId('dig-clock-step').addEventListener('click', () => {
    const st = currentStation();
    if (!st.powered) return;
    st.state.step = (st.state.step + 1) % 8;
    renderRun();
  });

  byId('dig-clock-toggle').addEventListener('click', () => {
    const st = currentStation();
    if (!st.powered) return;
    if (st.running) {
      stopClock();
      renderRun();
      return;
    }
    st.running = true;
    timer = setInterval(() => {
      st.state.step = (st.state.step + 1) % 8;
      renderRun();
    }, 650);
    renderRun();
  });

  byId('dig-capture').addEventListener('click', () => {
    const st = currentStation();
    if (!st.powered) {
      setRunMessage('请先完成接线并接通 +5 V 电源后再记录。', 'warn');
      return;
    }
    const row = logic.evaluate(activeLab, currentSession().test, st.state);
    st.rows.push({ ...row, source: logic.manualSource });
    setRunMessage('已记录第 ' + st.rows.length + ' 组。', 'ok');
    renderRun();
  });

  byId('dig-generate').addEventListener('click', () => {
    const st = currentStation();
    const generated = logic.generateTruthTable(activeLab, currentSession().test, st.state.seqIndex)
      .map(r => ({ ...r, source: logic.generatedSource }));
    st.rows = st.rows.filter(r => r.source !== logic.generatedSource);
    st.rows.push(...generated);
    setRunMessage('已生成全套 ' + generated.length + ' 组示范真值表/周期记录。', 'ok');
    renderRun();
  });

  byId('dig-undo').addEventListener('click', () => {
    const st = currentStation();
    if (!st.rows.length) return;
    st.rows.pop();
    setRunMessage('已撤销最后一条记录。');
    renderRun();
  });

  byId('dig-export').addEventListener('click', () => exportRows(false));
  byId('dig-excel').addEventListener('click', () => exportRows(true));

  // Build step rail
  const digStepList = [
    ['connect', '芯片接线'], ['power', '接通电源'], ['record', '采样记录'], ['stop', '断电收尾']
  ];
  const stepRoot = byId('dig-steps');
  for (const [key, title] of digStepList) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn quiet';
    btn.textContent = '跳过此步';
    btn.setAttribute('aria-label', '跳过此步 · ' + title);
    btn.addEventListener('click', () => handleSkipStep(key));
    li.append(strong, btn);
    stepRoot.append(li);
  }

  window.addEventListener('resize', () => {
    if (!visible) return;
    if (!byId('dig-view-wire').hidden) redrawWires();
    if (!byId('dig-view-run').hidden && currentSpec().mode === 'dynamic') drawScope();
  });

  globalThis.DigitalWorkbench = Object.freeze({ show, hide, currentLabId: () => activeLab });
})();
