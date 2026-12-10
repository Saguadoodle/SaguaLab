(() => {
  'use strict';

  const { nodeMap, checkConnections, terminalColors } = globalThis.MachineLabWiring;
  const { seqPresets } = globalThis.DigitalLab;

  const device = (code, title, rows) => ({ code, title, rows });

  function group(label, note, racks, variants) {
    const ports = new Map();
    for (const { code, title, rows } of racks.flat()) {
      for (const [id, name, color] of rows.flat().filter(Boolean)) {
        ports.set(id, { name: code + ' ' + title + ' ' + name, color: terminalColors[color] });
      }
    }
    return {
      label,
      note,
      racks,
      ports,
      variants: variants.map(variant => ({ ...variant, expected: nodeMap(variant.pairs) }))
    };
  }

  const fixed = pairs => [{ pairs }];

  const powerModule = device('THDL-1', '直流逻辑电源', [
    [null, ['vcc', '+5 V (1)', 'dc']],
    [null, ['gnd', 'GND (0)', 'return']]
  ]);

  const muxSwitches = includeEn => device('THDL-1', '0/1 逻辑开关', [
    ...(includeEn ? [[null, ['sw-en', 'EN̄ 开关', 'field']]] : []),
    [null, ['sw-a2', 'A2 开关', 'a']],
    [null, ['sw-a1', 'A1 开关', 'b']],
    [null, ['sw-a0', 'A0 开关', 'c']]
  ]);

  const seqSource = device('THDL-1', '分频序列源', [
    [null, ['q3', 'Q3 (低频)', 'a']],
    [null, ['q2', 'Q2 (中频)', 'b']],
    [null, ['q1', 'Q1 (高频)', 'c']]
  ]);

  const muxLeds = device('THDL-1', 'LED 0/1 显示', [
    [['led-y', 'Y 灯', 'field'], null],
    [['led-ybar', 'Ȳ 灯', 'blue'], null]
  ]);

  // Standard DIP-16 74LS151 pinout (Fig. 14-1)
  const chip74LS151 = device('74LS151', 'DIP-16 数据选择器', [
    [['p1-d3', '1 · D3', 'field'], ['p16-vcc', '16 · Vcc', 'dc']],
    [['p2-d2', '2 · D2', 'field'], ['p15-d4', '15 · D4', 'field']],
    [['p3-d1', '3 · D1', 'field'], ['p14-d5', '14 · D5', 'field']],
    [['p4-d0', '4 · D0', 'field'], ['p13-d6', '13 · D6', 'field']],
    [['p5-y', '5 · Y', 'a'], ['p12-d7', '12 · D7', 'field']],
    [['p6-ybar', '6 · Ȳ', 'blue'], ['p11-a0', '11 · A0', 'c']],
    [['p7-en', '7 · EN̄', 'neutral'], ['p10-a1', '10 · A1', 'b']],
    [['p8-gnd', '8 · GND', 'return'], ['p9-a2', '9 · A2', 'a']]
  ]);

  const dataPinIds = ['p4-d0', 'p3-d1', 'p2-d2', 'p1-d3', 'p15-d4', 'p14-d5', 'p13-d6', 'p12-d7'];

  function muxControlGroup({ dynamic = false, enToSwitch = false } = {}) {
    const src = dynamic ? seqSource : muxSwitches(enToSwitch);
    const addrPairs = dynamic
      ? [['q3', 'p9-a2'], ['q2', 'p10-a1'], ['q1', 'p11-a0']]
      : [['sw-a2', 'p9-a2'], ['sw-a1', 'p10-a1'], ['sw-a0', 'p11-a0']];
    const enPair = enToSwitch ? ['sw-en', 'p7-en'] : ['gnd', 'p7-en'];
    const note = dynamic
      ? '接通 74LS151 电源（16 脚 Vcc、8 脚 GND）与使能端（7 脚接 GND）；地址端 9/10/11 脚分别接分频序列源 Q3/Q2/Q1，5/6 脚接 LED。'
      : enToSwitch
        ? '接通 74LS151 电源（16 脚 Vcc、8 脚 GND）；7 脚 EN̄ 与 9/10/11 脚接 0/1 开关，5/6 脚接 LED。'
        : '接通 74LS151 电源（16 脚 Vcc、8 脚 GND）并将 7 脚 EN̄ 接地（0）；9/10/11 脚接 A2/A1/A0 开关，5/6 脚接 LED。';
    return group('电源与控制端', note, [
      [powerModule, src], [chip74LS151], [muxLeds]
    ], fixed([
      ['vcc', 'p16-vcc'], ['gnd', 'p8-gnd'], enPair,
      ...addrPairs,
      ['p5-y', 'led-y'], ['p6-ybar', 'led-ybar']
    ]));
  }

  function muxDataGroup(bits, note) {
    const pairs = bits.map((bit, index) => [bit ? 'vcc' : 'gnd', dataPinIds[index]]);
    return group('数据输入 D0–D7', note, [
      [powerModule], [chip74LS151]
    ], fixed(pairs));
  }

  function muxSeqDataGroup() {
    const variants = seqPresets.map((preset, seqIndex) => ({
      settings: { seqIndex },
      pairs: preset.bits.map((bit, index) => [bit ? 'vcc' : 'gnd', dataPinIds[index]])
    }));
    return group('数据输入 D0–D7', '默认按图 14-2 将 D0/D3/D5/D6 接 +5 V(1)、D1/D2/D4/D7 接 GND(0)；也支持选做序列 10101100（D0/D2/D4/D5 接 1，其余接 0）。', [
      [powerModule], [chip74LS151]
    ], variants);
  }

  // Standard DIP-14 74LS20 (dual 4-input NAND; pins 3 and 11 are NC)
  function chip74LS20(prefix, title) {
    return device('74LS20', title, [
      [[prefix + '-p1', '1 · 1A', 'a'], [prefix + '-p14', '14 · Vcc', 'dc']],
      [[prefix + '-p2', '2 · 1B', 'b'], [prefix + '-p13', '13 · 2A', 'a']],
      [null, [prefix + '-p12', '12 · 2B', 'c']],
      [[prefix + '-p4', '4 · 1C', 'field'], null],
      [[prefix + '-p5', '5 · 1D', 'field'], [prefix + '-p10', '10 · 2C', 'field']],
      [[prefix + '-p6', '6 · 1Y', 'field'], [prefix + '-p9', '9 · 2D', 'field']],
      [[prefix + '-p7', '7 · GND', 'return'], [prefix + '-p8', '8 · 2Y', 'field']]
    ]);
  }

  const u1 = chip74LS20('u1', 'U1 (DIP-14 · 3/11 空脚)');
  const u2 = chip74LS20('u2', 'U2 (DIP-14 · 3/11 空脚)');

  const combSwitches = device('THDL-1', '0/1 逻辑开关', [
    [null, ['in-a', 'A 开关', 'a']],
    [null, ['in-b', 'B 开关', 'b']],
    [null, ['in-c', 'C 开关', 'c']]
  ]);

  const combSeq = device('THDL-1', '分频序列源', [
    [null, ['in-a', 'Q3 → A', 'a']],
    [null, ['in-b', 'Q2 → B', 'b']],
    [null, ['in-c', 'Q1 → C', 'c']]
  ]);

  const combLeds = device('THDL-1', 'LED 指示与节点探针', [
    [['led-y1', 'Y1 探针', 'a'], null],
    [['led-y2', 'Y2 探针', 'b'], null],
    [['led-y3', 'Y3 探针', 'c'], null],
    [['led-y', 'Y 输出灯', 'field'], null]
  ]);

  function combFirstStage(dynamic) {
    const src = dynamic ? combSeq : combSwitches;
    const label = dynamic ? '分频源 Q3/Q2/Q1' : '开关 A/B/C';
    return group('电源与第一级与非门', `接通 U1/U2 电源（14 脚 Vcc、7 脚 GND）。用 U1 门 1 算 Y1=¬(AB)、U1 门 2 算 Y2=¬(AC)、U2 门 2 算 Y3=¬(BC)，输入接 ${label}，4 输入门多余引脚接 +5 V(Vcc)。`, [
      [powerModule, src], [u1], [u2]
    ], fixed([
      ['vcc', 'u1-p14'], ['gnd', 'u1-p7'], ['vcc', 'u2-p14'], ['gnd', 'u2-p7'],
      ['in-a', 'u1-p1'], ['in-b', 'u1-p2'], ['vcc', 'u1-p4'], ['vcc', 'u1-p5'],
      ['in-a', 'u1-p13'], ['in-c', 'u1-p12'], ['vcc', 'u1-p10'], ['vcc', 'u1-p9'],
      ['in-b', 'u2-p13'], ['in-c', 'u2-p12'], ['vcc', 'u2-p10'], ['vcc', 'u2-p9']
    ]));
  }

  function combSecondStage() {
    return group('第二级汇总与 LED', '将 U1 6 脚（Y1）、U1 8 脚（Y2）、U2 8 脚（Y3）送入 U2 门 1（1/2/4 脚），5 脚接 Vcc；同时引出至 LED 探针，U2 6 脚（Y）接主输出灯。', [
      [powerModule], [u1, u2], [combLeds]
    ], fixed([
      ['u1-p6', 'u2-p1'], ['u1-p8', 'u2-p2'], ['u2-p8', 'u2-p4'], ['vcc', 'u2-p5'],
      ['u1-p6', 'led-y1'], ['u1-p8', 'led-y2'], ['u2-p8', 'led-y3'], ['u2-p6', 'led-y']
    ]));
  }

  const layouts = {
    14: {
      'mux-func': {
        reference: '指导书图 14-1 · 74LS151 功能测试',
        groups: {
          ctrl: muxControlGroup({ enToSwitch: true }),
          data: muxDataGroup([1, 1, 0, 1, 1, 1, 1, 1], '按步骤 1 将 D2（2 脚）接 GND(0)，其余 7 路数据输入（D0/D1/D3–D7）接 +5 V(1)。')
        }
      },
      'mux-funcgen': {
        reference: '指导书图 14-2 · 逻辑函数发生器',
        groups: {
          ctrl: muxControlGroup(),
          data: muxDataGroup([1, 0, 0, 1, 0, 1, 1, 0], '按图 14-2 将 D0/D3/D5/D6 接 +5 V(1)，D1/D2/D4/D7 接 GND(0)。')
        }
      },
      'mux-seq': {
        reference: '指导书图 14-2 · 序列脉冲发生器',
        groups: {
          ctrl: muxControlGroup({ dynamic: true }),
          data: muxSeqDataGroup()
        }
      },
      'mux-majority': {
        reference: '实验十四步骤 5 · F = AB + AC + BC',
        groups: {
          ctrl: muxControlGroup(),
          data: muxDataGroup([0, 0, 0, 1, 0, 1, 1, 1], '按最小项 Σm(3,5,6,7) 将 D3/D5/D6/D7 接 +5 V(1)，D0/D1/D2/D4 接 GND(0)。')
        }
      }
    },
    26: {
      'comb-static': {
        reference: '实验二十六 · 两片 74LS20 表决电路（静态）',
        groups: {
          stage1: combFirstStage(false),
          stage2: combSecondStage()
        }
      },
      'comb-dynamic': {
        reference: '实验二十六 · 两片 74LS20 表决电路（动态）',
        groups: {
          stage1: combFirstStage(true),
          stage2: combSecondStage()
        }
      }
    }
  };

  function evaluate(layout, wiring) {
    const groups = Object.fromEntries(Object.entries(layout.groups).map(([key, spec]) => {
      const result = checkConnections(wiring.leads[key], spec.variants);
      return [key, { ...result, ready: result.valid }];
    }));
    return { groups, ready: Object.values(groups).every(item => item.ready) };
  }

  function example(layout, settings = {}) {
    const leads = {};
    for (const [key, spec] of Object.entries(layout.groups)) {
      const variant = spec.variants.find(item => item.settings
        && Object.entries(item.settings).every(([name, value]) => settings[name] === value)) ?? spec.variants[0];
      leads[key] = variant.pairs.map(([a, b]) => [a, b, spec.ports.get(a).color]);
    }
    return { leads };
  }

  globalThis.DigitalLabWiring = Object.freeze({ layouts, evaluate, example });
})();
