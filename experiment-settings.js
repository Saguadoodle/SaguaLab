(() => {
  'use strict';

  const { generator, woundMotor, rotorSteps } = globalThis.MachineLab;
  const generatorRating = `虚拟 GS · Y 接 · ${generator.voltage} V · ${generator.current.toFixed(2)} A · ${generator.speed} r/min`;
  const workingCurrent = generator.workingCurrent.toFixed(2);
  const f = (key, name, unit, places = 1) => ({ key, name, unit, places });
  const knob = (key, name, unit, min, max, step, initial = 0) => ({ key, name, unit, min, max, step, initial });
  const choice = (key, name, options, live = false) => ({ key, name, options, initial: 0, live });

  const fields = {
    n: f('n', '转速 n', 'r/min'), u: f('u', '线电压 U', 'V'), i: f('i', '平均线电流 I', 'A', 3),
    ifield: f('ifield', '励磁 I_f', 'A', 3), p: f('p', '有功 P', 'W'),
    pf: f('pf', '功率因数 cosφ', '', 3), ua: f('uab', 'U_AB', 'V'), ub: f('ubc', 'U_BC', 'V'), uc: f('uca', 'U_CA', 'V'),
    ia: f('ia', 'I_A', 'A', 3), ib: f('ib', 'I_B', 'A', 3), ic: f('ic', 'I_C', 'A', 3),
    wa: f('wattA', 'PⅠ', 'W'), wc: f('wattC', 'PⅡ', 'W'),
    udc: f('udc', '直流电压 U', 'V', 3), idc: f('idc', '直流电流 I', 'A', 3),
    r: f('r', '每相 R', 'Ω', 3), r20: f('r20', 'R₂₀', 'Ω', 3), temperature: f('temperature', '绕组温度', '°C'),
    pair: f('pair', '绕组', ''), x: f('x', '电抗 X', 'Ω', 2), r2: f('r2', '电阻 R₂', 'Ω', 2),
    rotor: f('rotor', '转子机械角', '°', 0), axis: f('axis', '轴位', ''),
    umin: f('uMin', 'Umin', 'V'), umax: f('uMax', 'Umax', 'V'), imin: f('iMin', 'Imin', 'A', 3), imax: f('iMax', 'Imax', 'A', 3),
    xd: f('xd', 'X_d', 'Ω', 2), xq: f('xq', 'X_q', 'Ω', 2), field: f('field', '励磁绕组感应电流', 'A', 3),
    u1: f('u', '单相电压 U', 'V', 2), i1: f('i', '回路电流 I', 'A', 3), p1: f('p', '单相功率 P', 'W', 2),
    slip: f('slip', '测速转差率 s', '%', 2), strobeSlip: f('strobeSlip', '频闪转差率 s', '%', 2),
    marks: f('marks', '后移标记数 K', '', 0), duration: f('duration', '计数时长', 's', 0),
    phaseSet: f('phaseSet', '串联绕组', ''), induced: f('induced', '第三相感应电压', 'V', 2),
    joint: f('joint', '连接判定', ''),
    torque: f('torque', '轴上转矩 T₂', 'N·m', 3), p2: f('p2', '轴输出 P₂', 'W'), eta: f('efficiency', '效率 η', '%'),
    dynamometer: f('dynamometer', '测功机负载 I_F', 'A', 3),
    rk: f('rk', 'R_k', 'Ω', 2), xk: f('xk', 'X_k', 'Ω', 2), r2m: f('r2', 'R′₂', 'Ω', 2),
    loss: f('residualLoss', 'P₀ − 定子铜耗', 'W'),
    iPeak: f('iPeak', '起动峰值 I_st', 'A', 3), tStart: f('tStart', '起动转矩 T_st', 'N·m', 3),
    force: f('force', '测力计 F', 'N', 2), rst: f('rst', '每相附加电阻 R_st', 'Ω', 0),
    mode: f('mode', '起动方式', ''), startVoltage: f('startVoltage', '合闸线电压 U_st', 'V'),
    switchCurrent: f('switchCurrent', '换接电流 I_Δ', 'A', 3), runTime: f('runTime', '连续通电', 's')
  };

  const {
    n, u, i, ifield, p, pf, ua, ub, uc, ia, ib, ic, wa, wc, udc, idc, r, r20, temperature, pair, x, r2,
    rotor, axis, umin, umax, imin, imax, xd, xq, field, u1, i1, p1, slip, strobeSlip, marks, duration,
    phaseSet, induced, joint, torque, p2, eta, dynamometer, rk, xk, r2m, voltageSq, loss,
    iPeak, tStart, force, rst, mode, startVoltage, switchCurrent, runTime
  } = fields;
  const phaseVoltages = [ua, ub, uc, u];
  const phaseCurrents = [ia, ib, ic, i];
  const powerColumns = [wa, wc, p, pf];
  const drive = knob('n', '原动机转速设定', 'r/min', 1420, 1560, 1, 1500);
  const fieldKnob = (max) => knob('field', '励磁设定 I_f', 'A', 0, max, 0.001);
  const genLoad = knob('load', '负载电流设定', 'A', 0, generator.workingCurrent, 0.005);
  const variac = (max, step = 1) => knob('voltage', '调压器给定', 'V', 0, max, step);
  const motorLoad = knob('load', '测功机负载设定', 'N·m', 0, 1.09, 0.005);
  const windingNames = ['A–X', 'B–Y', 'C–Z'];
  const rotorResistance = choice('rst', '转子电阻（每相）', rotorSteps.map(value => value + ' Ω'), true);
  const speedResistance = { ...rst, name: '每相附加电阻 r_st' };
  const calibratedField = { ...ifield, name: '测功机励磁 I_f（50 mA 校正档）' };

  function startup(starDelta) {
    return {
      label: starDelta ? 'Y–Δ 换接起动' : 'Δ 直接起动',
      circuit: ['DD01 三相调压器', 'D32 · D33', starDelta ? 'DJ16 · D51 换接开关' : 'DJ16 定子 · Δ'],
      controls: starDelta ? [variac(220), choice('mode', '开关 S', ['Y 接', 'Δ 接'], true)] : [variac(220)],
      meters: [u, i, n, iPeak, tStart, ...(starDelta ? [switchCurrent] : [])],
      table: [mode, startVoltage, iPeak, tStart, ...(starDelta ? [switchCurrent] : [])],
      plot: [startVoltage, iPeak, tStart],
      instruction: '先从零调压至 220 V（降压试验可用 110–219 V），断电并等转子停稳。保持调压器设定，再合闸捕获起动峰值。' +
        (starDelta ? '合闸前将 S 置 Y 接，等待转速稳定后换至 Δ，再记录。' : '待转速稳定后记录。'),
      point: '观察 I(t) 起动波形。在相同电压下比较两种起动方式，Y 接的起动线电流和转矩约为 Δ 接的 1/3。'
    };
  }

  function dc(max) {
    return {
      label: '冷态直流电阻',
      circuit: ['直流调流电源', '电流表串联', '单相定子绕组', '绕组两端接电压表'],
      controls: [choice('pair', '被测绕组', windingNames), knob('dc', '试验电流', 'A', 0, max, 0.001)],
      meters: [udc, idc, r, temperature],
      table: [pair, udc, idc, r, temperature, r20],
      plot: [idc, r20],
      instruction: '停机后选一相绕组，接入伏安法回路。用小电流测三组，再换相。提高拟真程度可观察热态测值及其 20 °C 折算值。',
      point: 'R = U/I，使用单相绕组端电压。等绕组接近环境温度后可测冷态值。'
    };
  }

  function external(pfTarget, loadName) {
    return {
      label: '外特性 ' + pfTarget,
      circuit: ['直流原动机', '同步发电机 GS · Y', loadName, '三相 U、I 与两瓦特表'],
      controls: [drive, fieldKnob(0.31), genLoad],
      meters: [n, ifield, u, i, p, pf],
      table: [n, ifield, ...phaseVoltages, ...phaseCurrents, ...powerColumns],
      plot: [i, u],
      instruction: `先调到 U≈${generator.voltage} V、I≈${workingCurrent} A 并记录作为起点。随后固定励磁设定，保持转速与负载功率因数，逐步减载至空载。`,
      point: '外特性 U=f(I)。当前拟真程度的首条手动或辅助记录固定该曲线的励磁设定。'
    };
  }

  const labs = {
    5: {
      name: '三相同步发电机的运行特性',
      description: '单机带载。调节励磁与负载，测绘空载、短路及负载下的特性。',
      rating: generatorRating,
      first: 'open',
      tests: {
        dc: dc(0.12),
        open: {
          label: '空载特性',
          circuit: ['直流原动机', '同步发电机 GS · Y', '定子开路', '三相电压表'],
          controls: [drive, fieldKnob(0.24)],
          meters: [n, ifield, u, i],
          table: [n, ifield, ...phaseVoltages],
          plot: [ifield, u],
          instruction: '起动原动机并稳在 1500 r/min。增加励磁至 U₀≈286 V，再单向减励磁到零。靠近 220 V 时多取几点。',
          point: 'U₀=f(I_f)，I=0。提高拟真程度可观察剩磁电压以及升、降励磁的磁滞差。'
        },
        short: {
          label: '三相短路',
          circuit: ['直流原动机', '同步发电机 GS · Y', '三相端子短接', '三相电流表串联'],
          controls: [drive, fieldKnob(0.051)],
          meters: [n, ifield, i, u],
          table: [n, ifield, ...phaseCurrents, u],
          plot: [ifield, i],
          instruction: `励磁归零后起动，稳住 1500 r/min。短路试验中缓升励磁使 Iₖ 接近额定电流的 1.1 倍（${(generator.current * 1.1).toFixed(3)} A），然后逐次降低励磁并记录。`,
          point: 'Iₖ=f(I_f)。随着拟真程度增大，短接引线及电流表内阻产生可测的压降。'
        },
        inductive: {
          label: '纯电感负载',
          circuit: ['直流原动机', '同步发电机 GS · Y', '三相可调感性负载', '三相 U、I 与两瓦特表'],
          controls: [drive, fieldKnob(0.31), genLoad],
          meters: [n, ifield, u, i, p, pf],
          table: [n, ifield, ...phaseVoltages, ...phaseCurrents, ...powerColumns],
          plot: [ifield, u],
          instruction: `保持 n≈1500 r/min、I≈${workingCurrent} A，变化励磁并记录端电压。虚拟感性负载可直接调节电流设定。`,
          point: '在 I 恒定、cosφ≈0 条件下测 U=f(I_f)。提高拟真程度会计入负载线圈电阻。'
        },
        external1: external('1.0', '三相电阻负载'),
        external08: external('0.8', '三相阻感负载'),
        regulate: {
          label: '调节特性',
          circuit: ['直流原动机', '同步发电机 GS · Y', '三相电阻负载', '三相 U、I 与两瓦特表'],
          controls: [drive, fieldKnob(0.24), genLoad],
          meters: [n, ifield, u, i, p, pf],
          table: [n, ifield, ...phaseVoltages, ...phaseCurrents, ...powerColumns],
          plot: [i, ifield],
          instruction: '从空载开始调至 U≈220 V。每次增大负载后调节励磁，把 U 恢复到 220 V，再记录 I 与 I_f。',
          point: 'I_f=f(I)，保持 n≈1500 r/min、U≈220 V、cosφ≈1。'
        }
      }
    },
    7: {
      name: '三相同步电机参数的测定',
      description: '用低压试验测量直轴、交轴、负序、零序和超瞬变参数。',
      rating: generatorRating,
      first: 'slip',
      tests: {
        slip: {
          label: '转差法 X_d / X_q',
          circuit: ['三相低压电源', '定子 Y 接 · 正相序', 'MG 同向拖动', '励磁绕组接保护电阻'],
          controls: [variac(38, 0.5), knob('n', '原动机转速设定', 'r/min', 1470, 1530, 0.5, 1495)],
          meters: [u, i, n],
          table: [n, umax, imin, xd, umin, imax, xq],
          plot: [umax, xd, xq],
          instruction: '定子加 11–33 V，原动机缓慢接近同步转速，建议先调到 1495 r/min。观察电流包络，采集同一周期内配对的峰谷。',
          point: 'X_d≈Umax/(√3·Imin)，X_q≈Umin/(√3·Imax)。转差保持非零才能观察到峰谷。'
        },
        negative: {
          label: '负序 R₂ / X₂',
          circuit: ['三相低压电源', '定子 Y 接 · 反相序', 'MG 额定转速拖动', '励磁绕组短接'],
          controls: [variac(14, 0.1), drive],
          meters: [u, i, n, p, r2, x],
          table: [n, u, ...phaseCurrents, wa, wc, p, r2, x],
          plot: [i, x, r2],
          instruction: '将定子磁场接为与转子反向，励磁绕组短接。原动机稳在 1500 r/min 后升压，让 I≈0.14–0.18 A。',
          point: 'R₂=P/(3I²)，X₂=√[(U/(√3I))²−R₂²]。P 为两瓦特表代数和。'
        },
        zero: {
          label: '零序 X₀',
          circuit: ['单相低压电源', '三相绕组首尾同向串联', 'MG 额定转速拖动', '励磁绕组短接'],
          controls: [variac(20.2, 0.1), drive],
          meters: [u1, i1, p1, n, x],
          table: [n, u1, i1, p1, x],
          plot: [i1, x],
          instruction: `首尾同向串联三相绕组。起动原动机并稳速，接通低压单相电源，将串联电流调到约 ${workingCurrent} A。`,
          point: '每相 Z₀=U/(3I)，每相 R₀=P/(3I²)，再由阻抗和电阻计算 X₀。'
        },
        static: {
          label: '静止法 X″_d / X″_q',
          circuit: ['单相低压电源', '定子 Y 接 · 两相串联', '原动机停止', '励磁测流回路'],
          controls: [variac(10, 0.1), knob('rotor', '转子机械角', '°', 0, 90, 1)],
          meters: [u1, i1, p1, field, rotor, x],
          table: [axis, rotor, u1, i1, p1, field, x],
          plot: [rotor, x],
          instruction: '使定子电流约为额定值的 20%（0.09 A）。转动静止转子，找定子及励磁电流最大的位置记录 d 轴，转过约 45°机械角再找最小位置记录 q 轴。',
          point: '本台配置阻尼绕组，测超瞬变电抗。两相串联，故每相 Z=U/(2I)、R=P/(2I²)。'
        }
      }
    },
    8: {
      name: '三相鼠笼异步电动机的工作特性',
      description: '从绕组检查到空载、堵转和直接负载，测出异步电动机的运行参数。',
      rating: '虚拟 DJ16 · Δ 接 · 220 V · 0.50 A · 100 W · 4 极',
      first: 'noLoad',
      tests: {
        strobe: {
          label: '日光灯法测转差',
          circuit: ['三相调压器', '鼠笼电动机 · Δ', '联轴器四等分标记', '100 Hz 等效频闪'],
          controls: [variac(230), motorLoad],
          meters: [u, i, n, slip],
          table: [u, n, duration, marks, strobeSlip, slip],
          plot: [n, strobeSlip, slip],
          instruction: '让电机在 220 V 附近稳定运行，观察四条标记相对同步位置的后移。记录键启动 5 秒计数，然后比较两种测量方法。',
          point: '后移 K 条等于 K/4 圈。频闪法 s=60(K/4)/(1500t)，测速法 s=(1500−n)/1500。'
        },
        dc: dc(0.06),
        polarity: {
          label: '绕组首末端',
          circuit: ['单相调压器', '任取两相串联', '第三相开路', '第三相端接电压表'],
          controls: [choice('pair', '串联绕组', ['A 与 B', 'A 与 C', 'B 与 C']),
            choice('reversed', '第二绕组方向', ['原方向', '对调两端']), variac(110)],
          meters: [u1, i1, induced],
          table: [phaseSet, u1, i1, induced, joint],
          plot: [u1, induced],
          instruction: '对两相串联绕组加 80–100 V 单相电压，观察第三相感应电压。断电后交换第二绕组两端，重复读数。',
          point: '明显感应电压对应首尾相接，近零读数对应同名端相接。'
        },
        noLoad: {
          label: '空载试验',
          circuit: ['三相调压器', '鼠笼电动机 · Δ', '联轴器无外负载', '三相 U、I 与两瓦特表'],
          controls: [variac(267)],
          meters: [u, i, p, pf, n, slip],
          table: [...phaseVoltages, ...phaseCurrents, ...powerColumns, n, loss],
          plot: [u, i, p, pf, loss],
          instruction: '将电机空载起动至额定电压。可升至约 264 V，再逐步降低电压并记录。220 V 附近多取几组。',
          point: '空载功率扣除定子铜耗后，用中低压段外推机械损耗。功率表出现单表负读数时保留符号。'
        },
        locked: {
          label: '堵转试验',
          circuit: ['三相低压调压器', '鼠笼电动机 · Δ', '转子锁定', '三相 U、I 与两瓦特表'],
          controls: [variac(57, 0.5)],
          meters: [u, i, p, pf, rk, xk],
          table: [...phaseVoltages, ...phaseCurrents, ...powerColumns, rk, xk, r2m],
          plot: [u, i, p],
          instruction: '在转子锁定状态下由零升压，I 调至约 0.60 A 后逐步降到约 0.15 A，分组记录。',
          point: 'Δ 接下 Uφ=U、Iφ=I/√3。R_k=P/(3Iφ²)，X_k=√[(Uφ/Iφ)²−R_k²]，R′₂≈R_k−R₁。'
        },
        load: {
          label: '负载试验',
          circuit: ['三相调压器', '鼠笼电动机 · Δ', '同轴直流测功机', '转矩、转速与输入功率'],
          controls: [variac(230), motorLoad],
          meters: [u, i, p, n, torque, p2, eta, pf],
          table: [u, ...phaseCurrents, ...powerColumns, dynamometer, torque, n, p2, slip, eta],
          plot: [p2, eta, slip, p, i, pf, n, torque],
          instruction: '保持端电压约 220 V。逐步调节测功机负载，由重载向空载记录转矩、转速、功率与电流。',
          point: 'P₂=2πnT₂/60，η=P₂/P，s=(1500−n)/1500。曲线按轴输出功率排列。'
        }
      }
    },
    9: {
      name: '三相异步电动机的起动与调速',
      description: '比较鼠笼机的直接起动与 Y–Δ 换接起动，再测线绕机转子串电阻对起动和稳态调速的影响。',
      rating: `虚拟 DJ17 · Y 接 · ${woundMotor.voltage} V · ${woundMotor.current.toFixed(2)} A · ${woundMotor.power} W · ${woundMotor.poles} 极`,
      first: 'direct',
      tests: {
        direct: startup(false),
        starDelta: startup(true),
        rotorStart: {
          label: '转子串电阻起动',
          circuit: ['DD01 三相调压器', 'DJ17 定子 · Y', 'DJ17-1 转子电阻箱', '转子锁定 · 0.10 m 测力臂'],
          controls: [variac(184), rotorResistance],
          meters: [u, rst, force, iPeak, tStart, runTime],
          table: [rst, force, iPeak, tStart],
          plot: [rst, tStart, iPeak, force],
          instruction: '定子由零升压至约 180 V，转子保持锁定。每相电阻依次取 0、2、5、15 Ω，读数稳定后记录。8 秒提示，连续通电 10 秒自动断电。',
          point: '表 9-1。力臂为 0.10 m，T_st = F × 0.10。比较各档的起动电流和起动转矩。'
        },
        rotorSpeed: {
          label: '转子串电阻调速',
          circuit: ['DD01 三相调压器', 'DJ17 定子 · Y', 'DJ17-1 转子电阻箱', 'DJ23 · I_f = 50 mA'],
          controls: [variac(224), knob('load', '恒转矩负载 T₂', 'N·m', 0, 0.65, 0.005), rotorResistance],
          meters: [u, i, torque, n, slip, calibratedField],
          table: [speedResistance, u, torque, n, slip, i, calibratedField],
          plot: [speedResistance, n, slip, i],
          instruction: '定子由零升压至约 220 V，测功机采用 50 mA 校正档。设定并保持 T₂，依次切换每相电阻 0、2、5、15 Ω，待转速稳定后记录。',
          point: '表 9-2。保持 U 和 T₂ 恒定，比较转速 n 及转差率 s = (1500 − n) / 1500。'
        }
      }
    }
  };

  globalThis.MachineLabSettings = Object.freeze({ labs, fields, windingNames });
})();
