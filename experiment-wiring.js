(() => {
  'use strict';

  const { nodeMap, checkConnections, terminalColors, wattVoltageRows } = globalThis.MachineLabWiring;
  const phases = ['a', 'b', 'c'];
  const heads = ['ga', 'gb', 'gc'];
  const tails = ['gx', 'gy', 'gz'];
  const star = [['gx', 'gy'], ['gy', 'gz']];
  const delta = [['ga', 'gz'], ['gb', 'gx'], ['gc', 'gy']];
  const positive = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  const negative = [[0, 2, 1], [1, 0, 2], [2, 1, 0]];

  const device = (code, title, rows) => ({ code, title, rows });
  const terminalPair = (code, title, id, labels = ['1', '2'], color = 'field') =>
    device(code, title, [[[id + '1', labels[0], color], [id + '2', labels[1], color]]]);
  const supply = (title, id, color = 'dc') =>
    device('DD01', title, [[null, [id + '+', '+', color]], [null, [id + '-', '−', 'return']]]);
  const stator = (code, title) => device(code, title, phases.map((phase, index) => [
    [heads[index], phase.toUpperCase(), phase], [tails[index], 'XYZ'[index], 'neutral']
  ]));

  const gs = stator('DJ18', 'GS 定子绕组');
  const motor = stator('DJ16', 'M 定子绕组');
  const woundStator = stator('DJ17', 'M 定子绕组');
  const woundRotor = device('DJ17', 'M 转子滑环', phases.map((phase, index) => [
    null, ['slip-' + phase, 'KLM'[index], phase]
  ]));
  const rotorBox = device('DJ17-1', '三相串电阻箱 · 0 / 2 / 5 / 15 Ω', phases.map((phase, index) => [
    ['rb-in-' + phase, 'KLM'[index] + ' 进', phase], ['rb-out-' + phase, 'KLM'[index] + ' 星点端', 'neutral']
  ]));
  const rotor = device('DJ18', 'GS 励磁绕组', [[['gf+', 'F+', 'field'], ['gf-', 'F−', 'return']]]);
  const ac = device('DD01', '三相调压电源', [
    [null, ['u', 'U', 'a']], [null, ['v', 'V', 'b']], [null, ['w', 'W', 'c']]
  ]);
  const singleAC = device('DD01', '单相调压 U、N', [[null, ['u', 'U', 'a']], [null, ['n', 'N', 'neutral']]]);
  const current = device('D32', '三相电流表', phases.map(phase => [
    [phase + 'i', phase.toUpperCase() + ' 进', phase], [phase + 'o', phase.toUpperCase() + ' 出', phase]
  ]));
  const lineVoltage = device('D33', '三只线电压表', ['ab', 'bc', 'ca'].map((name, index) => [
    ['v' + name + '1', name.toUpperCase() + ' 1', phases[index]],
    ['v' + name + '2', name.toUpperCase() + ' 2', phases[(index + 1) % 3]]
  ]));
  const wattRows = [
    [['wai', 'Ⅰ I★', 'a'], ['wao', 'Ⅰ I', 'a']],
    [['wci', 'Ⅱ I★', 'c'], ['wco', 'Ⅱ I', 'c']],
    ...wattVoltageRows
  ];
  const watts = device('D34-3', '两瓦特表', wattRows);
  const singleWatt = device('D34-3', '单相功率表', [
    wattRows[0], ...wattVoltageRows.map(([, port]) => [null, port])
  ]);
  const acCurrent = terminalPair('D32', '定子电流表', 'i', ['进', '出'], 'a');
  const acVoltage = terminalPair('D33', '单相电压表', 'voltage', ['1', '2'], 'a');
  const mgArm = device('DJ23', 'MG 电枢', [[['mg+', 'A+', 'dc'], ['mg-', 'A−', 'return']]]);
  const mgField = device('DJ23', 'MG 励磁', [[['mf+', 'F+', 'field'], ['mf-', 'F−', 'return']]]);
  const fieldSupply = supply('220 V 励磁电源', 'fs', 'field');

  function group(label, note, racks, variants, selector) {
    const ports = new Map();
    for (const { code, title, rows } of racks.flat()) {
      for (const [id, name, color] of rows.flat().filter(Boolean)) {
        ports.set(id, { name: code + ' ' + title + ' ' + name, color: terminalColors[color] });
      }
    }
    return {
      label, note, racks, ports, selector,
      variants: variants.map(variant => ({ ...variant, expected: nodeMap(variant.pairs) }))
    };
  }

  const fixed = pairs => [{ pairs }];
  function lineVoltagePairs(nodes) {
    return ['ab', 'bc', 'ca'].flatMap((name, index) => [
      [nodes[index], 'v' + name + '1'], [nodes[(index + 1) % 3], 'v' + name + '2']
    ]);
  }

  function drive({ armResistorAtPositive = false, includeMeters = false } = {}) {
    const armSupply = supply('220 V 电枢电源', 'as');
    const startR = terminalPair('D44', 'Rₛₜ · 180 Ω', 'rst', ['1', '2'], 'dc');
    const fieldR = terminalPair('D44', 'Rf · 1800 Ω', 'rf');
    const meters = [
      terminalPair('D31', '励磁电流表 A₂', 'af', ['+', '−']),
      terminalPair('D31', '电枢电压表 V₁', 'va', ['+', '−'], 'dc')
    ];
    const arm = armResistorAtPositive
      ? [['as+', 'rst1'], ['rst2', 'mg+'], ['mg-', 'as-']]
      : [['as+', 'mg+'], ['mg-', 'rst1'], ['rst2', 'as-']];
    const field = includeMeters
      ? [['fs+', 'mf+'], ['mf-', 'af1'], ['af2', 'rf1'], ['rf2', 'fs-'], ['as+', 'va1'], ['as-', 'va2']]
      : [['fs+', 'rf1'], ['rf2', 'mf+'], ['mf-', 'fs-']];
    const racks = [[armSupply, fieldSupply], [startR, fieldR], [mgArm, mgField]];
    if (includeMeters) racks.push(meters);
    return group('原动机 MG', '电枢和励磁各用独立的直流回路。Rₛₜ 串入电枢，Rf 串入励磁。MG、GS 和测速发电机在仿真台已同轴安装。', racks, fixed([...arm, ...field]));
  }

  function generatorField() {
    const source = device('D52', '24 V 励磁电源', [[null, ['f+', '+', 'dc']], [null, ['f-', '−', 'return']]]);
    const resistors = device('D41', 'Rf₂ · 四段 90 Ω', [1, 2, 3, 4].map(index => [
      ['r' + index + 'a', index + ' 首', 'field'], ['r' + index + 'b', index + ' 尾', 'field']
    ]));
    const ammeter = terminalPair('D31', '励磁电流表 A₁', 'af', ['+', '−']);
    return group('GS 励磁', '按图 5-1。前两段 90 Ω 串联，后两段 90 Ω 并联，再将两部分、A₁ 和 GS 励磁绕组串成回路。', [
      [source], [resistors], [ammeter, rotor]
    ], fixed([
      ['f+', 'r1a'], ['r1b', 'r2a'], ['r2b', 'r3a'], ['r3a', 'r4a'], ['r3b', 'r4b'],
      ['r3b', 'af1'], ['af2', 'gf+'], ['gf-', 'f-']
    ]));
  }

  function generatorMain(test) {
    const open = test === 'open';
    const short = test === 'short';
    const resistive = test === 'external1' || test === 'regulate' || test === 'external08';
    const inductive = test === 'inductive' || test === 'external08';
    const switchModule = device('D52', '三极开关 S₁', phases.map(phase => [
      ['s' + phase + 'i', phase.toUpperCase() + ' 进', phase], ['s' + phase + 'o', phase.toUpperCase() + ' 出', phase]
    ]));
    const racks = [[gs], [lineVoltage, current], [switchModule]];
    const pairs = [...star, ...lineVoltagePairs(heads), ...phases.flatMap((phase, index) => [
      [heads[index], phase + 'i'], [phase + 'o', 's' + phase + 'i']
    ])];
    let note;
    if (open || short) {
      pairs.push(['sao', 'sbo'], ['sbo', 'sco']);
      note = open
        ? '按图 5-1 接成 Y。三只线电压表接在 GS 端。短接线在 S₁ 出线侧，空载时开关保持断开。'
        : '按图 5-1 接成 Y。三相通过 D32 电流表接入 S₁，短接开关出线侧。此分项采用短路时的闭合位置。';
    } else {
      const branches = phases.map(phase => {
        const rows = [];
        if (resistive) rows.push(
          [['r' + phase + '1', 'R₁ 1', phase], ['r' + phase + '2', 'R₁ 2', phase]],
          [['r' + phase + '3', 'R₂ 1', phase], ['r' + phase + '4', 'R₂ 2', phase]]
        );
        if (inductive) rows.push([['l' + phase + '1', 'L 1', phase], ['l' + phase + '2', 'L 2', phase]]);
        return device(resistive ? 'D42' : 'L', phase.toUpperCase() + ' 相负载', rows);
      });
      const loadTails = branches.map(({ rows }) => rows.at(-1)[1][0]);
      racks.push(branches);
      branches.forEach(({ rows }, index) => {
        pairs.push(['s' + phases[index] + 'o', rows[0][0][0]]);
        for (let section = 1; section < rows.length; section++) pairs.push([rows[section - 1][1][0], rows[section][0][0]]);
      });
      pairs.push([loadTails[0], loadTails[1]], [loadTails[1], loadTails[2]]);
      note = inductive
        ? '在图 5-1 上扩展。用仿真电感组成 Y 接负载，阻感分项每相再串入两段 900 Ω 电阻。负载星点与 GS 星点各自独立。'
        : '按图 5-1。D42 每相两段 900 Ω 串联，三个负载支路的尾端接成独立星点。表中的附加功率列由模型计算。';
    }
    return group('GS 定子主回路', note, racks, fixed(pairs), {
      label: '三极开关 S₁', options: ['断开', '合上'], required: open ? '断开' : '合上'
    });
  }

  function voltAmpResistance(winding) {
    const source = device('直流', '小电流试验电源', [[null, ['dc+', '+', 'dc']], [null, ['dc-', '−', 'return']]]);
    const ammeter = terminalPair('D31', '直流电流表', 'i', ['+', '−'], 'dc');
    const voltmeter = terminalPair('D31', '直流电压表', 'v', ['+', '−'], 'dc');
    const variants = heads.map((head, pair) => ({
      settings: { pair }, pairs: [
        ['dc+', 'i1'], ['i2', head], [tails[pair], 'dc-'], [head, 'v1'], [tails[pair], 'v2']
      ]
    }));
    return group('单相绕组电阻', '伏安法扩展。电流表串入选定的单相绕组，电压表跨在该绕组首、末端。可任选一相，其余绕组端子留空。', [
      [source], [ammeter, voltmeter], [winding]
    ], variants);
  }

  function threePhaseParameters(reverse) {
    const bCurrent = terminalPair('D32', 'B 链路电流表', 'i', ['进', '出'], 'b');
    const voltmeter = terminalPair('D33', 'V₁ · U–W', 'vw', ['1', '2'], 'a');
    const orders = reverse ? negative : positive;
    const variants = orders.map(order => ({
      pairs: [
        ...star, ['u', 'wai'], ['v', 'i1'], ['w', 'wci'],
        ['wao', heads[order[0]]], ['i2', heads[order[1]]], ['wco', heads[order[2]]],
        ['u', 'wav'], ['w', 'wcv'], ['v', 'w-u1-blue'], ['v', 'w-u2-blue'], ['u', 'vw1'], ['w', 'vw2'],
        ...(reverse ? [] : [['wai', 'wao'], ['wci', 'wco']])
      ]
    }));
    const note = reverse
      ? '由图 7-1 改接。对调任意两相，保留两只瓦特表串入 U、W 链路，拆除电流线圈旁路线。'
      : '按图 7-1 接成正相序 Y 接。电流表串在 V 链路，V₁ 跨 U、W。两个瓦特表的电流线圈各用一根旁路线短接。';
    return group('GS 三相测量', note + 'U1 和 U2 的蓝孔分别接 V。', [[ac, voltmeter], [watts, bCurrent], [gs]], variants);
  }

  function rotorSwitch(reverse) {
    const selector = device('S', '双刀转换开关', [
      [['scommon1', '公共 1', 'field'], ['scommon2', '公共 2', 'field']],
      [['sr1', 'R 1', 'field'], ['sr2', 'R 2', 'field']],
      [['ss1', '短 1', 'field'], ['ss2', '短 2', 'field']]
    ]);
    const resistor = terminalPair('D41', '保护电阻 · 90 Ω', 'r');
    return group('GS 励磁回路', '按图 7-1。励磁绕组接 S 的公共端，上挡跨接 90 Ω 电阻，下挡用跳线短接。', [
      [rotor], [selector], [resistor]
    ], fixed([
      ['gf+', 'scommon1'], ['gf-', 'scommon2'], ['sr1', 'r1'], ['sr2', 'r2'], ['ss1', 'ss2']
    ]), {
      label: '转换开关 S', options: ['断开', '接 90 Ω 电阻', '接短路端'],
      required: reverse ? '接短路端' : '接 90 Ω 电阻'
    });
  }

  const singlePhaseMeterPairs = [
    ['u', 'wai'], ['u', 'wav'], ['wao', 'i1'], ['u', 'voltage1'],
    ['n', 'w-u1-blue'], ['n', 'voltage2']
  ];
  const zeroSequence = group('零序单相测量', '按图 7-2。三相绕组顺次首尾相接，X 接 B、Y 接 C，经电流表、功率表接至 U、N。功率表 U1 的蓝孔接 N。', [
    [singleAC, acVoltage], [singleWatt, acCurrent], [gs]
  ], fixed([...singlePhaseMeterPairs, ['i2', 'ga'], ['gx', 'gb'], ['gy', 'gc'], ['gz', 'n']]));
  const rotorShort = group('GS 励磁短接', '按图 7-2，用跳线闭合 GS 励磁绕组。', [[rotor]], fixed([['gf+', 'gf-']]));
  const standstill = group('定子两相测量', '按图 7-3 接成 Y。任取两相首端接入单相回路，第三相首端留空。两相串联测量，功率表 U1 的蓝孔接 N。MG 保持停止。', [
    [singleAC, acVoltage], [singleWatt, acCurrent], [gs]
  ], [...positive, ...negative].map(([a, b]) => ({
    pairs: [...star, ...singlePhaseMeterPairs, ['i2', heads[a]], [heads[b], 'n']]
  })));
  const standstillRotor = group('励磁测流', '按图 7-3，用 D32 的第二只电流表闭合 GS 励磁绕组。转动转子时用它观察感应电流的极值。', [
    [rotor], [terminalPair('D32', '励磁电流表', 'if', ['进', '出'])]
  ], fixed([['gf+', 'if1'], ['if2', 'gf-']]));

  function motorMain(note) {
    return group('DJ16 三相主回路', note + 'U1 和 U2 的蓝孔分别接 V。', [[ac, lineVoltage], [watts], [current, motor]], fixed([
      ...delta, ...lineVoltagePairs(['u', 'v', 'w']),
      ['u', 'wai'], ['v', 'bi'], ['w', 'wci'], ['wao', 'ai'], ['wco', 'ci'],
      ['ao', 'ga'], ['bo', 'gb'], ['co', 'gc'], ['u', 'wav'], ['w', 'wcv'], ['v', 'w-u1-blue'], ['v', 'w-u2-blue']
    ]));
  }

  function startMain(winding, connection) {
    const changeover = device('D51', 'S 三刀双掷换接开关', phases.flatMap((phase, index) => [
      [['s-common-' + phase, 'XYZ'[index] + ' 公共', 'neutral'], ['s-y-' + phase, 'XYZ'[index] + ' Y 档', 'neutral']],
      [null, ['s-d-' + phase, 'XYZ'[index] + ' Δ 档', phases[(index + 1) % 3]]]
    ]));
    const switchPairs = [
      ...phases.flatMap((phase, index) => [
        [tails[index], 's-common-' + phase], ['s-d-' + phase, heads[(index + 1) % 3]]
      ]),
      ['s-y-a', 's-y-b'], ['s-y-b', 's-y-c']
    ];
    const switched = connection === 'switch';
    const note = switched
      ? '将 X/Y/Z 接 S 的公共端，Y 档三端并接，Δ 档依次接 B/C/A。合闸前将 S 置 Y 接。'
      : connection === 'star' ? '将 X/Y/Z 接成星点。' : '将 A–Z、B–X、C–Y 分别用跳线接成 Δ。';
    return group(winding.code + ' 三相主回路', 'D32 串入三相，D33 测三组线电压。' + note,
      [[ac, lineVoltage], [current, winding], ...(switched ? [[changeover]] : [])], fixed([
        ...lineVoltagePairs(['u', 'v', 'w']),
        ...phases.flatMap((phase, index) => [
          ['uvw'[index], phase + 'i'], [phase + 'o', heads[index]]
        ]),
        ...(switched ? switchPairs : connection === 'star' ? star : delta)
      ]), switched ? { label: '开关 S', options: ['Y 接', 'Δ 接'], required: 'Y 接' } : undefined);
  }

  const rotorResistance = group('DJ17 转子串电阻回路', '滑环 K、L、M 分别串入 DJ17-1 的对应电阻支路，并接三个星点端。三相档位在操作台联动。',
    [[woundRotor, rotorBox]], fixed([
      ...phases.map(phase => ['slip-' + phase, 'rb-in-' + phase]),
      ['rb-out-a', 'rb-out-b'], ['rb-out-b', 'rb-out-c']
    ]));

  function dynamometer() {
    const loadR = device('D42', 'Rᴸ · 1800 Ω + 450 Ω', [
      [['rl1', '1800 首', 'dc'], ['rl2', '1800 尾', 'dc']],
      [['rl3', '900₁ 首', 'dc'], ['rl4', '900₁ 尾', 'return']],
      [['rl5', '900₂ 首', 'dc'], ['rl6', '900₂ 尾', 'return']]
    ]);
    return group('DJ23 测功机', '按图 8-1 接负载支路。电枢经电流表接 Rᴸ，电压表并联。Rᴸ 由 1800 Ω 串联两段 900 Ω 的并联组合。励磁用独立 220 V 电源。', [
      [mgArm, mgField], [terminalPair('D31', '负载电流表 IＦ', 'ia', ['+', '−'], 'dc'),
        terminalPair('D31', '电枢电压表', 'va', ['+', '−'], 'dc')], [loadR],
      [fieldSupply, terminalPair('D42', 'Rf · 1800 Ω', 'rf'), terminalPair('D31', '励磁毫安表', 'ma', ['+', '−'])]
    ], fixed([
      ['mg+', 'ia1'], ['ia2', 'rl1'], ['rl2', 'rl3'], ['rl3', 'rl5'], ['rl4', 'rl6'], ['rl4', 'mg-'],
      ['ia2', 'va1'], ['mg-', 'va2'], ['fs+', 'rf1'], ['rf2', 'mf+'], ['mf-', 'ma1'], ['ma2', 'fs-']
    ]));
  }

  function motorPolarity() {
    const variants = [[0, 1, 2], [0, 2, 1], [1, 2, 0]].flatMap(([a, b, c], pair) => [0, 1].map(reversed => ({
      settings: { pair, reversed },
      pairs: [
        ['u', 'i1'], ['i2', heads[a]], [tails[a], reversed ? tails[b] : heads[b]],
        [reversed ? heads[b] : tails[b], 'n'], ['u', 'voltage1'], ['n', 'voltage2'],
        [heads[c], 'e1'], [tails[c], 'e2']
      ]
    })));
    return group('首末端感应电压', '感应电压法扩展。任选两相串联接到 U、N，电流表串入。将 E 表并在第三相两端。换接第二相的两端后可比较两种读数。', [
      [singleAC, acVoltage], [acCurrent, terminalPair('D33', '第三相感应电压 E', 'e', ['1', '2'], 'c')], [motor]
    ], variants);
  }

  const generatorDrive = drive({ includeMeters: true });
  const excitation = generatorField();
  const generatorLayout = test => ({
    reference: ['inductive', 'external08'].includes(test) ? '参考图 5-1 · 负载扩展' : '指导书图 5-1',
    groups: { stator: generatorMain(test), drive: generatorDrive, excitation }
  });
  const parameterDrive = drive();
  const motorLayout = (note, load) => ({
    reference: '指导书图 8-1',
    groups: load ? { stator: motorMain(note), load: dynamometer() } : { stator: motorMain(note) }
  });

  const layouts = {
    5: {
      dc: { reference: '补充练习 · 伏安法', groups: { resistance: voltAmpResistance(gs) } },
      open: generatorLayout('open'), short: generatorLayout('short'), inductive: generatorLayout('inductive'),
      external1: generatorLayout('external1'), external08: generatorLayout('external08'), regulate: generatorLayout('regulate')
    },
    7: {
      slip: { reference: '指导书图 7-1', groups: { stator: threePhaseParameters(false), drive: parameterDrive, rotor: rotorSwitch(false) } },
      negative: { reference: '图 7-1 · 反同步改接', groups: { stator: threePhaseParameters(true), drive: parameterDrive, rotor: rotorSwitch(true) } },
      zero: { reference: '指导书图 7-2', groups: { stator: zeroSequence, drive: drive({ armResistorAtPositive: true }), rotor: rotorShort } },
      static: { reference: '指导书图 7-3', groups: { stator: standstill, rotor: standstillRotor } }
    },
    8: {
      strobe: motorLayout('主回路参考图 8-1，DJ16 接成 Δ。控制屏日光灯和同轴测速在仿真台已接好。'),
      dc: { reference: '补充练习 · 伏安法', groups: { resistance: voltAmpResistance(motor) } },
      polarity: { reference: '补充练习 · 感应电压法', groups: { polarity: motorPolarity() } },
      noLoad: motorLayout('按图 8-1 接成 Δ。A、C 链路各接一只瓦特表。DJ23 不接入空载回路。'),
      locked: motorLayout('测量回路同图 8-1，仍接成 Δ。仿真台已锁定转子，本分项使用三相低压给定。'),
      load: motorLayout('按图 8-1 接成 Δ。A、C 链路各接一只瓦特表，再接同轴 DJ23 的测功回路。', true)
    },
    9: {
      direct: { reference: '指导书图 9-1', groups: { stator: startMain(motor, 'delta') } },
      starDelta: { reference: '指导书图 9-2', groups: { stator: startMain(motor, 'switch') } },
      rotorStart: {
        reference: '指导书图 9-3', groups: { stator: startMain(woundStator, 'star'), rotor: rotorResistance }
      },
      rotorSpeed: {
        reference: '指导书图 9-3 · DJ23 测功机',
        groups: { stator: startMain(woundStator, 'star'), rotor: rotorResistance, load: dynamometer() }
      }
    }
  };

  function evaluate(layout, wiring) {
    const groups = Object.fromEntries(Object.entries(layout.groups).map(([key, spec]) => {
      const result = checkConnections(wiring.leads[key], spec.variants);
      const positionOK = !spec.selector || wiring.positions[key] === spec.selector.required;
      return [key, { ...result, ready: result.valid && positionOK }];
    }));
    return { groups, ready: Object.values(groups).every(result => result.ready) };
  }

  function example(layout, settings) {
    const leads = {};
    const positions = {};
    for (const [key, spec] of Object.entries(layout.groups)) {
      const variant = spec.variants.find(item => item.settings
        && Object.entries(item.settings).every(([name, value]) => settings[name] === value)) ?? spec.variants[0];
      leads[key] = variant.pairs.map(([a, b]) => [a, b, spec.ports.get(a).color]);
      if (spec.selector) positions[key] = spec.selector.required;
    }
    return { leads, positions };
  }

  globalThis.MachineExperimentWiring = Object.freeze({ layouts, evaluate, example });
})();
