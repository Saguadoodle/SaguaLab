(() => {
  'use strict';

  const pi = Math.PI;
  const tau = 2 * pi;
  const omega = tau * 50;
  const radians = degrees => degrees * pi / 180;
  const degrees = angle => angle * 180 / pi;
  const wrap = (value, period) => ((value % period) + period) % period;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const phaseVoltage = (rms, angle) => Math.SQRT2 * rms * Math.sin(angle);
  const alphaControl = (min, max, value) => control('alpha', '触发角 α', '°', min, max, value);
  const controlVoltage = control('u2', '交流有效值 U₂', 'V', 100, 220, 220);
  const phaseControl = control('u2', '相电压有效值 U₂', 'V', 60, 130, 115);
  const resistance = control('r', '负载电阻 R', 'Ω', 30, 450, 90);
  const inductance = control('l', '负载电感 L', 'mH', 50, 700, 700, 10);
  const frequency = control('fr', '调制频率 fᵣ', 'Hz', 5, 60, 30);
  const modulation = control('m', '调制度 m', '', .1, .9, .7, .01);
  const busVoltage = control('e', '直流母线 E', 'V', 0, 220, 200);
  const lamp = control('r', '灯泡等效电阻 R', 'Ω', 30, 450, 100);
  const lampInductance = control('l', '负载电感 L', 'mH', 20, 700, 200, 10);

  const waves = {
    supply: ['u₂', 'V'], trapezoid: ['同步梯形波', 'V'], ramp: ['充电锯齿波', 'V'],
    pulse: ['触发脉冲', 'V'], ud: ['u_d', 'V'], vt: ['u_VT', 'V'], id: ['i_d', 'A'],
    ua: ['u_a', 'V'], ur: ['u_r', 'V'], uc: ['u_c', 'V'],
    pwmPlus: ['PWM+', 'V'], pwmMinus: ['PWM−', 'V'],
    gate1: ['SPWM1', 'V'], gate2: ['SPWM2', 'V'],
    bridge: ['桥输出', 'V'], uo: ['滤波后 u_o', 'V'], io: ['i_o', 'A'],
    pwmA: ['11 脚 (A)', 'V'], pwmB: ['14 脚 (B)', 'V'], pwm: ['PWM', 'V'],
    uge: ['u_GE', 'V'], uce: ['u_CE', 'V'], chopperUo: ['u_o', 'V'], diode: ['u_D (A−K)', 'V']
  };

  const dcFields = [
    ['ud', 'U_d 读数 (V)'], ['theory', 'U_d 理论值 (V)'], ['id', 'I_d 读数 (A)'], ['ratio', 'U_d/U₂']
  ];
  const angleSweep = [30, 60, 90, 120, 150, 170];
  const threeSweep = [0, 30, 60, 90, 120, 150];
  const frequencySweep = [5, 10, 20, 30, 40, 50, 60];

  function control(key, label, unit, min, max, value, step = 1) {
    return { key, label, unit, min, max, value, step };
  }

  function rectifier(key, title, table, note, controls, channels, samples, extra = []) {
    return {
      key, title, table, note, controls, channels,
      columns: [...dcFields, ...extra], meters: [...dcFields, ...extra],
      curve: { key: 'alpha', x: 'α (°)', y: 'U_d/U₂', measured: 'ratio', theory: 'theoryRatio' },
      samples: samples.map(entry => typeof entry === 'number' ? { alpha: entry } : entry)
    };
  }

  function inverter(key, title, table, note, controls, channels, columns) {
    return {
      key, title, table, note, controls, channels, columns, meters: columns,
      samples: frequencySweep.map(fr => ({ fr })),
      curve: key === 'control' ? null : { key: 'fr', x: 'fᵣ (Hz)', y: 'Uₒ (V RMS)', measured: 'rms', theory: 'theoryRms' }
    };
  }

  const outputFields = [
    ['fc', '载波频率 f꜀ (Hz)'], ['fo', '输出频率 fₒ (Hz)'], ['peak', 'Uₒ 幅值 (V)'],
    ['rms', 'Uₒ 有效值 (V)'], ['theoryRms', 'Uₒ 理论值 (V RMS)'], ['current', 'Iₒ 有效值 (A)'],
    ['lag', '电流滞后角 (°)']
  ];

  const chopperVoltage = control('ur', '给定 Uᵣ', 'V', 1.4, 2.5, 2, .01);
  const chopperSamples = [1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.5].map(ur => ({ ur }));
  const dutyField = ['pwmDuty', 'PWM 占空比 α (%)'];
  const pwmFields = [
    ['dutyA', '11 脚 A 占空比 (%)'], ['dutyB', '14 脚 B 占空比 (%)'], dutyField,
    ['phase', 'A/B 相位差 (°)'], ['deadTime', '当前死区 (µs)'], ['minDeadTime', '最小死区 (µs)'],
    ['waveform', 'A/B/PWM 波形'], ['pinAmplitude', 'A/B 幅值 (V)'], ['pwmAmplitude', 'PWM 幅值 (V)'],
    ['pinFrequency', 'A/B 频率 (Hz)'], ['pwmFrequency', 'PWM 频率 (Hz)']
  ];
  const polarityLabel = inverted => inverted ? '反极性' : '同极性';

  function chopperSpec(key, title, figure, formula, inverted = false) {
    const columns = [
      dutyField, ['output', '|Uₒ| 读数 (V)'], ['idealOutput', '|Uₒ| 理论值 (V)'],
      ['outputCurrent', 'Iₒ (mA)'], ['inputCurrent', 'Iᵢ (mA)'],
      ['polarity', '输出极性'], ['conversion', '变换状态'], ['protection', '负载电流状态']
    ];
    return {
      key, title, inverted, table: '表 3-44 · ' + title,
      note: '图 3-' + figure + ' · |Uₒ| = ' + formula + '，' + polarityLabel(inverted) +
        '。表 3-43 的各波形共用虚拟时间轴。PWM 与 u_GE 同相，IGBT 导通时 u_CE 降为零，VD 反偏。',
      controls: [chopperVoltage, control('e', '直流母线 E', 'V', 10, 50, 30),
        control('r', '负载电阻 R', 'Ω', 100, 900, 900, 10)],
      channels: [['pwm', 'uge'], ['pwm', 'uce'], ['pwm', 'chopperUo'], ['pwm', 'diode']],
      columns, meters: columns.slice(0, -1), samples: chopperSamples,
      curve: { input: 'ur', key: 'pwmDuty', x: '占空比 α (%)', y: '|Uₒ| (V)', measured: 'output', theory: 'idealOutput' }
    };
  }

  const labs = {
    1: {
      title: '单相半波可控整流',
      tests: [
        {
          key: 'trigger', title: '触发电路调试', table: '触发电路调试记录',
          note: '改变触发角，比较同步梯形波、充电锯齿波与触发脉冲的位置。',
          controls: [alphaControl(30, 170, 60)], channels: [['trapezoid', 'ramp'], ['ramp', 'pulse'], ['supply', 'pulse']],
          columns: [['pulseTime', '脉冲延时 (ms)'], ['lineFrequency', '同步频率 (Hz)']],
          meters: [['pulseTime', '脉冲延时 (ms)'], ['lineFrequency', '同步频率 (Hz)']],
          samples: angleSweep.map(alpha => ({ alpha }))
        },
        rectifier('single-r', '电阻性负载', '表 3-2 / 3-3 · 电阻性负载',
          '电阻电流与负载电压同相。使用 U_d/U₂ 曲线观察触发角对平均电压的影响。',
          [alphaControl(30, 170, 60), controlVoltage, resistance], [['ud', 'vt'], ['ud', 'id'], ['supply', 'ud']], angleSweep),
        rectifier('single-rl', '电阻电感性负载', '表 3-4 / 3-5 / 3-6 / 3-7 · 电阻电感性负载',
          '改变 R 或 L，比较阻抗角和熄弧角。电感使电源过零后电流仍继续流动。',
          [alphaControl(30, 170, 60), controlVoltage, resistance, inductance], [['ud', 'id'], ['supply', 'ud'], ['ud', 'vt']],
          [...angleSweep, { alpha: 60, r: 50, l: 700 }, { alpha: 60, r: 180, l: 300 }],
          [['phi', '阻抗角 φ (°)'], ['extinction', '熄弧角 θ₂ (°)']]),
        rectifier('freewheel', '阻感负载与续流二极管', '表 3-8 / 3-9 · 续流二极管',
          'VD 经开关 S 接入，与负载反并联。电源过零后电流改由 VD 续流，负载负压段消失。',
          [alphaControl(30, 170, 60), controlVoltage, resistance, inductance], [['ud', 'id'], ['supply', 'ud'], ['ud', 'vt']],
          angleSweep, [['phi', '阻抗角 φ (°)']])
      ]
    },
    3: {
      title: '三相半波可控整流及有源逆变',
      tests: [
        rectifier('three-r', '电阻性负载', '表 3-15 / 3-16 · 电阻性负载',
          'α 从自然换相点起算。超过 30° 后负载电压和电流出现断续。',
          [alphaControl(0, 150, 30), phaseControl, resistance], [['ua', 'ud'], ['ud', 'id']], threeSweep),
        rectifier('three-rl', '电阻电感性负载', '表 3-17 / 3-18 · 电阻电感性负载',
          '用连续导通电压公式作理论对照。CH1 可叠加相电压 u_a 作为参考，与 u_d、i_d 同步显示。',
          [alphaControl(0, 90, 45), phaseControl, resistance, inductance], [['ud', 'id'], ['ua', 'ud']], [0, 15, 30, 45, 60, 75, 90]),
        rectifier('active', '三相半波有源逆变', '表 3-19 / 3-20 · 有源逆变',
          '直流反电动势维持电流。α 大于 90° 时 U_d 为负，换相裕角 β 的下限为 30°。',
          [alphaControl(60, 150, 120), phaseControl, resistance, inductance,
            control('emf', '直流反电动势 Eᵈ', 'V', 150, 220, 180)],
          [['ua', 'ud'], ['ud', 'id']], [60, 75, 90, 105, 120, 135, 150],
          [['beta', '逆变角 β (°)'], ['mode', '运行状态']])
      ]
    },
    9: {
      title: '直流斩波电路的性能研究',
      tests: [
        {
          key: 'chopper-pwm', title: 'SG3525 控制与驱动电路测试', table: '表 3-41 / 3-42 · SG3525 与 PWM',
          note: '比较 A/B 两路的半周期偏移及交替脉冲间的死区。升高 Uᵣ 至 2.5 V 可观测本实验调节范围内的最小死区。',
          controls: [chopperVoltage], channels: [['pwmA', 'pwmB'], ['pwmA', 'pwm'], ['pwmB', 'pwm']],
          columns: pwmFields, meters: pwmFields, samples: chopperSamples
        },
        chopperSpec('buck', 'Buck 降压', 20, 'αE'),
        chopperSpec('boost', 'Boost 升压', 21, 'E/(1−α)'),
        chopperSpec('buck-boost', 'Boost-Buck 升降压', 22, 'αE/(1−α)', true),
        chopperSpec('cuk', 'Cuk 斩波', 23, 'αE/(1−α)', true),
        chopperSpec('sepic', 'Sepic 斩波', 24, 'αE/(1−α)'),
        chopperSpec('zeta', 'Zeta 斩波', 25, 'αE/(1−α)')
      ]
    },
    10: {
      title: '单相正弦波脉宽调制（SPWM）逆变',
      tests: [
        inverter('control', '控制信号观测', '表 3-46 · 控制信号观测',
          '测试档载波固定为 180 Hz，主电路断开。改变 fᵣ，观察异步调制与两路驱动的死区。',
          [frequency, modulation], [['ur', 'uc'], ['pwmPlus', 'pwmMinus'], ['gate1', 'gate2']],
          [['fc', '载波频率 f꜀ (Hz)'], ['deadTime', '死区 (µs)'], ['referencePeak', 'u_r 幅值 (V)']]),
        inverter('lamp-r', '灯泡电阻性负载', '灯泡电阻性负载记录',
          '运行档载波为 10 kHz。比较桥输出与 LC 滤波后电压，观察灯泡电流与电压同相。',
          [frequency, modulation, busVoltage, lamp], [['bridge', 'uo'], ['uo', 'io']], outputFields),
        inverter('lamp-rl', '灯泡与电感负载', '灯泡与电感负载记录',
          '运行档载波为 10 kHz。用 u_o 与 i_o 比较电感引起的相位滞后。',
          [frequency, modulation, busVoltage, lamp, lampInductance], [['bridge', 'uo'], ['uo', 'io']], outputFields)
      ]
    }
  };

  function singlePhase(key, values) {
    const { u2 = 220, r = 90, l = 0 } = values;
    const alpha = radians(clamp(values.alpha, 30, 170));
    const peak = Math.SQRT2 * u2;
    const phi = Math.atan2(omega * l / 1000, r);
    const resistanceOnly = key === 'single-r';
    const freewheel = key === 'freewheel';
    const decay = angle => Math.exp(-angle / Math.tan(phi));
    const gain = peak * Math.cos(phi) / r;
    const transient = angle => gain * (Math.sin(angle - phi) - Math.sin(alpha - phi) * decay(angle - alpha));
    let extinction = pi;
    if (!resistanceOnly && !freewheel) {
      let low = pi;
      let high = tau;
      for (let i = 0; i < 48; i++) {
        const mid = (low + high) / 2;
        if (transient(mid) > 0) low = mid;
        else high = mid;
      }
      extinction = (low + high) / 2;
    }

    // For VD the end-of-cycle current becomes the initial current at the next firing pulse.
    const tail = freewheel ? transient(pi) : 0;
    const initial = freewheel ? tail * decay(pi + alpha) / (1 - decay(tau)) : 0;
    const end = freewheel ? tail + initial * decay(pi - alpha) : 0;
    const theory = resistanceOnly || freewheel ? .45 * u2 * (1 + Math.cos(alpha)) / 2 :
      peak * (Math.cos(alpha) - Math.cos(extinction)) / tau;
    const metrics = {
      theory, theoryRatio: theory / u2, id: theory / r,
      phi: degrees(phi), extinction: degrees(extinction)
    };
    return {
      metrics, duration: .04,
      sample(time) {
        const angle = wrap(time * omega, tau);
        const supply = phaseVoltage(u2, angle);
        const conducting = angle >= alpha && angle < extinction;
        const ud = conducting ? supply : 0;
        let id = 0;
        if (resistanceOnly) id = ud / r;
        else if (conducting) id = Math.max(0, transient(angle) + initial * decay(angle - alpha));
        else if (freewheel) id = end * decay(wrap(angle - pi, tau));
        return { supply, ud, id, vt: supply - ud };
      }
    };
  }

  function trigger(values) {
    const alpha = radians(clamp(values.alpha, 30, 170));
    return {
      duration: .04, metrics: { pulseTime: alpha / omega * 1000, lineFrequency: 50 },
      sample(time) {
        const angle = wrap(time * omega, tau);
        const trapezoid = 12 * clamp(Math.sin(angle) * 4, 0, 1);
        const ramp = angle < alpha ? trapezoid / 12 * 8 * (1 - Math.exp(-2 * angle / alpha)) : 0;
        const pulse = angle >= alpha && angle < alpha + radians(7) ? 8 : 0;
        return { supply: phaseVoltage(12, angle), trapezoid, ramp, pulse };
      }
    };
  }

  function threePhase(key, values) {
    const { u2, r, emf = 0, l = 0 } = values;
    const active = key === 'active';
    const resistanceOnly = key === 'three-r';
    const angle = clamp(values.alpha, active ? 60 : 0, key === 'three-rl' ? 90 : 150);
    const alpha = radians(angle);
    const peak = Math.SQRT2 * u2;
    const start = pi / 6 + alpha;
    const sector = tau / 3;
    const cosine = angle === 90 ? 0 : Math.cos(alpha);
    const theory = resistanceOnly && angle > 30 ? .675 * u2 * (1 + Math.cos(start)) : 1.17 * u2 * cosine;
    let meanCurrent = theory / r;
    let currentAt;
    if (!resistanceOnly) {
      // RL response over one 120° sector with periodic boundary conditions.
      const phi = Math.atan2(omega * l / 1000, r);
      const gain = peak * Math.cos(phi) / r;
      const decay = offset => Math.exp(-offset / Math.tan(phi));
      const rippleStart = gain * (Math.sin(start + sector - phi) - Math.sin(start - phi)) / (1 - decay(sector));
      currentAt = offset => Math.max(0, emf / r + gain * Math.sin(start + offset - phi) + rippleStart * decay(offset));
      // Use the sampled positive current when the continuous approximation predicts a negative current.
      meanCurrent = 0;
      for (let i = 0; i < 120; i++) meanCurrent += currentAt(sector * (i + .5) / 120) / 120;
    }
    const metrics = {
      theory, theoryRatio: theory / u2, id: meanCurrent, beta: 180 - angle,
      mode: angle > 90 ? '逆变' : angle === 90 ? '零平均电压' : '整流'
    };
    return {
      metrics, duration: .04,
      sample(time) {
        const phase = time * omega;
        const offset = wrap(phase - start, sector);
        const switchedPhase = start + offset;
        const ua = phaseVoltage(u2, phase);
        const switchedVoltage = phaseVoltage(u2, switchedPhase);
        const ud = resistanceOnly ? Math.max(0, switchedVoltage) : switchedVoltage;
        const id = resistanceOnly ? ud / r : currentAt(offset);
        return { ua, ud, id };
      }
    };
  }

  function spwm(key, values) {
    const test = key === 'control';
    const { fr, m, e = 0, r = 100, l = 0 } = values;
    const fc = test ? 180 : 10000;
    // The low-speed test setting stretches the dead time for observation.
    const dead = test ? .0003 : .000002;
    const w = tau * fr;
    const loadX = w * l / 1000;
    const impedance = Math.hypot(r, loadX);
    const lag = Math.atan2(loadX, r);
    const filterX = w * .002;
    const filterC = w * .0000047;
    const real = 1 - filterX * filterC + filterX * loadX / impedance ** 2;
    const imaginary = filterX * r / impedance ** 2;
    const filterPhase = Math.atan2(imaginary, real);
    const peak = m * e / Math.hypot(real, imaginary);
    const rms = peak / Math.SQRT2;
    const metrics = {
      fc, fo: fr, referencePeak: 5 * m, deadTime: dead * 1e6, peak, rms, theoryRms: rms,
      current: rms / impedance, lag: degrees(lag)
    };
    const carrier = time => 1 - 4 * Math.abs(wrap(time * fc, 1) - .5);
    const reference = time => m * Math.sin(w * time);
    const comparator = time => reference(time) >= carrier(time);
    return {
      metrics, duration: 2 / fr, carrier: fc,
      sample(time) {
        const modulated = comparator(time);
        const previous = time - dead;
        const halfPeriod = .5 / fc;
        const boundary = Math.floor(time / halfPeriod) * halfPeriod;
        // Check carrier turning points too, so a narrow pulse cannot bypass the turn-on delay.
        const settled = modulated === comparator(previous) &&
          (boundary <= previous || modulated === comparator(boundary));
        const gate1 = settled && modulated;
        const gate2 = settled && !modulated;
        const phase = w * time - filterPhase;
        return {
          ur: 5 * reference(time), uc: 5 * carrier(time),
          pwmPlus: modulated ? 5 : 0, pwmMinus: modulated ? 0 : 5,
          gate1: gate1 ? 5 : 0, gate2: gate2 ? 5 : 0,
          bridge: e * (gate1 - gate2), uo: peak * Math.sin(phase), io: peak / impedance * Math.sin(phase - lag)
        };
      }
    };
  }

  function chopperDuty(ur) {
    return .5 * (clamp(ur, chopperVoltage.min, chopperVoltage.max) - 1);
  }

  function chopper(spec, values, voltageScale) {
    const { ur = chopperVoltage.value, e = 30, r = 900 } = values;
    const duty = chopperDuty(ur);
    // A and B alternate at half the merged PWM frequency.
    const pwmFrequency = 10000;
    const pinFrequency = pwmFrequency / 2;
    const pinAmplitude = 12;
    const pwmAmplitude = 5;
    const pwmDuty = duty * 100;
    const controlOnly = spec.key === 'chopper-pwm';
    const buck = spec.key === 'buck';
    const boost = spec.key === 'boost';
    const bus = clamp(e, 10, 50);
    const gain = buck ? duty : (boost ? 1 : duty) / (1 - duty);
    const idealOutput = bus * gain;
    const output = idealOutput * voltageScale;
    const load = clamp(r, 100, 900);
    const outputCurrent = 1000 * output / load;
    // Ideal input power with a simple output-voltage loss model at nonzero realism.
    const inputCurrent = gain * outputCurrent;
    const overcurrent = !controlOnly && outputCurrent > 200;
    const polarity = spec.inverted ? -1 : 1;
    const blocking = buck ? bus : boost ? idealOutput : bus + idealOutput;
    const capacitor = 470e-6;
    const ripple = buck || spec.key === 'cuk' || spec.key === 'zeta'
      ? output * (1 - duty) / (8 * .007 * capacitor * pwmFrequency ** 2)
      : output / load * duty / (capacitor * pwmFrequency);
    const metrics = controlOnly ? {
      dutyA: pwmDuty / 2, dutyB: pwmDuty / 2, pwmDuty, phase: 180,
      deadTime: (1 - duty) / pwmFrequency * 1e6,
      minDeadTime: (1 - chopperDuty(chopperVoltage.max)) / pwmFrequency * 1e6,
      waveform: '矩形脉冲', pinAmplitude, pwmAmplitude, pinFrequency, pwmFrequency
    } : {
      pwmDuty, idealOutput, output, outputCurrent, inputCurrent,
      polarity: polarityLabel(spec.inverted),
      conversion: gain < 1 ? '降压' : gain > 1 ? '升压' : '等幅',
      protection: overcurrent ? '超过 200 mA' : '正常'
    };
    return {
      metrics, overcurrent, duration: 4 / pwmFrequency,
      sample(time) {
        const phase = wrap(time * pinFrequency, 1);
        const tick = phase * 2;
        const cycle = tick % 1;
        const on = cycle < duty;
        const pwm = on ? pwmAmplitude : 0;
        if (controlOnly) return { pwmA: on && tick < 1 ? pinAmplitude : 0, pwmB: on && tick >= 1 ? pinAmplitude : 0, pwm };
        const ripplePosition = on ? .5 - cycle / duty : (cycle - duty) / (1 - duty) - .5;
        return {
          pwm, uge: on ? 15 : 0, uce: on ? 0 : blocking,
          chopperUo: polarity * (output + ripple * ripplePosition), diode: on ? -blocking : 0
        };
      }
    };
  }

  function simulate(spec, values, realism = 0) {
    const key = spec.key;
    const level = clamp(realism, 0, 100) / 50;
    const strength = level <= 1 ? level : 1 + (level - 1) * .6;
    const voltageScale = 1 - strength * .014;
    if (labs[9].tests.includes(spec)) return chopper(spec, values, voltageScale);
    const model = key === 'trigger' ? trigger(values) : labs[1].tests.includes(spec) ? singlePhase(key, values) :
      labs[3].tests.includes(spec) ? threePhase(key, values) : spwm(key, values);
    const currentScale = 1 - strength * .021;
    const metrics = { ...model.metrics };
    if ('theory' in metrics) {
      metrics.ud = metrics.theory * voltageScale;
      metrics.ratio = metrics.ud / values.u2;
      metrics.id *= currentScale;
    }
    if ('rms' in metrics) {
      metrics.rms *= voltageScale;
      metrics.peak *= voltageScale;
      metrics.current *= currentScale;
    }
    return {
      ...model, metrics,
      sample(time) {
        const sample = model.sample(time);
        for (const key of ['ud', 'vt', 'bridge', 'uo']) if (key in sample) sample[key] *= voltageScale;
        for (const key of ['id', 'io']) if (key in sample) sample[key] *= currentScale;
        return sample;
      }
    };
  }

  globalThis.PowerElectronicsLab = { labs, waves, simulate };
})();
