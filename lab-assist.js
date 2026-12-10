(() => {
  'use strict';

  const machine = globalThis.MachineLab;
  const { generator, rotorSteps, startupTest } = machine;
  const external = new Set(['external1', 'external08']);
  const generatedSource = '自动生成仿真';
  const assistedSource = '步骤辅助仿真';
  const manualSource = '手动仿真';

  function steady(session, seconds = 4.5) {
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 0; i < steps; i++) session.advance(seconds / steps);
  }

  function stop(session) {
    if (session.dynamics.energized) session.power();
    if (session.dynamics.n > 5) steady(session, 3.8);
    session.zeroControls();
    if (session.test === 'starDelta') session.control('mode', 0);
  }

  function connect(session) {
    if (session.connection.ready) return true;
    if (session.dynamics.n > 5) steady(session);
    return session.wireExample();
  }

  function power(session) {
    if (!connect(session)) return false;
    if (session.dynamics.energized) return true;
    stop(session);
    return session.power();
  }

  const example = {
    dc: { dc: 0.05 },
    open: { n: 1500, field: 0.13 },
    short: { n: 1500, field: 0.041 },
    inductive: { n: 1500, field: 0.19, load: generator.workingCurrent },
    external1: { n: 1500, load: generator.workingCurrent },
    external08: { n: 1500, load: generator.workingCurrent },
    regulate: { n: 1500, load: 0.30 },
    slip: { n: 1495, voltage: 24 },
    negative: { n: 1500, voltage: 7.8 },
    zero: { n: 1500, voltage: 20 },
    static: { rotor: 0, voltage: 4.4 },
    strobe: { voltage: 220, load: 0.35 },
    polarity: { voltage: 90 },
    noLoad: { voltage: 220 },
    locked: { voltage: 45 },
    load: { voltage: 220, load: 0.67 },
    direct: { voltage: 220 },
    starDelta: { voltage: 220 },
    rotorStart: { voltage: 180, rst: 0 },
    rotorSpeed: { voltage: 220, load: 0.48, rst: 0 }
  };

  function ratedField(session) {
    const max = session.spec.controls.find(control => control.key === 'field').max;
    const values = session.controlValues();
    const dynamics = session.dynamics;
    let low = 0;
    let high = max;
    for (let i = 0; i < 13; i++) {
      const field = (low + high) / 2;
      const voltage = machine.reading(session.lab, session.test, values, {
        ...dynamics, field, fieldDirection: 0
      }, session.realism, session.seed).u;
      if (voltage >= generator.voltage) high = field;
      else low = field;
    }
    session.control('field', (low + high) / 2);
    steady(session, 1.25);
  }

  function setCondition(session, requested, isExample = false) {
    if (startupTest(session.test)) {
      stop(session);
      if (!connect(session)) return false;
      session.control('voltage', requested.voltage);
      if (!session.power()) return false;
      for (let elapsed = 0; elapsed < 22 && session.dynamics.energized; elapsed++) {
        steady(session, 1);
        if (session.dynamics.n >= 1350 && session.dynamics.settling <= 0.04 && session.lastSpeedRate <= 3) break;
      }
      if (session.test === 'starDelta') {
        if (!session.control('mode', 1)) return false;
        steady(session, 2);
      }
      return session.dynamics.energized;
    }
    if (session.test === 'rotorStart') stop(session);
    const { pair, reversed, ...values } = requested;
    if ((pair !== undefined && pair !== session.controls.pair) ||
        (reversed !== undefined && reversed !== session.controls.reversed)) {
      stop(session);
      const settings = Object.fromEntries(Object.entries({ pair, reversed }).filter(([, value]) => value !== undefined));
      if (!session.wireExample(settings)) return false;
    }
    if (!power(session)) return false;
    const first = external.has(session.test) && session.station.rows.find(row => row.realism === session.realism && row.source !== generatedSource);
    if (first) {
      values.field = first.settingField;
      if (isExample) values.load = 0.27;
    }
    if (session.test === 'rotorSpeed' && isExample) {
      const reference = session.station.rows.find(row => row.realism === session.realism && row.source !== generatedSource);
      if (reference) values.load = reference.settingLoad;
      values.rst = session.controls.rst;
    }
    if (session.test === 'rotorStart' && isExample) values.rst = session.controls.rst;
    for (const [control, value] of Object.entries(values)) session.control(control, value);
    steady(session);
    if (!first && (external.has(session.test) || session.test === 'regulate')) ratedField(session);
    return session.dynamics.energized;
  }

  function capture(session, source) {
    const start = session.station.rows.length;
    if (!session.capture(source)) return false;
    if (session.collection) steady(session, session.collection.duration + 0.08);
    return session.station.rows.length > start;
  }

  function skip(session, step) {
    if (step === 'connect') return connect(session);
    if (step === 'power') return power(session);
    if (step === 'stop') {
      stop(session);
      session.notify('辅助操作已断电、停稳并归零。', 'ok');
      return true;
    }
    if (!setCondition(session, example[session.test], true)) return false;
    if (step === 'tune') {
      const message = session.guard(session.read());
      session.notify(message || '已自动调至示范工况，可以采点。', message ? 'warn' : 'ok');
      return !message;
    }
    return step === 'record' && capture(session, assistedSource);
  }

  function batchConditions(test, random) {
    const jitter = (value, amount) => value + amount * (2 * random() - 1);
    const sweep = (key, values, amount, extra = {}) => values.map(value => ({ ...extra, [key]: jitter(value, amount) }));
    switch (test) {
      case 'dc':
        return [0, 1, 2].flatMap(pair => sweep('dc', [0.028, 0.042, 0.053], 0.0025, { pair }));
      case 'open':
        return [...sweep('field', [0.22, 0.192, 0.16, 0.132, 0.105, 0.067, 0.033], 0.004), { field: 0 }];
      case 'short':
        return [...sweep('field', [0.045, 0.038, 0.030, 0.023, 0.014, 0.007], 0.001), { field: 0 }];
      case 'inductive':
        return sweep('field', [0.068, 0.092, 0.121, 0.154, 0.179, 0.225, 0.26], 0.004, { load: generator.workingCurrent });
      case 'external1':
      case 'external08':
        return [{ load: generator.workingCurrent }, ...sweep('load', [0.36, 0.29, 0.22, 0.14, 0.08], 0.006), { load: 0 }];
      case 'regulate':
        return [{ load: 0 }, ...sweep('load', [0.07, 0.14, 0.22, 0.29, 0.36, 0.435], 0.004)];
      case 'slip':
        return sweep('voltage', [16, 20, 24, 28, 32], 0.55, { n: jitter(1495, 0.8) });
      case 'negative':
        return sweep('voltage', [6.9, 7.4, 8, 8.6], 0.12);
      case 'zero':
        return sweep('voltage', [19.3, 19.6, 19.9, 20.15], 0.08);
      case 'static':
        return [0, 45, 90].flatMap(rotor => sweep('voltage', rotor === 45 ? [5.4, 6.1, 6.8] : [3.8, 4.4, 4.9], 0.12, { rotor }));
      case 'polarity':
        return [0, 1, 2].flatMap(pair => [0, 1].map(reversed => ({ pair, reversed, voltage: jitter(90, 4) })));
      case 'noLoad':
        return sweep('voltage', [263, 249, 233, 220, 206, 185, 163, 135, 106], 1.8);
      case 'locked':
        return sweep('voltage', [52, 45, 38, 31, 24, 17], 0.65);
      case 'load':
      case 'strobe':
        return [...sweep('load', [0.76, 0.65, 0.54, 0.42, 0.31, 0.20, 0.10], 0.012, { voltage: 220 }), { voltage: 220, load: 0 }];
      case 'direct':
      case 'starDelta':
        return [110, 150, 180, 220].map(voltage => ({ voltage }));
      case 'rotorStart':
      case 'rotorSpeed':
        return rotorSteps.map((_, rst) => ({ ...example[test], rst }));
      default:
        return [];
    }
  }

  function generate(session, random = Math.random) {
    const copy = new globalThis.MachineExperimentSession(session.lab, 2 * Math.PI * random());
    copy.choose(session.test);
    copy.setRealism(session.realism);
    const batch = batchConditions(session.test, random);
    // An external-characteristic series uses its own first point to freeze I_f.
    // Keep that reference in the isolated session while producing the series.
    for (const point of batch) {
      if (setCondition(copy, point)) capture(copy, assistedSource);
    }
    return copy.station.rows.map(row => ({ ...row, source: generatedSource }));
  }

  globalThis.MachineLabAssist = Object.freeze({ skip, generate, generatedSource, assistedSource, manualSource });
})();
