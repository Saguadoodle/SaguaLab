(() => {
  'use strict';

  const root3 = Math.sqrt(3);
  const revolution = 2 * Math.PI;
  const nominalSpeed = 1500;
  const nominalVoltage = 220;
  const generator = Object.freeze({
    voltage: nominalVoltage, current: 0.45, workingCurrent: 0.44, speed: nominalSpeed, frequency: 50,
    resistance: 2.4, xd: 108, xq: 72, x2: 28, r2: 4.9, x0: 15, xdd: 24, xqq: 34
  });
  // The induction circuit uses a Y equivalent for the 220 V delta-connected motor.
  const motor = { current: 0.5, power: 100, r1: 13.2, r2: 18.2, x1: 23, x2: 19 };
  const woundMotor = Object.freeze({
    voltage: nominalVoltage, current: 0.55, power: 100, poles: 4, speed: nominalSpeed,
    r1: 14, r2: 16, x1: 28, x2: 25, rotorResistanceFactor: 7, forceArm: 0.1
  });
  const rotorSteps = Object.freeze([0, 2, 5, 15]);
  const synchronousOmega = revolution * nominalSpeed / 60;
  const startupTest = test => test === 'direct' || test === 'starDelta';

  function limit(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function rounded(value, decimals) {
    const scale = 10 ** decimals;
    return Math.round(value * scale) / scale || 0;
  }

  function approach(value, target, seconds, lag) {
    return target + (value - target) * Math.exp(-seconds / lag);
  }

  function environment(realism, time, heat, seed, speed = nominalSpeed) {
    // The previous on/off model corresponds to 50%. Increase its effects by up to 60%.
    const variation = realism <= 50 ? realism / 50 : 1 + 0.6 * (realism - 50) / 50;
    const rotation = revolution * Math.abs(speed) / 60 * time;
    const temperatureRise = heat * variation;
    return {
      variation,
      temperature: 20 + temperatureRise,
      copper: 1 + 0.00393 * temperatureRise,
      lineR: variation * (0.72 + 0.06 * Math.sin(seed)),
      voltageDrift: variation * (0.0015 * Math.sin(time * 1.1 + seed) + 0.001 * Math.sin(time * 0.27)),
      rpmRipple: variation * (0.43 * Math.sin(time * 3.4 + seed) + 0.18 * Math.sin(rotation + seed)) * limit(Math.abs(speed) / nominalSpeed, 0, 1.2),
      torqueRipple: variation * (0.005 * Math.sin(time * 4.8 + seed) + 0.003 * Math.sin(rotation * 0.9)),
      time,
      seed
    };
  }

  function sensed(value, env, channel, digits) {
    if (!env.variation || value === 0) return rounded(value, digits);
    const bias = 0.0023 * Math.sin(env.seed + channel * 2.39);
    const drift = 0.0011 * Math.sin(env.time * 2.6 + channel);
    return rounded(value * (1 + env.variation * (bias + drift)), digits);
  }

  function tachometer(value, env) {
    if (value === 0) return 0;
    const error = env.variation * (0.27 * Math.sin(env.seed + 2.1) + 0.16 * Math.sin(env.time * 2.9));
    return rounded(Math.max(0, value + error), 1);
  }

  function wattPair(p, q, apparent, direction, env) {
    const offset = direction * q / root3;
    const a = sensed((p - offset) / 2, env, 3, 1);
    const c = sensed((p + offset) / 2, env, 4, 1);
    const tenthLimit = Math.floor(apparent * 10 + 1e-8);
    const total = limit(Math.round((a + c) * 10), -tenthLimit, tenthLimit) / 10;
    const wattA = Math.abs(a) <= Math.abs(c) ? a : rounded(total - c, 1);
    const wattC = rounded(total - wattA, 1);
    return { wattA, wattC, p: total, q: direction * root3 * (wattC - wattA) };
  }

  function threePhase(data, env, direction = 1) {
    const { u, i, p = 0, q = 0 } = data;
    const imbalance = env.variation * 0.004 * Math.sin(env.time * 1.7 + env.seed);
    const uab = sensed(u * (1 + imbalance * 0.52), env, 1, 1);
    const ubc = sensed(u * (1 - imbalance * 0.33), env, 12, 1);
    const uca = sensed(u * (1 - imbalance * 0.19), env, 13, 1);
    const v = rounded((uab + ubc + uca) / 3, 1);
    const ia = sensed(i * (1 + imbalance), env, 5, 3);
    const ib = sensed(i * (1 - 0.65 * imbalance), env, 6, 3);
    const ic = sensed(i * (1 - 0.35 * imbalance), env, 7, 3);
    const current = rounded((ia + ib + ic) / 3, 3);
    const apparent = root3 * v * current;
    const gain = u * i > 0 ? v * current / (u * i) : 0;
    const power = wattPair(p * gain, q * gain, apparent, direction, env);
    return { u: v, uab, ubc, uca, i: current, ia, ib, ic, ...power, pf: apparent >= 0.2 ? power.p / apparent : null };
  }

  function drivenGenerator({ e, u, x, r, mechanical }) {
    const z2 = r ** 2 + x ** 2;
    const bias = r * e ** 2 / z2;
    const coupling = e * u / Math.sqrt(z2);
    const requested = mechanical - bias;
    const maximum = 0.97 * coupling;
    const unstable = Math.abs(requested) > maximum;
    const angle = Math.atan2(r, x) + Math.asin(coupling > 0 ? limit(requested / coupling, -0.97, 0.97) : 0);
    const deltaV = e * Math.cos(angle) - u;
    const quadrature = e * Math.sin(angle);
    const p = u * (r * deltaV + x * quadrature) / z2;
    const q = u * (x * deltaV - r * quadrature) / z2;
    const current = u > 0 ? Math.hypot(p, q) / (root3 * u) : 0;
    return { p, q, current, unstable };
  }

  function coldResistance(machine, controls, dynamic, env) {
    const i = dynamic.energized ? controls.dc : 0;
    const phaseR = machine === 5 ? generator.resistance : 3 * motor.r1;
    const mismatch = env.variation * [0.004, -0.006, 0.002][controls.pair];
    const resistance = phaseR * env.copper * (1 + mismatch);
    const voltage = sensed(i * (resistance + env.variation * 0.11), env, 8, 3);
    const current = sensed(i, env, 5, 3);
    const r = current > 0 ? voltage / current : null;
    return { udc: voltage, idc: current, r, r20: r === null ? null : r / env.copper, i: current, temperature: env.temperature };
  }

  function openCircuitEMF(field, speed, env, direction) {
    const base = 2040 * field / (1 + (field / 0.205) ** 2) ** 0.54;
    const residual = env.variation * (3.1 + 0.8 * Math.sin(env.seed));
    const hysteresis = -env.variation * direction * 2.3 * Math.sin(Math.PI * limit(field / 0.31, 0, 1));
    return (base + residual + hysteresis) * speed / nominalSpeed;
  }

  function generatorTest(test, controls, dynamic, env) {
    const n = Math.max(0, dynamic.n + env.rpmRipple);
    const ifield = dynamic.energized ? dynamic.field / (1 + 0.45 * (env.copper - 1)) : 0;
    const emf = openCircuitEMF(ifield, n, env, test === 'open' ? dynamic.fieldDirection : 0);
    const r = env.variation * (generator.resistance * env.copper + 0.16);
    const loadX = 64 * n / nominalSpeed;
    let u = emf;
    let i = 0;
    let p = 0;
    let q = 0;

    if (test === 'short') {
      const shuntR = env.variation * 0.29;
      const internalVoltage = (2040 * ifield + env.variation * 1.5) * n / nominalSpeed;
      const x = generator.xd * n / nominalSpeed;
      i = n > 1 ? internalVoltage / (root3 * Math.hypot(r + shuntR, x)) : 0;
      u = root3 * i * shuntR;
      p = 3 * i ** 2 * shuntR;
    }
    if (['inductive', 'external1', 'external08', 'regulate'].includes(test)) {
      const requested = dynamic.load;
      const factor = test === 'inductive' ? 0 : test === 'external08' ? 0.8 : 1;
      const sin = Math.sqrt(1 - factor ** 2);
      const maximum = n > 1 ? emf / (root3 * Math.hypot(r, loadX)) : 0;
      i = Math.min(requested, maximum);
      const e = emf / root3;
      const inPhase = i * (r * factor + loadX * sin);
      const across = i * (loadX * factor - r * sin);
      const terminal = Math.max(0, Math.sqrt(Math.max(0, e ** 2 - across ** 2)) - inPhase);
      u = root3 * terminal;
      p = factor * 3 * terminal * i;
      if (test === 'inductive') p = Math.min(3 * terminal * i, 3 * 1.08 * env.variation * i ** 2);
      q = Math.sqrt(Math.max(0, (3 * terminal * i) ** 2 - p ** 2));
    }

    const meter = threePhase({ u, i, p, q }, env);
    return {
      ...meter,
      n: tachometer(n, env),
      ifield: sensed(ifield, env, 10, 3),
      temperature: env.temperature
    };
  }

  function effectiveReactance(xd, xq, angle) {
    return 1 / Math.hypot(Math.cos(angle) / xd, Math.sin(angle) / xq);
  }

  function supplyTest(uSet, resistance, reactance, phases, windings, env) {
    const source = Math.max(0, uSet * (1 + env.voltageDrift));
    const scale = phases === 3 ? root3 : windings;
    const i = source / (scale * Math.hypot(resistance + env.lineR, reactance));
    const u = scale * i * Math.hypot(resistance, reactance);
    const p = phases * windings * i ** 2 * resistance;
    const q = phases * windings * i ** 2 * reactance;
    if (phases === 3) return threePhase({ u, i, p, q }, env);
    return { u: sensed(u, env, 1, 2), i: sensed(i, env, 5, 3), p: sensed(p, env, 3, 2) };
  }

  function axisReactance(u, i, p, voltageScale, powerScale) {
    if (i <= 0) return null;
    const z = u / (voltageScale * i);
    const r = p / (powerScale * i ** 2);
    return Math.sqrt(Math.max(0, z ** 2 - r ** 2));
  }

  function parameterTest(test, controls, dynamic, env, angle = dynamic.angle) {
    const n = Math.max(0, dynamic.n + env.rpmRipple);
    const applied = dynamic.energized ? dynamic.voltage : 0;
    const r = generator.resistance * env.copper;
    let reading;
    if (test === 'slip') {
      const x = effectiveReactance(generator.xd, generator.xq, angle);
      reading = supplyTest(applied, r, x, 3, 1, env);
    } else if (test === 'negative') {
      const r2 = generator.r2 + r - generator.resistance;
      const x2 = generator.x2 * (1 + 0.15 * (n / nominalSpeed - 1));
      const m = supplyTest(applied, r2, x2, 3, 1, env);
      reading = { ...m, r2: m.i > 0 ? m.p / (3 * m.i ** 2) : null, x: axisReactance(m.u, m.i, m.p, root3, 3) };
    } else if (test === 'zero') {
      const m = supplyTest(applied, r, generator.x0, 1, 3, env);
      reading = { ...m, x: axisReactance(m.u, m.i, m.p, 3, 3) };
    } else {
      const electrical = controls.rotor * Math.PI / 90;
      const x = effectiveReactance(generator.xdd, generator.xqq, electrical);
      const m = supplyTest(applied, r, x, 1, 2, env);
      const field = sensed(m.i * 0.52 * Math.abs(Math.cos(electrical)), env, 10, 3);
      reading = { ...m, field, x: axisReactance(m.u, m.i, m.p, 2, 2), rotor: controls.rotor };
    }
    return { ...reading, n: tachometer(n, env), temperature: env.temperature };
  }

  function rotorResistance(spec, env, rst) {
    return spec.r2 * (1 + 0.78 * (env.copper - 1)) + (rst ? rst * spec.rotorResistanceFactor : 0);
  }

  function inductionCircuit(source, slip, env, spec = motor, rst = 0, starMode = false) {
    const r1 = spec.r1 * env.copper;
    const referred = rotorResistance(spec, env, rst) / Math.max(slip, 0.00001);
    const magnetizing = 622 / (1 + 0.14 * (source / nominalVoltage) ** 5);
    const rotorZ2 = referred ** 2 + spec.x2 ** 2;
    const rotorG = referred / rotorZ2;
    const conductance = rotorG + 1 / 4300;
    const susceptance = spec.x2 / rotorZ2 + 1 / magnetizing;
    const admittance2 = conductance ** 2 + susceptance ** 2;
    const parallelR = conductance / admittance2;
    const parallelX = susceptance / admittance2;
    const r = r1 + parallelR;
    const x = spec.x1 + parallelX;
    // In Y the same DJ16 windings have three times the line-equivalent impedance.
    const connection = starMode ? 3 : 1;
    const i = source / (root3 * Math.hypot(connection * r + env.lineR, connection * x));
    return {
      i,
      u: root3 * i * Math.hypot(r, x) * connection,
      p: 3 * i ** 2 * r * connection,
      q: 3 * i ** 2 * x * connection,
      gapPower: 3 * i ** 2 * (parallelR ** 2 + parallelX ** 2) * rotorG * connection
    };
  }

  function targetMotorSpeed(source, torque, env) {
    const synchronousOmega = revolution * nominalSpeed / 60;
    const gapPower = (torque + 0.049) * synchronousOmega;
    if (inductionCircuit(source, 0.18, env).gapPower < gapPower) return 0;
    let low = 0;
    let high = 0.18;
    for (let i = 0; i < 18; i++) {
      const middle = (low + high) / 2;
      if (inductionCircuit(source, middle, env).gapPower < gapPower) low = middle;
      else high = middle;
    }
    return nominalSpeed * (1 - (low + high) / 2);
  }

  function motorTest(test, controls, dynamic, env) {
    const running = dynamic.energized && test !== 'locked';
    const n = test !== 'locked' ? limit(dynamic.n + env.rpmRipple, 0, nominalSpeed) : 0;
    const slip = (nominalSpeed - n) / nominalSpeed;
    const supply = dynamic.energized ? dynamic.voltage * (1 + env.voltageDrift) : 0;
    const meter = threePhase(inductionCircuit(supply, slip, env), env);
    const speed = Math.min(nominalSpeed, tachometer(n, env));
    const torque = running && n > 0 && (test === 'load' || test === 'strobe')
      ? Math.max(0, sensed(dynamic.load + env.torqueRipple, env, 11, 3)) : 0;
    const p2 = meter.p > 0 ? Math.min(meter.p, revolution * speed / 60 * torque) : 0;
    const r1 = (controls.r1 ?? 3 * motor.r1) * env.copper;
    const rk = meter.i > 0 ? meter.p / meter.i ** 2 : null;
    const statorLoss = meter.i ** 2 * r1;
    return {
      ...meter,
      n: speed,
      slip: (nominalSpeed - speed) / nominalSpeed * 100,
      torque,
      dynamometer: torque / 1.34,
      p2,
      efficiency: meter.p > 0 && speed > 0 ? 100 * p2 / meter.p : null,
      rk,
      xk: axisReactance(meter.u, meter.i, meter.p, 1 / root3, 1),
      r2: rk === null ? null : Math.max(0, rk - r1),
      statorLoss,
      residualLoss: Math.max(0, meter.p - statorLoss),
      uSquared: meter.u ** 2,
      temperature: env.temperature
    };
  }

  function polarityTest(controls, dynamic, env) {
    const u = dynamic.energized ? dynamic.voltage * (1 + env.voltageDrift) : 0;
    const ratio = controls.reversed ? 0 : 0.42;
    const leakage = ratio === 0 ? u * env.variation * (0.0035 + 0.0008 * Math.sin(env.seed)) : 0;
    return {
      u: sensed(u, env, 1, 1),
      i: sensed(u / Math.hypot(65 * env.copper + env.lineR, 308), env, 5, 3),
      induced: sensed(u * ratio + leakage, env, 12, 2),
      temperature: env.temperature
    };
  }

  function startSpeedCircuit(test, controls, dynamic, env) {
    const starting = startupTest(test);
    const slip = limit((nominalSpeed - dynamic.n) / nominalSpeed, 0, 1);
    const source = dynamic.energized ? dynamic.voltage * (1 + env.voltageDrift) : 0;
    return inductionCircuit(source, slip, env, starting ? motor : woundMotor,
      starting ? 0 : rotorSteps[controls.rst], test === 'starDelta' && controls.mode === 0);
  }

  function startSpeedTest(test, controls, dynamic, env) {
    const circuit = startSpeedCircuit(test, controls, dynamic, env);
    const meter = threePhase(circuit, env);
    const n = Math.min(nominalSpeed, tachometer(limit(dynamic.n + env.rpmRipple, 0, nominalSpeed), env));
    const tStart = dynamic.energized ? sensed(circuit.gapPower / synchronousOmega, env, 11, 3) : 0;
    return {
      ...meter, n, temperature: env.temperature, runTime: dynamic.runTime,
      iPeak: test === 'rotorStart' ? meter.i : dynamic.iPeak,
      tStart: test === 'rotorStart' ? tStart : dynamic.tStart,
      force: test === 'rotorStart' ? rounded(tStart / woundMotor.forceArm, 2) : null,
      mode: test === 'direct' ? 'Δ 直接起动' : controls.mode === 0 ? 'Y 接起动' : 'Y → Δ',
      startVoltage: dynamic.startVoltage,
      switchCurrent: dynamic.switchCurrent,
      rst: rotorSteps[controls.rst],
      slip: (nominalSpeed - n) / nominalSpeed * 100,
      torque: dynamic.energized && n > 0 ? Math.max(0, sensed(dynamic.load, env, 11, 3)) : 0,
      ifield: sensed(dynamic.field, env, 10, 3)
    };
  }

  function woundSpeed(source, torque, rst, env) {
    if (!source) return 0;
    let low = 0;
    let high = Math.min(1, rotorResistance(woundMotor, env, rst) / 55);
    const gapPower = (torque + 0.049) * synchronousOmega;
    if (inductionCircuit(source, high, env, woundMotor, rst).gapPower < gapPower) return 0;
    for (let i = 0; i < 18; i++) {
      const middle = (low + high) / 2;
      if (inductionCircuit(source, middle, env, woundMotor, rst).gapPower < gapPower) low = middle;
      else high = middle;
    }
    return nominalSpeed * (1 - (low + high) / 2);
  }

  function initialDynamics() {
    return {
      energized: false, n: 0, voltage: 0, field: 0, fieldDirection: 0, load: 0, heat: 0, time: 0, angle: 0,
      overTime: 0, settling: 0, iPeak: 0, tStart: 0, runTime: 0, startVoltage: 0, switchCurrent: null
    };
  }

  function reading(lab, test, controls, dynamic, realism, seed) {
    const env = environment(realism, dynamic.time, dynamic.heat, seed, dynamic.n);
    if (test === 'dc') return coldResistance(lab, controls, dynamic, env);
    if (test === 'polarity') return polarityTest(controls, dynamic, env);
    if (lab === 5) return generatorTest(test, controls, dynamic, env);
    if (lab === 7) return parameterTest(test, controls, dynamic, env);
    if (lab === 9) return startSpeedTest(test, controls, dynamic, env);
    return motorTest(test, controls, dynamic, env);
  }

  function advance(lab, test, controls, dynamic, realism, seed, dt) {
    const on = dynamic.energized;
    const env = environment(realism, dynamic.time, dynamic.heat, seed, dynamic.n);
    const volts = on ? controls.voltage ?? 0 : 0;
    const field = on ? controls.field ?? 0 : 0;
    const load = on ? controls.load ?? 0 : 0;
    dynamic.time += dt;
    dynamic.settling = Math.max(0, dynamic.settling - dt);
    dynamic.voltage = lab === 9 && startupTest(test) ? volts : approach(dynamic.voltage, volts, dt, 0.18);
    if (Math.abs(field - dynamic.field) > 0.0002) dynamic.fieldDirection = Math.sign(field - dynamic.field);
    dynamic.field = approach(dynamic.field, field, dt, 0.21);
    dynamic.load = approach(dynamic.load, load, dt, 0.24);
    if (lab === 9 && on && startupTest(test)) {
      const circuit = startSpeedCircuit(test, controls, dynamic, env);
      const torque = circuit.gapPower / synchronousOmega;
      if (dynamic.runTime === 0 || (dynamic.startVoltage > 0 && dynamic.runTime <= 2.3 &&
        (test !== 'starDelta' || controls.mode === 0))) {
        const meter = threePhase(circuit, env);
        dynamic.iPeak = Math.max(dynamic.iPeak, meter.i);
        if (dynamic.runTime === 0) {
          dynamic.tStart = sensed(torque, env, 11, 3);
          dynamic.startVoltage = meter.u;
        }
      }
      dynamic.n = limit(dynamic.n + (torque - 0.049) / 0.012 * 60 / revolution * dt, 0, nominalSpeed);
    } else {
      let target = 0;
      if (on && test === 'rotorSpeed') {
        target = woundSpeed(dynamic.voltage * (1 + env.voltageDrift), dynamic.load, rotorSteps[controls.rst], env);
      } else if (on && !['dc', 'static', 'locked', 'polarity', 'rotorStart'].includes(test)) {
        target = lab === 8 ? targetMotorSpeed(dynamic.voltage, load, env) : controls.n;
        if (lab === 5) target -= 2.2 * env.variation * dynamic.load;
      }
      dynamic.n = approach(dynamic.n, target, dt, target > 0 ? 0.56 : 0.42);
    }
    if (lab === 9 && on) dynamic.runTime += dt;
    if (dynamic.n < 0.05) dynamic.n = 0;
    dynamic.angle = (dynamic.angle + (nominalSpeed - dynamic.n - env.rpmRipple) / 30 * revolution * dt) % revolution;
    const current = reading(lab, test, controls, dynamic, realism, seed).i ?? 0;
    const ratedCurrent = lab === 9 && !startupTest(test) ? woundMotor.current
      : lab >= 8 ? motor.current : generator.current;
    const thermalTarget = on ? limit(27 * (current / ratedCurrent) ** 2 + (dynamic.n > 0 ? 3 : 0), 0, 52) : 0;
    dynamic.heat = approach(dynamic.heat, thermalTarget, dt, on ? 68 : 94);
  }

  function linearFit(points) {
    if (points.length < 3) return null;
    const count = points.length;
    const xMean = points.reduce((sum, p) => sum + p[0], 0) / count;
    const yMean = points.reduce((sum, p) => sum + p[1], 0) / count;
    const spread = points.reduce((sum, p) => sum + (p[0] - xMean) ** 2, 0);
    if (spread < 1e-8) return null;
    const slope = points.reduce((sum, p) => sum + (p[0] - xMean) * (p[1] - yMean), 0) / spread;
    return { slope, intercept: yMean - slope * xMean };
  }

  globalThis.MachineLab = Object.freeze({
    root3, generator, woundMotor, rotorSteps, startupTest, limit, rounded, approach,
    environment, sensed, tachometer, threePhase, drivenGenerator, reading, advance, initialDynamics, linearFit
  });
})();
