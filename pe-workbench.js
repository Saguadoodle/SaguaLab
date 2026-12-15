(() => {
  'use strict';

  const { labs, waves, simulate } = globalThis.PowerElectronicsLab;
  const topology = globalThis.PowerElectronicsWiring;
  const wiring = globalThis.MachineLabWiring;
  const ui = globalThis.MachineLabUi;
  const root = document.getElementById('pe-lab');
  if (!root) return;
  const get = id => document.getElementById('pe-' + id);
  const traces = ['#65e6c4', '#ffcf77'];
  const referenceColor = '#b4bac9';
  const colorLabels = { red: '红', yellow: '黄', blue: '蓝', green: '绿', black: '黑' };
  const sessions = new Map();
  let activeLab;
  let spec;
  let state;
  let layout;

  root.innerHTML = `
    <div class="intro"><div><h1 id="pe-title"></h1><p class="lead" id="pe-note"></p></div></div>
    <nav class="unit-tabs" id="pe-tests" aria-label="电力电子实验分项"></nav>
    <details class="panel guided" id="pe-guide">
      <summary>步骤导航与辅助</summary>
      <ol class="step-rail">
        <li><span>按接线参考表连线并检查</span><button class="btn quiet" type="button" data-pe-skip="wire" aria-label="跳过此步：接线">跳过此步</button></li>
        <li><span>合上电源，调节参数并观察波形</span><button class="btn quiet" type="button" data-pe-skip="power" aria-label="跳过此步：上电">跳过此步</button></li>
        <li><span>记录当前工况或改变参数继续测量</span><button class="btn quiet" type="button" data-pe-skip="record" aria-label="跳过此步：记录">跳过此步</button></li>
      </ol>
    </details>
    <nav class="tabs" aria-label="电力电子工作区">
      <button class="tab" id="pe-tab-wire" type="button">挂件接线台</button>
      <button class="tab" id="pe-tab-run" type="button">操作与记录</button>
    </nav>
    <div id="pe-view-wire">
      <div class="wire-layout unit-wiring">
        <section class="panel">
          <h2>挂件端子</h2>
          <p class="fine">依次选择两个端子接线。</p>
          <div class="wire-scroll" tabindex="0" aria-label="挂件端子区，可横向滚动">
            <div class="wire-board" id="pe-board"><canvas class="wire-layer" aria-hidden="true"></canvas></div>
          </div>
          <div class="wire-bar">
            <div class="wire-colors" id="pe-colors" role="group" aria-label="导线颜色"></div>
            <p class="selection fine" id="pe-selection" aria-live="polite"></p>
            <div class="wire-actions">
              <button class="btn quiet" id="pe-wire-undo" type="button">撤销上一步</button>
              <button class="btn quiet" id="pe-wire-clear" type="button">清空导线</button>
            </div>
          </div>
          <details class="wire-list-box"><summary>已接导线</summary><ul class="route-list" id="pe-leads"></ul></details>
        </section>
        <aside class="panel side">
          <h2>接线检查</h2>
          <p class="fine" id="pe-wire-note"></p>
          <p class="fine" id="pe-progress"></p>
          <button class="btn wide" id="pe-check" type="button">检查接线</button>
          <button class="btn primary wide" id="pe-wire-next" type="button">前往操作台</button>
          <p class="notice" id="pe-wire-status" role="status"></p>
          <button class="btn quiet wide" id="pe-example" type="button">接入示范线</button>
          <details id="pe-reference"><summary>查看分组接线参考表</summary><div id="pe-routes"></div></details>
        </aside>
      </div>
    </div>
    <div id="pe-view-run" hidden>
      <div class="unit-grid pe-run-grid">
        <section class="panel unit-panel">
          <h2>电源与参数</h2>
          <p class="fine" id="pe-power-note"></p>
          <div class="actions">
            <button class="btn primary" id="pe-power" type="button"></button>
            <button class="btn" id="pe-main" type="button" hidden></button>
          </div>
          <p class="notice" id="pe-run-status" role="status"></p>
          <p class="notice pe-overcurrent" id="pe-overcurrent" role="status" hidden>Iₒ 超过 200 mA。请提高负载电阻或降低母线电压。</p>
          <label class="pe-realism" for="pe-realism">拟真程度 <output id="pe-realism-value"></output>
            <input type="range" id="pe-realism" min="0" max="100" step="1" value="0">
          </label>
          <div class="pe-knobs" id="pe-knobs"></div>
        </section>
        <section class="panel unit-panel">
          <h2>双踪示波器</h2>
          <div class="pe-scope-controls">
            <label>通道组合 <select class="unit-select" id="pe-channels"></select></label>
            <label id="pe-timebase-label">时基
              <select class="unit-select" id="pe-timebase">
                <option value="signal">两个信号周期</option><option value="carrier">四个载波周期</option>
              </select>
            </label>
          </div>
          <div id="pe-legend" class="pe-legend"></div>
          <canvas class="pe-scope" id="pe-scope" role="img" aria-label="两通道共用时间轴的示波器波形"></canvas>
          <div class="pe-meters" id="pe-meters" aria-live="polite"></div>
        </section>
      </div>
      <section class="panel unit-panel pe-records">
        <div class="unit-head"><h2 id="pe-table-title"></h2><span class="fine" id="pe-count"></span></div>
        <div class="actions">
          <button class="btn primary" id="pe-capture" type="button">记录当前工况</button>
          <button class="btn quiet" id="pe-generate" type="button">生成全套示范表</button>
          <button class="btn quiet" id="pe-undo" type="button">撤销记录</button>
          <button class="btn quiet" id="pe-excel" type="button">下载 Excel (.xlsx)</button>
          <button class="btn quiet" id="pe-csv" type="button">导出 CSV</button>
        </div>
        <p class="notice" id="pe-record-status" role="status"></p>
        <div class="table-scroll" id="pe-table-wrap" tabindex="0" aria-label="实验记录表，可横向滚动">
          <table><thead><tr id="pe-table-head"></tr></thead><tbody id="pe-table-body"></tbody></table>
        </div>
        <div id="pe-curve-wrap">
          <h3 id="pe-curve-title"></h3>
          <p class="fine">虚线为当前参数的理论曲线，圆点为已记录工况。</p>
          <canvas class="pe-curve" id="pe-curve" role="img" aria-label="实验记录与理论特性曲线"></canvas>
        </div>
      </section>
    </div>`;

  const board = get('board');
  const terminals = event => event.target.closest('[data-terminal]');
  const fieldLabel = ({ label, unit }) => label + (unit ? ' (' + unit + ')' : '');
  const create = (tag, value) => Object.assign(document.createElement(tag), { textContent: value });
  const text = (id, value) => { get(id).textContent = value; };
  const fmt = value => typeof value === 'number' ? String(Number(value.toFixed(4))) : value ?? '—';
  const splitPower = () => activeLab === 9 || activeLab === 10;
  const controlOnly = () => spec.key === 'control' || spec.key === 'chopper-pwm';
  const needsMain = () => splitPower() && !controlOnly();
  const mainReady = () => state.power && (!needsMain() || state.main);

  function createState(test) {
    return {
      values: Object.fromEntries(test.controls.map(c => [c.key, c.value])),
      rows: [], leads: [], history: [], color: 'red', selected: null, checked: false,
      power: false, main: false, realism: 0, channels: 0, timebase: test.key === 'control' ? 'carrier' : 'signal'
    };
  }

  function renderStation() {
    layout = topology.layouts[spec.key];
    text('note', spec.note);
    text('wire-note', layout.note);
    text('wire-status', '');
    text('run-status', '');
    text('record-status', '');
    get('reference').open = false;

    for (const button of get('tests').children) {
      button.setAttribute('aria-pressed', String(button.dataset.test === spec.key));
    }
    wiring.renderBoard(board, layout.racks, topology.nameOf);
    get('knobs').innerHTML = spec.controls.map(control => {
      const { key, min, max, step } = control;
      const bounds = `min="${min}" max="${max}" step="${step}" value="${state.values[key]}" data-control="${key}"`;
      return `<div class="unit-knob"><label for="pe-value-${key}">${fieldLabel(control)}</label>` +
        ui.dial(`<input type="range" ${bounds} aria-label="${control.label}旋钮">`) +
        `<input type="number" id="pe-value-${key}" ${bounds}></div>`;
    }).join('');
    get('knobs').querySelectorAll('input[type=range]').forEach(ui.refreshDial);
    get('realism').value = state.realism;
    get('channels').replaceChildren(...spec.channels.map((pair, index) =>
      Object.assign(create('option', pair.map(key => waves[key][0]).join(' / ')), { value: index })));
    get('channels').value = state.channels;
    get('timebase').value = state.timebase;
    get('timebase-label').hidden = activeLab !== 10;
    text('table-title', spec.table);
    get('curve-wrap').hidden = !spec.curve;
    if (spec.curve) text('curve-title', spec.curve.y + ' 与 ' + spec.curve.x + ' 的关系');
    setView('wire');
    refreshRecords();
  }

  function setView(view) {
    for (const key of ['wire', 'run']) {
      get('view-' + key).hidden = view !== key;
      get('tab-' + key).setAttribute('aria-pressed', String(view === key));
    }
    if (view === 'wire') refreshWiring();
    else refreshRun();
  }

  function routeLabel([a, b]) {
    return topology.nameOf(a) + ' ↔ ' + topology.nameOf(b);
  }

  function refreshWiring() {
    const result = topology.check(layout, state.leads);
    const total = result.variant.pairs.length;
    text('progress', '已接通 ' + result.matched + ' / ' + total + '，异常导线 ' + result.bad.length + ' 根');
    text('selection', state.selected ? '已选 ' + topology.nameOf(state.selected) : '未选择端子');
    for (const button of get('colors').children) {
      button.setAttribute('aria-pressed', String(button.dataset.color === state.color));
    }
    get('wire-undo').disabled = !state.history.length;
    get('wire-clear').disabled = !state.leads.length;
    wiring.updateJacks(board, state.leads, state.selected);
    wiring.drawWires(board, state.leads, state.selected, state.checked ? result.bad : []);
    get('leads').replaceChildren(...state.leads.map((lead, index) =>
      wiring.routeItem(routeLabel(lead), { index, bad: state.checked && result.bad.includes(index) })));
    get('routes').replaceChildren(...layout.groups.map(group => {
      const list = document.createElement('ul');
      list.className = 'route-list';
      list.append(...group.pairs.map(lead => wiring.routeItem(routeLabel(lead), {
        connected: result.actual(lead[0]) === result.actual(lead[1])
      })));
      const section = document.createElement('section');
      section.append(create('h3', group.label), list);
      return section;
    }));
  }

  function leadChange(leads, remember = true) {
    if (remember) state.history.push(state.leads);
    state.leads = leads;
    state.selected = null;
    state.checked = false;
    state.power = false;
    state.main = false;
    text('wire-status', '接线已更改，请重新检查。');
    text('run-status', '');
    refreshWiring();
  }

  function checkWiring() {
    const { valid, bad } = topology.check(layout, state.leads);
    state.checked = true;
    text('wire-status', valid ? '接线通过，可以上电。' : bad.length
      ? needsMain() && activeLab === 9 ? '发现异常导线，请核对接线参考表及 C1/C2 电解电容极性。' : '发现异常导线，请核对接线参考表。'
      : '回路尚未接通，请补齐导线。');
    refreshWiring();
    return valid;
  }

  function refreshRun() {
    const spwm = activeLab === 10;
    const testMode = controlOnly();
    const signalOnly = testMode || spec.key === 'trigger';
    text('power-note', activeLab === 9 ? (testMode ? '测试档 · 仅接通 DJK20 控制电源，主电路断开' :
      '先接通控制电源，再合上主电路。母线限值 50 V，负载电流限值 200 mA。') :
      spwm ? (testMode ? '测试档 · 180 Hz · 主电路断开' : '运行档 · 10 kHz · 控制电源与主电路分开合闸') :
      signalOnly ? '仅合上触发控制电源' : '合上电源前，请完成接线检查。');
    get('main').hidden = !splitPower();
    get('main').disabled = testMode || !state.power;
    text('main', state.main ? '断开主电路直流电源' : '合上主电路直流电源');
    const powerName = splitPower() || signalOnly ? '控制电源' : '实验电源';
    text('power', (state.power ? '断开' : '接通') + powerName);
    get('power').setAttribute('aria-pressed', String(state.power));
    get('main').setAttribute('aria-pressed', String(state.main));
    text('realism-value', state.realism + '%');
    get('capture').disabled = !mainReady();
    const model = simulate(spec, state.values, state.realism);
    get('overcurrent').hidden = !(mainReady() && model.overcurrent);
    get('meters').replaceChildren(...spec.meters.map(([key, label]) => {
      const readout = document.createElement('div');
      readout.className = 'readout';
      const description = create('div', label);
      description.className = 'label';
      const value = create('output', mainReady() ? fmt(model.metrics[key]) : '—');
      value.dataset.meter = key;
      readout.append(description, value);
      return readout;
    }));
    drawScope(model);
    drawCurve();
  }

  function polyline(ctx, points, color) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawScope(model) {
    const pair = spec.channels[state.channels];
    const labels = pair.map((key, index) => {
      const label = create('span', 'CH' + (index + 1) + ' · ' + waves[key].join(' / '));
      label.style.color = traces[index];
      return label;
    });
    const showPhase = spec.key === 'three-rl' && pair[0] === 'ud';
    if (showPhase) {
      const label = create('span', '参考 · u_a / V');
      label.style.color = referenceColor;
      labels.push(label);
    }
    get('legend').replaceChildren(...labels);
    get('scope').setAttribute('aria-label', labels.map(label => label.textContent).join('，') + '，两通道共用时间轴');
    const surface = wiring.canvasSurface(get('scope'));
    if (!surface) return;
    const { ctx, width, height } = surface;
    const duration = state.timebase === 'carrier' && model.carrier ? 4 / model.carrier : model.duration;
    const x0 = 46;
    const span = width - x0 - 13;
    const lane = (height - 34) / 2;
    ctx.font = '11px system-ui';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#afd1cf';
    for (let tick = 0; tick <= 4; tick++) {
      const x = x0 + tick * span / 4;
      polyline(ctx, [[x, 4], [x, 2 * lane]], '#294448');
      ctx.textAlign = tick === 4 ? 'right' : 'center';
      ctx.fillText(String(Number((duration * tick * 250).toFixed(2))), x, height - 17);
    }
    ctx.fillText('t / ms', width - 13, height - 4);
    if (!mainReady()) {
      ctx.textAlign = 'center';
      ctx.fillText('等待电源接通', x0 + span / 2, height / 2);
      return;
    }

    const count = Math.max(500, Math.ceil(duration * (model.carrier || 50) * 28));
    const samples = Array.from({ length: count + 1 }, (_, index) => model.sample(index * duration / count));
    pair.forEach((key, channel) => {
      const series = samples.map(sample => sample[key]);
      const phase = showPhase && channel === 0 ? samples.map(sample => sample.ua) : [];
      const largest = [...series, ...phase].reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      const bound = largest ? Number(largest.toPrecision(2)) * 1.08 : 1;
      const mid = lane * (channel + .5);
      const amplitude = lane * .38;
      ctx.lineWidth = 1;
      polyline(ctx, [[x0, mid], [width - 13, mid]], '#4b6870');
      ctx.fillStyle = traces[channel];
      ctx.textAlign = 'right';
      ctx.fillText('±' + fmt(bound), x0 - 5, mid - amplitude + 6);
      ctx.fillText('0', x0 - 5, mid + 4);
      const points = values => values.map((value, index) =>
        [x0 + index * span / count, mid - amplitude * value / bound]);
      if (phase.length) {
        ctx.setLineDash([4, 3]);
        polyline(ctx, points(phase), referenceColor);
        ctx.setLineDash([]);
      }
      ctx.lineWidth = 1.4;
      // In the long timebase, show the switching envelope per pixel instead of aliasing 10 kHz pulses.
      if (key === 'bridge' && state.timebase === 'signal' && duration * model.carrier > span / 4) {
        ctx.beginPath();
        ctx.strokeStyle = traces[channel];
        const pixels = Math.floor(span);
        for (let pixel = 0; pixel < pixels; pixel++) {
          let low = Infinity;
          let high = -Infinity;
          for (let i = Math.floor(pixel * count / pixels); i <= Math.ceil((pixel + 1) * count / pixels); i++) {
            low = Math.min(low, series[i]);
            high = Math.max(high, series[i]);
          }
          ctx.moveTo(x0 + pixel, mid - amplitude * low / bound);
          ctx.lineTo(x0 + pixel, mid - amplitude * high / bound);
        }
        ctx.stroke();
      } else {
        polyline(ctx, points(series), traces[channel]);
      }
    });
  }

  function drawCurve() {
    const curve = spec.curve;
    if (!curve) return;
    const surface = wiring.canvasSurface(get('curve'));
    if (!surface) return;
    const { ctx, width, height } = surface;
    const input = curve.input || curve.key;
    const axis = spec.controls.find(control => control.key === input);
    const reference = Array.from({ length: 101 }, (_, i) => {
      const x = axis.min + (axis.max - axis.min) * i / 100;
      const metrics = simulate(spec, { ...state.values, [input]: x }).metrics;
      return [curve.input ? metrics[curve.key] : x, metrics[curve.theory]];
    });
    const xMin = reference[0][0];
    const xMax = reference.at(-1)[0];
    const observed = state.rows.map(row => [row[curve.key], row[curve.measured]]);
    const ys = [...reference, ...observed].map(point => point[1]);
    const min = Math.min(0, ...ys);
    const max = Math.max(.01, ...ys);
    const left = 54;
    const right = width - 19;
    const top = 17;
    const bottom = height - 38;
    const domain = max - min;
    const scaleX = x => left + (x - xMin) / (xMax - xMin) * (right - left);
    const scaleY = y => bottom - (y - min) / domain * (bottom - top - 10);
    ctx.font = '11px system-ui';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#afd1cf';
    ctx.textAlign = 'right';
    for (let tick = 0; tick <= 4; tick++) {
      const value = min + domain * tick / 4;
      const y = scaleY(value);
      polyline(ctx, [[left, y], [right, y]], '#294448');
      ctx.fillText(fmt(value), left - 6, y + 4);
    }
    polyline(ctx, [[left, top], [left, bottom], [right, bottom]], '#719197');
    ctx.textAlign = 'center';
    for (let tick = 0; tick <= 4; tick++) {
      const value = xMin + (xMax - xMin) * tick / 4;
      ctx.fillText(fmt(value), scaleX(value), bottom + 15);
    }
    ctx.fillText(curve.x, (left + right) / 2, height - 5);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    polyline(ctx, reference.map(([x, y]) => [scaleX(x), scaleY(y)]), traces[0]);
    ctx.setLineDash([]);
    ctx.fillStyle = traces[1];
    observed.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(scaleX(x), scaleY(y), 3, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  function headers() {
    return ['序号', ...spec.controls.map(fieldLabel), ...spec.columns.map(([, label]) => label), '拟真程度 (%)', '数据来源'];
  }

  function dataRows() {
    return state.rows.map((row, index) => [
      index + 1, ...spec.controls.map(control => row[control.key]),
      ...spec.columns.map(([key]) => typeof row[key] === 'number' ? +fmt(row[key]) : row[key]),
      row.realism, row.source
    ]);
  }

  function refreshRecords() {
    get('table-head').replaceChildren(...headers().map(label => create('th', label)));
    get('table-body').replaceChildren(...dataRows().map(row => {
      const tr = document.createElement('tr');
      tr.append(...row.map(value => create('td', fmt(value))));
      return tr;
    }));
    text('count', state.rows.length ? '已记录 ' + state.rows.length + ' 条' : '暂无记录');
    get('table-wrap').hidden = !state.rows.length;
    for (const id of ['undo', 'excel', 'csv']) get(id).disabled = !state.rows.length;
    drawCurve();
  }

  function record(values, source) {
    return { ...values, ...simulate(spec, values, state.realism).metrics, realism: state.realism, source };
  }

  function addRecord(source) {
    if (!mainReady()) return;
    state.rows.push(record(state.values, source));
    text('record-status', '已记录当前工况（' + source + '）。');
    refreshRecords();
  }

  function exportRows(excel) {
    if (!state.rows.length) return;
    const filename = '实验' + activeLab + '_' + spec.title + '_电力电子仿真';
    const rows = dataRows();
    if (excel) {
      globalThis.MachineLabExcel.save(filename, [{ name: '仿真记录', headers: headers(), rows }]);
    } else {
      const csv = [headers(), ...rows].map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
      globalThis.downloadLabCsv(csv, filename + '.csv');
    }
  }

  function switchPower() {
    if (state.power) {
      state.power = false;
      state.main = false;
      text('run-status', '已断开电源。');
    } else if (state.checked && topology.check(layout, state.leads).valid) {
      state.power = true;
      text('run-status', needsMain() ? '控制电源已接通，可以合上主电路。' : '电源已接通。');
    } else {
      text('run-status', '请先返回挂件接线台并检查接线。');
    }
    refreshRun();
  }

  function selectTest(test) {
    if (state) {
      state.power = false;
      state.main = false;
    }
    spec = test;
    if (!sessions.has(spec.key)) sessions.set(spec.key, createState(spec));
    state = sessions.get(spec.key);
    renderStation();
  }

  function show(labId) {
    const lab = labs[labId];
    if (!lab) return;
    activeLab = labId;
    text('title', '实验 ' + labId + ' · ' + lab.title);
    get('tests').replaceChildren(...lab.tests.map(test => {
      const button = create('button', test.title);
      button.className = 'btn quiet';
      button.type = 'button';
      button.dataset.test = test.key;
      button.addEventListener('click', () => {
        if (spec !== test) selectTest(test);
      });
      return button;
    }));
    selectTest(lab.tests.includes(spec) ? spec : lab.tests[0]);
  }

  function hide() {
    if (!state) return;
    state.power = false;
    state.main = false;
  }

  function bind(id, action) {
    get(id).addEventListener('click', action);
  }

  bind('tab-wire', () => setView('wire'));
  bind('tab-run', () => setView('run'));
  bind('wire-next', () => {
    if (checkWiring()) setView('run');
  });
  bind('check', checkWiring);
  bind('example', () => leadChange(topology.example(layout)));
  bind('wire-clear', () => leadChange([]));
  bind('wire-undo', () => {
    if (state.history.length) leadChange(state.history.pop(), false);
  });
  bind('power', switchPower);
  bind('main', () => {
    if (!needsMain() || !state.power || !state.checked) return;
    state.main = !state.main;
    text('run-status', state.main ? '主电路直流电源已接通。' : '主电路直流电源已断开。');
    refreshRun();
  });
  bind('capture', () => addRecord('手动记录'));
  bind('generate', () => {
    state.rows.push(...spec.samples.map(patch => record({ ...state.values, ...patch }, '示范生成')));
    text('record-status', '已追加 ' + spec.samples.length + ' 条示范记录。');
    refreshRecords();
  });
  bind('undo', () => {
    state.rows.pop();
    text('record-status', '已撤销最后一条记录。');
    refreshRecords();
  });
  bind('excel', () => exportRows(true));
  bind('csv', () => exportRows(false));

  for (const [color, name] of Object.entries(colorLabels)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'color-dot';
    button.dataset.color = color;
    button.setAttribute('aria-label', name + '线');
    button.addEventListener('click', () => {
      state.color = color;
      refreshWiring();
    });
    get('colors').append(button);
  }
  board.addEventListener('click', event => {
    const terminal = terminals(event);
    if (!terminal) return;
    const id = terminal.dataset.terminal;
    const first = state.selected;
    if (first && first !== id && !state.leads.some(([a, b]) => (a === id && b === first) || (a === first && b === id))) {
      leadChange([...state.leads, [first, id, state.color]]);
    } else {
      state.selected = first ? null : id;
      refreshWiring();
    }
  });
  get('leads').addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]');
    if (remove) leadChange(state.leads.filter((_, index) => index !== Number(remove.dataset.remove)));
  });
  get('guide').addEventListener('click', event => {
    const button = event.target.closest('[data-pe-skip]');
    if (!button) return;
    if (!topology.check(layout, state.leads).valid) leadChange(topology.example(layout));
    checkWiring();
    if (button.dataset.peSkip === 'wire') {
      setView('wire');
      return;
    }
    state.power = true;
    state.main = needsMain();
    text('run-status', '步骤辅助已接通本分项所需电源。');
    setView('run');
    if (button.dataset.peSkip === 'record') addRecord('步骤辅助');
  });
  get('channels').addEventListener('change', event => {
    state.channels = Number(event.target.value);
    refreshRun();
  });
  get('timebase').addEventListener('change', event => {
    state.timebase = event.target.value;
    refreshRun();
  });
  get('realism').addEventListener('input', event => {
    state.realism = Number(event.target.value);
    refreshRun();
  });

  function updateControl(input) {
    const control = spec.controls.find(item => item.key === input.dataset.control);
    const { key, min, max, step } = control;
    const number = input.valueAsNumber;
    if (Number.isFinite(number)) {
      state.values[key] = +Math.min(max, Math.max(min, min + Math.round((number - min) / step) * step)).toFixed(6);
    }
    for (const peer of get('knobs').querySelectorAll('[data-control="' + key + '"]')) {
      peer.value = state.values[key];
      if (peer.type === 'range') ui.refreshDial(peer);
    }
    refreshRun();
  }

  get('knobs').addEventListener('input', event => {
    if (event.target.type === 'range') updateControl(event.target);
  });
  get('knobs').addEventListener('change', event => {
    if (event.target.type === 'number') updateControl(event.target);
  });
  window.addEventListener('resize', () => {
    if (root.hidden || !state) return;
    if (get('view-wire').hidden) refreshRun();
    else wiring.drawWires(board, state.leads, state.selected, state.checked ? topology.check(layout, state.leads).bad : []);
  });

  globalThis.PowerElectronicsWorkbench = { show, hide };
})();
