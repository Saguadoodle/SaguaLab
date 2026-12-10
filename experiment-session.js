(() => {
  'use strict';

  const machine = globalThis.MachineLab;
  const { generator, startupTest } = machine;
  const { labs, windingNames } = globalThis.MachineLabSettings;
  const wiring = globalThis.MachineExperimentWiring;
  const shaftTests = new Set(['open', 'short', 'inductive', 'external1', 'external08', 'regulate', 'slip', 'negative', 'zero', 'noLoad', 'load', 'strobe',
    'direct', 'starDelta', 'rotorSpeed']);
  const sourceLimits = {
    short: 1.3 * generator.current, negative: 0.59 * generator.current, zero: 1.14 * generator.current,
    static: 0.22, locked: 0.65, noLoad: 0.7, load: 0.7, strobe: 0.7,
    direct: 2.7, starDelta: 2.7, rotorStart: 2.1, rotorSpeed: 1.0
  };
  const measured = (value, digits = 1) => value.toFixed(digits);
  const near = (value, target, tolerance) => Math.abs(value - target) <= tolerance;
  const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
  const extTests = new Set(['external1', 'external08']);

  class ExperimentSession {
    constructor(lab, seed) {
      this.lab = lab;
      this.seed = seed;
      this.realism = 0;
      this.test = labs[lab].first;
      this.dynamics = machine.initialDynamics();
      this.stations = Object.fromEntries(Object.entries(labs[lab].tests).map(([key, spec]) => {
        const groups = Object.entries(wiring.layouts[lab][key].groups);
        return [key, {
          controls: Object.fromEntries(spec.controls.map(control => [control.key, control.initial])),
          rows: [],
          wiring: {
            leads: Object.fromEntries(groups.map(([name]) => [name, []])),
            positions: Object.fromEntries(groups.filter(([, group]) => group.selector)
              .map(([name, group]) => [name, group.selector.options[0]]))
          },
          wireHistory: [],
          connection: null
        }];
      }));
      this.feedback = '';
      this.tone = '';
      this.collection = null;
      this.trace = [];
      this.traceUntil = 0;
      this.revision = 0;
      this.lastSpeedRate = 0;
    }

    get spec() { return labs[this.lab].tests[this.test]; }
    get station() { return this.stations[this.test]; }
    get controls() { return this.station.controls; }
    get wiringLayout() { return wiring.layouts[this.lab][this.test]; }
    get canWire() { return !this.dynamics.energized && this.dynamics.n <= 5; }
    get connection() {
      return this.station.connection ??= wiring.evaluate(this.wiringLayout, this.station.wiring);
    }

    notify(message, tone = '') {
      this.feedback = message;
      this.tone = tone;
      this.revision++;
      return false;
    }

    setRealism(realism) {
      if (realism === this.realism) return;
      this.realism = realism;
      this.dynamics.settling = 0.85;
      this.trace = [];
      if (startupTest(this.test)) {
        Object.assign(this.dynamics, { iPeak: 0, tStart: 0, startVoltage: 0, switchCurrent: null });
        this.traceUntil = 0;
      }
      if (this.collection) this.cancelCapture('拟真程度已改变，请等读数稳定后重新采样。');
      else this.notify('');
    }

    choose(test) {
      if (test === this.test || !this.stations[test]) return;
      const { time, heat, n, energized } = this.dynamics;
      this.dynamics = { ...machine.initialDynamics(), time, heat, n };
      this.test = test;
      this.trace = [];
      this.collection = null;
      this.lastSpeedRate = 0;
      this.notify(energized ? '已切换试验回路，前一回路已断电。' : '');
    }

    control(key, raw) {
      const spec = this.spec.controls.find(item => item.key === key);
      if (!spec || !Number.isFinite(raw)) return false;
      if (spec.options && (!spec.live || !Number.isInteger(raw) || !spec.options[raw])) return false;
      const value = spec.options ? raw
        : machine.rounded(machine.limit(spec.min + Math.round((raw - spec.min) / spec.step) * spec.step, spec.min, spec.max), 5);
      if (this.controls[key] === value) return true;
      if (this.test === 'starDelta' && key === 'mode') {
        if (!this.dynamics.energized) return this.setSwitch('stator', spec.options[value]);
        if (value === 1 && this.dynamics.n < 0.9 * generator.speed) {
          return this.notify('等待转速达到 1350 r/min，再由 Y 换接至 Δ。', 'warn');
        }
        this.trace.push({ time: this.dynamics.time, i: this.read().i });
      }
      this.controls[key] = value;
      if (this.test === 'starDelta' && key === 'mode') {
        const current = this.read().i;
        this.trace.push({ time: this.dynamics.time, i: current });
        if (value === 1) this.dynamics.switchCurrent = current;
        if (this.dynamics.startVoltage > 0) this.traceUntil = this.dynamics.runTime + 2;
        this.notify(value === 1 ? '已换接至 Δ，波形已记录换接电流。' : '开关 S 已回到 Y 接。', 'ok');
      }
      this.dynamics.settling = 0.7;
      if (this.collection) this.cancelCapture('工况已改变，请等待读数稳定后重新采样。');
      return true;
    }

    changeWiring(next, remember = true) {
      if (!this.canWire) return this.notify('请先断电并等转子停稳，再改线。', 'warn');
      const station = this.station;
      if (remember) {
        station.wireHistory.push(station.wiring);
        if (station.wireHistory.length > 100) station.wireHistory.shift();
      }
      station.wiring = next;
      station.connection = null;
      if (this.test === 'starDelta') this.controls.mode = Number(next.positions.stator === 'Δ 接');
      for (const group of Object.values(this.connection.groups)) {
        if (group.ready) Object.assign(this.controls, group.variant.settings);
      }
      return true;
    }

    setLeads(key, leads) {
      const current = this.station.wiring;
      return this.changeWiring({ ...current, leads: { ...current.leads, [key]: leads } });
    }

    setSwitch(key, position) {
      const current = this.station.wiring;
      return this.changeWiring({ ...current, positions: { ...current.positions, [key]: position } });
    }

    undoWiring() {
      const previous = this.station.wireHistory.at(-1);
      if (!previous || !this.changeWiring(previous, false)) return false;
      this.station.wireHistory.pop();
      return true;
    }

    wireExample(settings = {}) {
      return this.changeWiring(wiring.example(this.wiringLayout, { ...this.controls, ...settings }));
    }

    power() {
      if (this.dynamics.energized) {
        this.dynamics.energized = false;
        this.dynamics.overTime = 0;
        if (this.test === 'starDelta' && this.controls.mode === 1) {
          const station = this.station;
          station.wiring = { ...station.wiring, positions: { ...station.wiring.positions, stator: 'Δ 接' } };
          station.connection = null;
        }
        this.cancelCapture(shaftTests.has(this.test) ? '电源已断开，机组正在减速。' : '电源已断开。', 'ok');
        return true;
      }
      if (!this.connection.ready) return this.notify('请先在接线台接通各组回路，并核对开关位置。', 'warn');
      if (this.dynamics.n > 5) return this.notify('转子仍在减速，请等它停稳。', 'warn');
      const starting = startupTest(this.test);
      if (this.test === 'starDelta' && this.controls.mode !== 0) {
        return this.notify('合闸前请将开关 S 置 Y 接。', 'warn');
      }
      if ((starting ? ['field', 'dc', 'load'] : ['voltage', 'field', 'dc', 'load'])
        .some(key => (this.controls[key] ?? 0) > 0)) {
        return this.notify('上电前请将调压、励磁、直流注入和负载中可用的旋钮归零。', 'warn');
      }
      const d = this.dynamics;
      if (this.lab === 9) Object.assign(d, { n: 0, runTime: 0, iPeak: 0, tStart: 0, startVoltage: 0, switchCurrent: null });
      if (this.test === 'rotorSpeed') d.field = 0.05;
      this.dynamics.energized = true;
      this.dynamics.overTime = 0;
      this.dynamics.settling = shaftTests.has(this.test) ? 2.3 : 0.5;
      this.trace = [];
      if (starting) {
        machine.advance(this.lab, this.test, this.controls, d, this.realism, this.seed, 0);
        this.trace.push({ time: d.time, i: this.read().i });
        this.traceUntil = this.test === 'starDelta' ? 22 : 12;
      }
      this.notify(starting && this.controls.voltage > 0 ? '已带压合闸，正在记录起动波形。' : '已上电。按当前试验条件缓慢调节旋钮。', 'ok');
      return true;
    }

    zeroControls() {
      if (this.dynamics.energized) return this.notify('请先断电，再将旋钮归零。', 'warn');
      for (const key of ['voltage', 'field', 'dc', 'load']) {
        if (key in this.controls) this.control(key, 0);
      }
      this.notify('试验电源和负载旋钮已归零。');
      return true;
    }

    controlValues() {
      if (this.test === 'rotorSpeed') return { ...this.controls, field: 0.05 };
      if (this.lab !== 8 || !['noLoad', 'locked'].includes(this.test)) return this.controls;
      const measuredR = this.stations.dc.rows.filter(row => row.realism === this.realism && row.source !== '自动生成仿真').map(row => row.r20);
      return { ...this.controls, r1: measuredR.length ? mean(measuredR) : undefined };
    }

    read() {
      return machine.reading(this.lab, this.test, this.controlValues(), this.dynamics, this.realism, this.seed);
    }

    guard(reading) {
      const { test, controls: c, dynamics: d } = this;
      if (!d.energized) return '完成接线并上电后再记录。';
      if (startupTest(test)) {
        if (d.startVoltage < 105) return '将调压器设在 110–220 V，断电停稳后保持设定重新合闸。';
        if (test === 'starDelta' && (c.mode !== 1 || d.switchCurrent === null)) {
          return 'Y 接起动后等待转速稳定，再将 S 换接到 Δ。';
        }
      }
      if (d.settling > 0.04 || (shaftTests.has(test) && this.lastSpeedRate > 3)) return '等待转速和读数基本稳定。';
      if (this.lab === 9) {
        if (test === 'rotorStart' && !near(reading.u, 180, 4)) return '将定子端电压调至约 180 V。';
        if (test === 'rotorSpeed' && (!near(reading.u, 220, 4) || reading.n <= 0 || reading.torque < 0.095)) {
          return '将定子端电压调至约 220 V，负载转矩至少设为 0.10 N·m。';
        }
        if (test === 'rotorSpeed') {
          const first = this.station.rows.find(row => row.realism === this.realism && row.source !== '自动生成仿真');
          if (first && !near(c.load, first.settingLoad, 0.003)) {
            return '将负载转矩恢复至首组设定 ' + measured(first.settingLoad, 3) + ' N·m，再记录。';
          }
        }
        return '';
      }
      if (test === 'dc') return reading.idc >= 0.01 ? '' : '将小电流调到 0.010 A 以上再测量。';
      if (test === 'polarity') return reading.u >= 79.5 && reading.u <= 101 ? '' : '将单相电压调至 80–100 V。';
      if (test === 'slip') {
        const speedDifference = Math.abs(reading.n - 1500);
        if (speedDifference < 1.8 || speedDifference > 12.5) return '转速要接近 1500 r/min 且留有转差，可设为 1495 r/min。';
        return c.voltage >= 11 && c.voltage <= 33 ? '' : '将低压调到 11–33 V。';
      }
      if (this.lab !== 8 && shaftTests.has(test) && !near(reading.n, 1500, 8)) return '将原动机调至约 1500 r/min。';
      const workingCurrent = generator.workingCurrent;
      if (test === 'inductive' && (!near(reading.i, workingCurrent, 0.01) || reading.u < 3)) {
        return `将负载调到 ${workingCurrent.toFixed(2)} A，并增加励磁到端电压可测。`;
      }
      if (extTests.has(test)) {
        const first = this.station.rows.find(row => row.realism === this.realism && row.source !== '自动生成仿真');
        if (!first && (!near(reading.u, generator.voltage, 4) || !near(reading.i, workingCurrent, 0.01))) {
          return `先调到 U≈${generator.voltage} V、I≈${workingCurrent.toFixed(2)} A，记录固定励磁的起点。`;
        }
        if (first && !near(first.settingField, c.field, 0.0011)) {
          return '把励磁设定恢复为 ' + first.settingField.toFixed(3) + ' A，再记录外特性。';
        }
      }
      if (test === 'regulate' && !near(reading.u, 220, 3)) return '调励磁，使机端电压恢复到 220 V（±3 V）。';
      if (test === 'negative' && !near(reading.i, 0.16, 0.03)) return '将三相电流调到约 0.14–0.18 A。';
      if (test === 'zero' && !near(reading.i, workingCurrent, 0.03)) return `将零序串联电流调到约 ${workingCurrent.toFixed(2)} A。`;
      if (test === 'static') {
        if (!near(reading.i, 0.2 * generator.current, 0.035)) return '调节交流电压，使电流接近 0.09 A。';
        if (Math.min(c.rotor, Math.abs(c.rotor - 45), 90 - c.rotor) > 3) {
          return '细调转子，找到 d 轴（约 0°/90°）或 q 轴（约 45°）再记录。';
        }
      }
      if (test === 'locked' && (reading.i < 0.14 || reading.i > 0.62)) return '将堵转电流调到 0.15–0.60 A，再读数。';
      if (test === 'noLoad' && (reading.n < 1420 || reading.u < 48)) return '当前空载电压较低。提高电压使电机稳定旋转。';
      if ((test === 'strobe' || test === 'load') && (!near(reading.u, 220, 4) || reading.n < 1260)) {
        return '将机端电压稳在 220 V 附近，确保电机处于运行状态。';
      }
      return '';
    }

    capture(source = '手动仿真') {
      if (this.collection) return false;
      const r = this.read();
      const stop = this.guard(r);
      if (stop) return this.notify(stop, 'warn');
      if (this.test === 'slip') {
        this.collection = { duration: 1.08 * 15 / Math.abs(r.n - 1500), elapsed: 0, low: r, high: r, source };
        this.notify('正在测量一个电流包络周期，保留同一时刻的电压和电流。');
        return true;
      }
      if (this.test === 'strobe') {
        this.collection = { duration: 5, elapsed: 0, marks: 0, source };
        this.notify('正在统计标记在 5 秒内的后移次数。');
        return true;
      }

      const row = { ...r };
      if (this.test === 'dc') row.pair = windingNames[this.controls.pair];
      if (this.test === 'static') row.axis = near(this.controls.rotor, 45, 3) ? 'q 轴' : 'd 轴';
      if (this.test === 'polarity') {
        row.phaseSet = this.spec.controls[0].options[this.controls.pair] + ' · ' + this.spec.controls[1].options[this.controls.reversed];
        row.joint = r.induced > 0.1 * r.u ? '首尾相接' : '同名端相接';
      }
      if (extTests.has(this.test)) row.settingField = this.controls.field;
      if (this.test === 'rotorSpeed') row.settingLoad = this.controls.load;
      return this.store(row, source);
    }

    store(row, source) {
      this.station.rows.push({ ...row, realism: this.realism, source });
      this.notify('已记录第 ' + this.station.rows.length + ' 组。', 'ok');
      return true;
    }

    cancelCapture(message, tone = 'warn') {
      this.collection = null;
      this.notify(message, tone);
    }

    undo() {
      if (this.collection || this.station.rows.length === 0) return;
      this.station.rows.pop();
      this.notify('已撤销最后一条记录。');
    }

    protection(r, dt) {
      const d = this.dynamics;
      if (!d.energized) return;
      if (this.test === 'rotorStart') {
        if (d.runTime >= 10 - 1e-8) {
          d.energized = false;
          this.cancelCapture('堵转试验已连续通电 10 秒，防过热保护已断电。归零后可再次上电。', 'error');
          return;
        }
        if (d.runTime >= 8 && d.runTime - dt < 8) this.notify('已通电 8 秒，请尽快读数并断电。', 'warn');
      }
      if (d.settling > 0) return;
      const limit = sourceLimits[this.test];
      d.overTime = limit && r.i > limit ? d.overTime + dt : 0;
      if (d.overTime > 1.3) {
        d.energized = false;
        d.overTime = 0;
        this.cancelCapture('模拟过流跳闸。将电源和负载旋钮归零后再上电。', 'error');
      }
    }

    advance(dt) {
      const d = this.dynamics;
      const previousSpeed = d.n;
      machine.advance(this.lab, this.test, this.controlValues(), d, this.realism, this.seed, dt);
      this.lastSpeedRate = Math.abs(d.n - previousSpeed) / Math.max(dt, 0.001);
      if (!d.energized) return;
      const r = this.read();
      this.protection(r, dt);

      if (this.test === 'slip' && d.energized) {
        const last = this.trace.at(-1);
        if (!last || d.time - last.time >= 0.06) this.trace.push({ time: d.time, i: r.i });
        if (this.trace.length > 120) this.trace.shift();
      }
      if (startupTest(this.test) && d.energized && d.runTime <= this.traceUntil) {
        const last = this.trace.at(-1);
        if (!last || d.time - last.time >= 0.04) this.trace.push({ time: d.time, i: r.i });
      }
      const c = this.collection;
      if (!c) return;
      const elapsed = Math.min(dt, c.duration - c.elapsed);
      c.elapsed += elapsed;
      if (this.test === 'slip') {
        if (r.i < c.low.i || (r.i === c.low.i && r.u > c.low.u)) c.low = r;
        if (r.i > c.high.i || (r.i === c.high.i && r.u < c.high.u)) c.high = r;
      } else {
        const rotation = machine.environment(this.realism, d.time, d.heat, this.seed, d.n).rpmRipple;
        c.marks += 4 * Math.max(0, 1500 - d.n - rotation) / 60 * elapsed;
      }
      if (c.elapsed + 1e-8 < c.duration) return;
      this.collection = null;
      if (this.test === 'slip') {
        if (c.low.i <= 0 || c.high.i - c.low.i < 0.006) {
          this.notify('峰谷区别过小，请细调转速和电压后再采样。', 'warn');
          return;
        }
        this.store({
          n: r.n, uMax: c.low.u, iMin: c.low.i, xd: c.low.u / (machine.root3 * c.low.i),
          uMin: c.high.u, iMax: c.high.i, xq: c.high.u / (machine.root3 * c.high.i)
        }, c.source);
      } else {
        const marks = Math.floor(c.marks);
        this.store({ ...r, duration: c.duration, marks, strobeSlip: 100 * 60 * (marks / 4) / (1500 * c.duration) }, c.source);
      }
    }

    summary() {
      const rows = this.station.rows.filter(row => row.realism === this.realism);
      if (startupTest(this.test) && rows.length) {
        const row = rows.at(-1);
        const other = this.stations[this.test === 'direct' ? 'starDelta' : 'direct'].rows
          .findLast(sample => sample.realism === this.realism && near(sample.startVoltage, row.startVoltage, 4));
        if (other) {
          const ratio = this.test === 'direct' ? other.iPeak / row.iPeak : row.iPeak / other.iPeak;
          return '同电压起动峰值比 I_st(Y) / I_st(Δ) ≈ ' + measured(ratio, 3) + '。';
        }
      }
      if (this.test === 'rotorStart' && rows.length) {
        const peak = rows.reduce((a, b) => a.tStart >= b.tStart ? a : b);
        return '已测最大起动转矩 ' + measured(peak.tStart, 3) + ' N·m，电阻档 ' + peak.rst + ' Ω。';
      }
      if (this.test === 'rotorSpeed' && rows.length) {
        const speeds = rows.map(row => row.n);
        return '已测转速范围 ' + measured(Math.min(...speeds)) + '–' + measured(Math.max(...speeds)) + ' r/min。';
      }
      if (this.test === 'dc' && rows.length) {
        return windingNames.map(name => {
          const samples = rows.filter(row => row.pair === name).map(row => row.r20);
          return name + ' ' + (samples.length ? measured(mean(samples), 3) + ' Ω' : '—');
        }).join('　') + '（20 °C 相电阻均值）';
      }
      if (this.lab === 5 && (this.test === 'open' || this.test === 'short')) {
        const open = this.stations.open.rows.filter(row => row.realism === this.realism).sort((a, b) => a.u - b.u);
        const low = open.filter(row => row.u <= 220).at(-1);
        const high = open.find(row => row.u >= 220);
        const short = this.stations.short.rows.filter(row => row.realism === this.realism);
        const fit = machine.linearFit(short.map(row => [row.ifield, row.i]));
        if (low && high && fit?.slope > 0) {
          const ratedField = low.u === high.u ? low.ifield : low.ifield + (high.ifield - low.ifield) * (220 - low.u) / (high.u - low.u);
          const current = fit.slope * ratedField + fit.intercept;
          if (current > 0) return '额定电压对应 I_f≈' + measured(ratedField, 3) + ' A。线性外推短路电流，估算每相同步阻抗约 ' + measured(220 / (machine.root3 * current), 1) + ' Ω。';
        }
      }
      if (this.test === 'slip' && rows.length) {
        return '当前模式均值　X_d ' + measured(mean(rows.map(row => row.xd)), 2) + ' Ω　X_q ' +
          measured(mean(rows.map(row => row.xq)), 2) + ' Ω';
      }
      if (this.test === 'static' && rows.length) {
        return ['d', 'q'].map(axis => {
          const points = rows.filter(row => row.axis === axis + ' 轴');
          return 'X″_' + axis + ' ' + (points.length ? measured(mean(points.map(row => row.x)), 2) + ' Ω' : '—');
        }).join('　');
      }
      if (this.test === 'noLoad') {
        const fitRows = rows.filter(row => row.u >= 90 && row.u <= 220);
        const distinct = new Set(fitRows.map(row => Math.round(row.u)));
        if (distinct.size >= 3 && Math.max(...distinct) - Math.min(...distinct) >= 35) {
          const fit = machine.linearFit(fitRows.map(row => [row.uSquared, row.residualLoss]));
          if (fit && fit.slope > 0 && fit.intercept >= 0) {
            return '中低压段外推　机械损耗≈' + measured(fit.intercept) + ' W　220 V 铁耗≈' + measured(fit.slope * 220 ** 2) + ' W';
          }
        }
      }
      if (this.test === 'locked' && rows.length) {
        const atRated = rows.reduce((a, b) => Math.abs(a.i - 0.5) <= Math.abs(b.i - 0.5) ? a : b);
        const dc = this.stations.dc.rows.some(row => row.realism === this.realism && row.source !== '自动生成仿真');
        return '最接近额定电流的一组　R′₂≈' + measured(atRated.r2, 2) + ' Ω　X₁≈X′₂≈' + measured(atRated.xk / 2, 2) +
          ' Ω。R₁取' + (dc ? '本台直流试验' : '模型标称') + '值并按温度折算。';
      }
      return '';
    }
  }

  globalThis.MachineExperimentSession = ExperimentSession;
})();
