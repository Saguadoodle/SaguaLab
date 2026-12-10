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
