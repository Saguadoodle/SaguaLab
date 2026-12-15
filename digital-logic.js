(() => {
  'use strict';

  const generatedSource = '自动生成示范';
  const assistedSource = '步骤辅助记录';
  const manualSource = '手动记录';

  const seqPresets = Object.freeze([
    { id: 'fig14-2', name: '图 14-2 序列 (10010110)', bits: [1, 0, 0, 1, 0, 1, 1, 0] },
    { id: 'opt10101100', name: '选做序列 (10101100)', bits: [1, 0, 1, 0, 1, 1, 0, 0] }
  ]);

  function eval74LS151({ enBar = 0, a2 = 0, a1 = 0, a0 = 0, d = [0, 0, 0, 0, 0, 0, 0, 0] }) {
    if (enBar) return { y: 0, yBar: 1, selectedIndex: null };
    const idx = ((a2 ? 1 : 0) << 2) | ((a1 ? 1 : 0) << 1) | (a0 ? 1 : 0);
    const y = d[idx] ? 1 : 0;
    return { y, yBar: y ? 0 : 1, selectedIndex: idx };
  }

  function evalMajority74LS20({ a = 0, b = 0, c = 0 }) {
    const A = a ? 1 : 0;
    const B = b ? 1 : 0;
    const C = c ? 1 : 0;
    const y1 = (A & B) ? 0 : 1;
    const y2 = (A & C) ? 0 : 1;
    const y3 = (B & C) ? 0 : 1;
    const y = (y1 & y2 & y3) ? 0 : 1;
    return { y1, y2, y3, y };
  }

  const counterDefaults = Object.freeze({
    q: 0, cp: 0, rdBar: 1, ldBar: 1, et: 1, ep: 1, d0: 0, d1: 0, d2: 0, d3: 0
  });
  const counterFeedback = {
    'cnt-clear': [{ name: '模 9 · 反馈清零', input: 'rdBar', bits: [0, 3] }],
    'cnt-load': [{ name: '模 10 · 反馈预置', input: 'ldBar', bits: [0, 3] }],
    'cnt-mod7': [
      { name: '方案 A · 反馈预置', input: 'ldBar', bits: [1, 2] },
      { name: '方案 B · 反馈清零', input: 'rdBar', bits: [0, 1, 2] }
    ]
  };

  function eval74LS161State(state = {}) {
    const inputs = { ...counterDefaults, ...state };
    const q = inputs.rdBar === 0 ? 0 : inputs.q & 15;
    return {
      ...inputs, q,
      q0: q & 1, q1: (q >> 1) & 1, q2: (q >> 2) & 1, q3: (q >> 3) & 1,
      co: Number(inputs.et === 1 && q === 15)
    };
  }

  function step74LS161(prev, inputs) {
    const next = { ...counterDefaults, ...prev, ...inputs, q: eval74LS161State(prev).q };
    if (next.rdBar === 1 && !prev?.cp && next.cp === 1) {
      if (next.ldBar === 0) {
        next.q = (next.d3 << 3) | (next.d2 << 2) | (next.d1 << 1) | next.d0;
      } else if (next.et === 1 && next.ep === 1) {
        next.q = (next.q + 1) & 15;
      }
    }
    return eval74LS161State(next);
  }

  function counterWaveform(testKey, presetIndex = 0) {
    const settings = counterFeedback[testKey];
    const { name, input, bits } = settings[presetIndex] ?? settings[0];
    const mask = bits.reduce((value, bit) => value | (1 << bit), 0);
    const feedback = q => Number((q & mask) !== mask);
    const frames = [];
    let state = eval74LS161State();
    do {
      const fb = feedback(state.q);
      frames.push({ ...state, [input]: fb, cp: 1, step: frames.length, fb, scheme: name, transientQ: null });
      state = step74LS161({ ...state, cp: 0 }, { cp: 1, [input]: fb });
      if (input === 'rdBar' && feedback(state.q) === 0) {
        // The decoded state exists briefly after the wrapping edge into t0.
        frames[0].transientQ = state.q;
        state = step74LS161(state, { rdBar: 0 });
      }
    } while (state.q !== 0);
    return frames.map(frame => ({
      ...frame, transientBits: frame.transientQ?.toString(2).padStart(4, '0') ?? '—'
    }));
  }

  const counterData = [0, 1, 2, 3].map(bit => ({ key: 'd' + bit, label: 'D' + bit, hint: '预置数据位 ' + bit }));
  const counterSwitches = [
    { key: 'rdBar', label: 'RD̄', hint: '0 异步清零' },
    { key: 'ldBar', label: 'LD̄', hint: '0 同步预置' },
    { key: 'et', label: 'ET', hint: '1 允许计数与进位' },
    { key: 'ep', label: 'EP', hint: '1 允许计数' },
    ...counterData
  ];
  const counterLeds = [3, 2, 1, 0].map(bit => ({ key: 'q' + bit, label: 'Q' + bit }));
  counterLeds.push({ key: 'co', label: 'CO（进位）' });

  function counterCycle(label, instruction, point) {
    return {
      label, mode: 'counter-cycle', leds: counterLeds,
      columns: [
        { key: 'scheme', label: '反馈方案' }, { key: 'step', label: '节拍 t' }, { key: 'cp', label: 'CP（高相）' },
        ...counterLeds, { key: 'q', label: '十进制' }, { key: 'fb', label: '反馈电平' },
        { key: 'transientBits', label: '回零沿瞬态' }
      ],
      instruction, point
    };
  }

  // Q1 has the highest frequency (LSB: A0 / C), Q2 = Q1/2 (A1 / B), Q3 = Q1/4 (A2 / A).
  function dividerState(step) {
    const s = ((step % 8) + 8) % 8;
    return {
      step: s,
      q3: (s >> 2) & 1,
      q2: (s >> 1) & 1,
      q1: s & 1
    };
  }

  function sequenceWaveform(testKey, seqIndex = 0) {
    const bits = seqPresets[seqIndex]?.bits ?? seqPresets[0].bits;
    const frames = [];
    for (let s = 0; s < 8; s++) {
      const div = dividerState(s);
      if (testKey === 'mux-seq') {
        const out = eval74LS151({ enBar: 0, a2: div.q3, a1: div.q2, a0: div.q1, d: bits });
        frames.push({ ...div, y: out.y, yBar: out.yBar });
      } else {
        const out = evalMajority74LS20({ a: div.q3, b: div.q2, c: div.q1 });
        frames.push({ ...div, ...out });
      }
    }
    return frames;
  }

  const labs = Object.freeze({
    14: {
      id: 14,
      number: '实验十四',
      name: '数据选择器及其应用',
      description: '基于 74LS151（8 选 1 数据选择器）完成逻辑功能测试、函数发生、序列脉冲发生与三人表决函数实现。',
      rating: 'THDL-1 实验箱 · 74LS151 (DIP-16) · Vcc = +5 V',
      first: 'mux-func',
      guide: {
        title: '实验十四 · 数据选择器及其应用',
        principle: '74LS151 为 8 选 1 数据选择器，低电平使能端 EN̄ = 0 时，地址输入 A2A1A0 从 D0–D7 中选通一路送至输出 Y（及互补端 Ȳ），满足 Y = Σ m_i·D_i；EN̄ = 1 时恒有 Y = 0、Ȳ = 1。按二进制顺序驱动地址端即可构成序列脉冲发生器。',
        steps: [
          '功能测试：将 D2 接 0（GND），其余数据端接 1（Vcc），分别置 EN̄ = 1 与 0，遍历 A2A1A0 观察 Y、Ȳ 验证表 14-1。',
          '逻辑函数发生器：按图 14-2 置 EN̄=0、D0=D3=D5=D6=1、D1=D2=D4=D7=0，遍历 A2A1A0 记录表 14-2。',
          '序列脉冲发生器：将 A2、A1、A0 改接分频序列信号 Q3、Q2、Q1（Q1 频率最高），用示波器对比 Q1（A0）与 Y 波形，并可切换验证选做序列 10101100。',
          '实现指定逻辑函数：将 F(A,B,C) = AB + AC + BC 化为最小项 Σm(3,5,6,7)，置 D3=D5=D6=D7=1、其余接 0，遍历验证真值表。'
        ],
        analysis: '图 14-2 电路实现三变量同或（偶校验）F = Σm(0,3,5,6)；三人表决器 F = AB + AC + BC = Σm(3,5,6,7)。'
      },
      tests: {
        'mux-func': {
          label: '功能测试',
          mode: 'static',
          dataBits: [1, 1, 0, 1, 1, 1, 1, 1],
          switches: [
            { key: 'enBar', label: 'EN̄（使能）', hint: '0 有效 / 1 禁止' },
            { key: 'a2', label: 'A2', hint: '高位地址' },
            { key: 'a1', label: 'A1', hint: '中位地址' },
            { key: 'a0', label: 'A0', hint: '低位地址' }
          ],
          leds: [
            { key: 'y', label: 'Y（主输出）' },
            { key: 'yBar', label: 'Ȳ（互补输出）' }
          ],
          columns: [
            { key: 'enBar', label: 'EN̄' },
            { key: 'a2', label: 'A2' },
            { key: 'a1', label: 'A1' },
            { key: 'a0', label: 'A0' },
            { key: 'channel', label: '选通通道' },
            { key: 'y', label: 'Y' },
            { key: 'yBar', label: 'Ȳ' }
          ],
          instruction: '按步骤 1 接线（仅 D2 接 0，其余数据端接 1）。先置 EN̄ = 1 确认输出锁定为 Y=0、Ȳ=1，再置 EN̄ = 0 按 000→111 拨动 A2A1A0，观察仅在 010（D2）时 Y=0。',
          point: '验证表 14-1：EN̄=1 时与地址无关恒输出 Y=0、Ȳ=1；EN̄=0 时 Y 跟随被选中的 D_i。'
        },
        'mux-funcgen': {
          label: '逻辑函数发生器',
          mode: 'static',
          dataBits: [1, 0, 0, 1, 0, 1, 1, 0],
          switches: [
            { key: 'a2', label: 'A2', hint: '高位地址' },
            { key: 'a1', label: 'A1', hint: '中位地址' },
            { key: 'a0', label: 'A0', hint: '低位地址' }
          ],
          leds: [
            { key: 'y', label: 'F / Y（输出 LED）' },
            { key: 'yBar', label: 'Ȳ（互补输出）' }
          ],
          columns: [
            { key: 'a2', label: 'A2' },
            { key: 'a1', label: 'A1' },
            { key: 'a0', label: 'A0' },
            { key: 'y', label: 'F (Y)' },
            { key: 'yBar', label: 'Ȳ' }
          ],
          instruction: '按图 14-2 接线：EN̄、D1、D2、D4、D7 接 0，D0、D3、D5、D6 接 1。按二进制顺序拨动 A2A1A0，逐组记录输出 F 至表 14-2。',
          point: '逻辑表达式 F = Σm(0,3,5,6) = A2⊙A1⊙A0，当输入中 0 的个数为奇数（或 1 的个数为偶数）时输出 1。'
        },
        'mux-seq': {
          label: '序列脉冲发生器',
          mode: 'dynamic',
          hasSeqPreset: true,
          leds: [
            { key: 'q3', label: 'Q3 (A2)' },
            { key: 'q2', label: 'Q2 (A1)' },
            { key: 'q1', label: 'Q1 (A0)' },
            { key: 'y', label: 'Y (L 输出)' }
          ],
          columns: [
            { key: 'step', label: '节拍 t' },
            { key: 'q3', label: 'Q3 (A2)' },
            { key: 'q2', label: 'Q2 (A1)' },
            { key: 'q1', label: 'Q1 (A0)' },
            { key: 'y', label: '输出 Y' },
            { key: 'seqName', label: '序列模式' }
          ],
          instruction: '将地址端 A2、A1、A0 改接实验箱分频序列信号 Q3、Q2、Q1（Q1 频率最高）。运行示波器对比 A0(Q1) 与 Y 波形，可切换图 14-2 序列与选做 10101100 序列。',
          point: '地址按 000→111 循环扫描，输出端 Y 在一个周期内依次串行输出 D0→D7 对应的 8 位序列脉冲。'
        },
        'mux-majority': {
          label: '实现 F=AB+AC+BC',
          mode: 'static',
          dataBits: [0, 0, 0, 1, 0, 1, 1, 1],
          switches: [
            { key: 'a2', label: 'A (A2)', hint: '表决输入 A' },
            { key: 'a1', label: 'B (A1)', hint: '表决输入 B' },
            { key: 'a0', label: 'C (A0)', hint: '表决输入 C' }
          ],
          leds: [
            { key: 'y', label: 'F / Y（表决结果）' },
            { key: 'yBar', label: 'Ȳ（互补输出）' }
          ],
          columns: [
            { key: 'a2', label: 'A' },
            { key: 'a1', label: 'B' },
            { key: 'a0', label: 'C' },
            { key: 'y', label: 'F (Y)' },
            { key: 'yBar', label: 'Ȳ' }
          ],
          instruction: 'F(A,B,C) = AB+AC+BC = Σm(3,5,6,7)。将 D3、D5、D6、D7 接 1，D0、D1、D2、D4 与 EN̄ 接 0，拨动 A、B、C 遍历 8 组组合并记录真值表。',
          point: '三人表决逻辑：A、B、C 中至少两个为 1 时输出 F = 1，否则 F = 0。'
        }
      }
    },
    16: {
      id: 16,
      number: '实验十六',
      name: '集成计数器及其设计应用',
      description: '测试 74LS161 的清零、预置、计数和保持功能，用 74LS20 构成反馈通路，观察模 9、模 10 和模 7 的状态循环。',
      rating: 'THDL-1 实验箱 · 74LS161 (DIP-16) · 74LS20 (DIP-14) · Vcc = +5 V',
      first: 'cnt-mod7',
      guide: {
        title: '实验十六 · 集成计数器及其设计应用',
        principle: '74LS161 是四位同步二进制计数器。RD̄ 为低时立即清零。RD̄ 为高时，CP 上升沿按 LD̄ 与 ET、EP 的电平选择预置、加一或保持。ET 为高且 Q3Q2Q1Q0 = 1111 时，CO 为高。',
        steps: [
          '按图 16-3 接线，验证异步清零、同步预置、使能计数与保持，观察 Q0–Q3 和 CO。',
          '按图 16-2a 将 Q3、Q0 送入与非门，输出反馈至 RD̄。逐拍观察模 9 循环及回零瞬态。',
          '按图 16-2b 将同一译码结果反馈至 LD̄，D0–D3 接地。观察模 10 循环与同步回零。',
          '设计模 7 电路，比较预置法与清零法。任选输出观测重复周期，核对完整状态循环每 7 个 CP 脉冲重复一次。'
        ],
        analysis: '思考题（图 16-6）：两片 74LS161 共用 CP 时，分析低位片 CO 如何通过高位片使能端控制进位，以及高位片在哪个时钟沿加一。'
      },
      tests: {
        'cnt-func': {
          label: '74LS161 功能测试', mode: 'counter-func', switches: counterSwitches, leds: counterLeds,
          columns: [
            ...counterSwitches, { key: 'edge', label: 'CP 事件' }, { key: 'prevQ', label: '原状态（十进制）' },
            ...counterLeds, { key: 'q', label: '十进制' }
          ],
          instruction: '按图 16-3 将控制与数据输入接 0/1 开关。上电后用 CP ↑ 验证计数、保持与同步预置，再将 RD̄ 置 0 观察立即清零。',
          point: 'LD̄ = 0 时，上升沿优先预置；LD̄ = 1 时，ET、EP 均为 1 才计数。CO 由 ET 与当前状态决定。'
        },
        'cnt-clear': counterCycle('反馈清零 · 模 9',
          '按图 16-2a 将 Q0、Q3 译码后反馈至 RD̄。单步输入 CP，观察 0–8 的稳定状态。',
          '译码到 1001 时，RD̄ 短暂变低并立即清零；1001 只在回零沿短暂出现。'),
        'cnt-load': counterCycle('反馈预置 · 模 10',
          '按图 16-2b 将 Q0、Q3 译码后反馈至 LD̄，并将 D0–D3 接 GND。单步输入 CP，观察 0–9 的稳定状态。',
          '1001 使 LD̄ 置低，计数器在下一次 CP 上升沿才预置为 0000。'),
        'cnt-mod7': counterCycle('模 7 计数 / 分频',
          '在断电时选择方案并按对应接线图连线。单步或自动输入 CP，核对每 7 个脉冲重复一次。',
          '预置法在 0110 译码，下一上升沿回零；清零法在 0111 译码并立即回零。')
      }
    },
    26: {
      id: 26,
      number: '实验二十六',
      name: '组合逻辑电路设计',
      description: '用两片 74LS20（双 4 输入与非门）设计三人表决电路，完成静态逐点调试（含中间节点观测）与分频序列动态波形测试。',
      rating: 'THDL-1 实验箱 · 74LS20 × 2 (DIP-14) · Vcc = +5 V',
      first: 'comb-static',
      guide: {
        title: '实验二十六 · 组合逻辑电路设计（表决电路）',
        principle: '三人表决条件为“至少两人同意”，即 Y = AB + AC + BC。利用摩根定律变换为两级与非结构：Y = ¬(¬(AB) · ¬(AC) · ¬(BC)) = ¬(Y1 · Y2 · Y3)，可用两片 74LS20（共 4 个 4 输入与非门）实现，多余输入端接 Vcc 或与同门输入并联。',
        steps: [
          '按两片 74LS20 引脚图连线：先接通两片芯片的 14 脚（Vcc）与 7 脚（GND），再完成第一级三个与非门（Y1、Y2、Y3）和第二级汇总门（Y）。',
          '静态测试：输入 A、B、C 接 0/1 开关，观察中间节点 Y1、Y2、Y3 与最终输出 Y 的 LED 状态，遍历 000–111 记录真值表。',
          '动态测试：将 A、B、C 改接实验箱分频序列信号 Q3、Q2、Q1（Q1 频率最高），用示波器同步观察输入波形与输出 L(Y) 波形并记录。'
        ],
        analysis: '调试组合逻辑电路时，先核对中间节点 Y1=¬(AB)、Y2=¬(AC)、Y3=¬(BC) 再看总输出 Y，可快速定位接线错误。动态测试中 8 拍周期内 Y 在第 3、5、6、7 拍输出高电平。'
      },
      tests: {
        'comb-static': {
          label: '表决电路 · 静态测试',
          mode: 'static',
          switches: [
            { key: 'a', label: 'A', hint: '表决输入 A' },
            { key: 'b', label: 'B', hint: '表决输入 B' },
            { key: 'c', label: 'C', hint: '表决输入 C' }
          ],
          leds: [
            { key: 'y1', label: 'Y1 = ¬(AB)' },
            { key: 'y2', label: 'Y2 = ¬(AC)' },
            { key: 'y3', label: 'Y3 = ¬(BC)' },
            { key: 'y', label: 'Y（最终输出）' }
          ],
          columns: [
            { key: 'a', label: 'A' },
            { key: 'b', label: 'B' },
            { key: 'c', label: 'C' },
            { key: 'y1', label: 'Y1' },
            { key: 'y2', label: 'Y2' },
            { key: 'y3', label: 'Y3' },
            { key: 'y', label: 'Y' }
          ],
          instruction: '接通两片 74LS20 电源与两级与非门后，拨动 A、B、C 开关遍历 000–111。同步观察中间节点 Y1、Y2、Y3 与总输出 Y 的 LED 指示并记录真值表。',
          point: 'Y = ¬(Y1·Y2·Y3) = AB + AC + BC = Σm(3,5,6,7)。有两位或三位输入为 1 时 Y = 1。'
        },
        'comb-dynamic': {
          label: '表决电路 · 动态测试',
          mode: 'dynamic',
          leds: [
            { key: 'q3', label: 'Q3 (A)' },
            { key: 'q2', label: 'Q2 (B)' },
            { key: 'q1', label: 'Q1 (C)' },
            { key: 'y', label: 'L / Y（输出）' }
          ],
          columns: [
            { key: 'step', label: '节拍 t' },
            { key: 'q3', label: 'Q3 (A)' },
            { key: 'q2', label: 'Q2 (B)' },
            { key: 'q1', label: 'Q1 (C)' },
            { key: 'y1', label: 'Y1' },
            { key: 'y2', label: 'Y2' },
            { key: 'y3', label: 'Y3' },
            { key: 'y', label: 'L (Y)' }
          ],
          instruction: '将 A、B、C 改接实验箱两两分频序列信号 Q3、Q2、Q1（Q1 频率最高）。运行示波器对比 Q1 与输出 L(Y) 波形，或单步推进并记录 8 拍状态。',
          point: '在 8 拍完整周期（000→111）内，输出波形 L(Y) 在节拍 3、5、6、7 为高电平，其余节拍为低电平。'
        }
      }
    }
  });

  function evaluate(labId, testKey, state) {
    const spec = labs[labId].tests[testKey];
    if (labId === 16) {
      if (testKey === 'cnt-func') return eval74LS161State(state);
      const frames = counterWaveform(testKey, state.presetIndex);
      return frames[(state.step ?? 0) % frames.length];
    }
    if (labId === 14) {
      if (testKey === 'mux-seq') {
        const div = dividerState(state.step ?? 0);
        const preset = seqPresets[state.seqIndex ?? 0] ?? seqPresets[0];
        const out = eval74LS151({ enBar: 0, a2: div.q3, a1: div.q2, a0: div.q1, d: preset.bits });
        return { ...div, ...out, seqName: preset.name };
      }
      const enBar = testKey === 'mux-func' ? (state.enBar ? 1 : 0) : 0;
      const out = eval74LS151({
        enBar,
        a2: state.a2 ? 1 : 0,
        a1: state.a1 ? 1 : 0,
        a0: state.a0 ? 1 : 0,
        d: spec.dataBits
      });
      return {
        enBar,
        a2: state.a2 ? 1 : 0,
        a1: state.a1 ? 1 : 0,
        a0: state.a0 ? 1 : 0,
        channel: out.selectedIndex === null ? '禁止' : 'D' + out.selectedIndex,
        y: out.y,
        yBar: out.yBar
      };
    }
    if (testKey === 'comb-dynamic') {
      const div = dividerState(state.step ?? 0);
      const out = evalMajority74LS20({ a: div.q3, b: div.q2, c: div.q1 });
      return { ...div, ...out };
    }
    const out = evalMajority74LS20({ a: state.a ? 1 : 0, b: state.b ? 1 : 0, c: state.c ? 1 : 0 });
    return { a: state.a ? 1 : 0, b: state.b ? 1 : 0, c: state.c ? 1 : 0, ...out };
  }

  function generateTruthTable(labId, testKey, seqIndex = 0) {
    if (labId === 16) {
      if (testKey === 'cnt-func') {
        const cases = [
          [9, { rdBar: 0, ldBar: 0, cp: 0 }],
          [9, { ldBar: 0, cp: 0, d3: 1, d1: 1 }],
          [9, { ldBar: 0, cp: 1, d3: 1, d1: 1, et: 0, ep: 0 }],
          [15, { cp: 1, et: 0 }],
          [15, { cp: 1, ep: 0 }],
          ...Array.from({ length: 16 }, (_, q) => [q, { cp: 1 }])
        ];
        return cases.map(([q, inputs]) => ({
          ...step74LS161({ q, cp: 0 }, inputs), prevQ: q, edge: inputs.cp ? '↑' : '无'
        }));
      }
      return counterWaveform(testKey, seqIndex);
    }
    if (labId === 14) {
      if (testKey === 'mux-func') {
        const rows = [
          { ...evaluate(14, 'mux-func', { enBar: 1, a2: 0, a1: 0, a0: 0 }), a2: '×', a1: '×', a0: '×' }
        ];
        for (let i = 0; i < 8; i++) {
          rows.push(evaluate(14, 'mux-func', { enBar: 0, a2: (i >> 2) & 1, a1: (i >> 1) & 1, a0: i & 1 }));
        }
        return rows;
      }
      if (testKey === 'mux-seq') {
        return Array.from({ length: 8 }, (_, step) => evaluate(14, 'mux-seq', { step, seqIndex }));
      }
      return Array.from({ length: 8 }, (_, i) =>
        evaluate(14, testKey, { a2: (i >> 2) & 1, a1: (i >> 1) & 1, a0: i & 1 })
      );
    }
    if (testKey === 'comb-dynamic') {
      return Array.from({ length: 8 }, (_, step) => evaluate(26, 'comb-dynamic', { step }));
    }
    return Array.from({ length: 8 }, (_, i) =>
      evaluate(26, 'comb-static', { a: (i >> 2) & 1, b: (i >> 1) & 1, c: i & 1 })
    );
  }

  globalThis.DigitalLab = Object.freeze({
    labs,
    seqPresets,
    counterDefaults,
    counterFeedback,
    eval74LS161State,
    step74LS161,
    counterWaveform,
    eval74LS151,
    evalMajority74LS20,
    dividerState,
    sequenceWaveform,
    evaluate,
    generateTruthTable,
    generatedSource,
    assistedSource,
    manualSource
  });
})();
