(() => {
  'use strict';

  const wiring = globalThis.MachineLabWiring;
  const names = new Map();

  function device(id, code, title, rows) {
    return {
      code, title,
      rows: rows.map(row => row.map(([suffix, name, color]) => {
        const terminal = id + '-' + suffix;
        names.set(terminal, code + ' ' + name);
        return [terminal, name, color];
      }))
    };
  }

  const source = device('src', 'DJK01', '电源控制屏', [
    [['a', 'A', 'a'], ['b', 'B', 'b']], [['c', 'C', 'c'], ['n', 'N', 'neutral']],
    [['plus', '励磁 +', 'dc'], ['minus', '励磁 −', 'return']],
    [['earth', '控制地', 'field']]
  ]);
  const scr = device('scr', 'DJK02', '晶闸管主电路', [
    [['a', 'VT1 A', 'a'], ['g1', 'VT1 G', 'field']], [['b', 'VT3 A', 'b'], ['g3', 'VT3 G', 'field']],
    [['c', 'VT5 A', 'c'], ['g5', 'VT5 G', 'field']], [['k', '公共 K', 'return']]
  ]);
  const reactor = device('reactor', 'DJK02', '电抗器 700 mH', [
    [['in', 'L1', 'dc'], ['out', 'L2', 'return']]
  ]);
  const trigger = device('ujt', 'DJK03-1', '单结晶体管触发', [
    [['ac', '同步 ~', 'a'], ['n', '同步回路', 'neutral']], [['g', 'G', 'field'], ['k', 'K', 'return']]
  ]);
  const digital = device('trig', 'DJK02-3', '三相数字触发', [
    [['a', '同步 A', 'a'], ['g1', 'G1', 'field']], [['b', '同步 B', 'b'], ['g3', 'G3', 'field']],
    [['c', '同步 C', 'c'], ['g5', 'G5', 'field']], [['n', '同步 N', 'neutral'], ['k', 'K', 'return']],
    [['ulf', 'U_lf', 'field']]
  ]);
  const freewheel = device('vd', 'DJK06', '续流二极管与开关 S', [
    [['a', 'VD A', 'a'], ['k', 'VD K', 'return']], [['s1', 'S1', 'a'], ['s2', 'S2', 'return']]
  ]);
  const transformer = device('tx', 'DJK10-1', '三相芯式变压器', [
    [['a', 'A', 'a'], ['am', 'Am', 'a']], [['b', 'B', 'b'], ['bm', 'Bm', 'b']],
    [['c', 'C', 'c'], ['cm', 'Cm', 'c']], [['n', 'N', 'neutral'], ['nm', "N′", 'neutral']]
  ]);
  const rectifier = device('dc', 'DJK09', '调压、整流及滤波', [
    [['ac', '输入 ~', 'a'], ['n', '输入回路', 'neutral']], [['plus', '整流 +', 'dc'], ['minus', '整流 −', 'return']]
  ]);
  const bridge = device('spwm', 'DJK14', '单相 SPWM 逆变', [
    [['ac', '控制 ~', 'a'], ['n', '控制回路', 'neutral']], [['plus', 'E+', 'dc'], ['minus', 'E−', 'return']],
    [['out', '滤波输出 U', 'a'], ['ret', '滤波输出 V', 'neutral']]
  ]);
  const resistor = device('r', 'D42', '负载电阻', [[['in', 'R1', 'a'], ['out', 'R2', 'neutral']]]);
  const lamp = device('lamp', 'DJK14', '灯泡负载', [[['in', '灯泡 1', 'a'], ['out', '灯泡 2', 'neutral']]]);
  const lampReactor = device('lamp-l', 'DJK14', '负载电感', [[['in', 'L1', 'a'], ['out', 'L2', 'neutral']]]);
  const chopperControl = device('ch', 'DJK20', 'SG3525 控制与驱动', [
    [['ac', '控制 ~', 'a'], ['n', '控制回路', 'neutral']],
    [['a', '11 脚 (A)', 'field'], ['b', '14 脚 (B)', 'field']],
    [['vg', 'V-G', 'field'], ['ve', 'V-E', 'return']]
  ]);
  const chopperSwitch = device('ch', 'DJK20', 'IGBT 与续流二极管', [
    [['c', 'V (C)', 'dc'], ['e', 'V (E)', 'return']], [['g', 'V (G)', 'field']],
    [['da', 'VD (A)', 'a'], ['dk', 'VD (K)', 'return']]
  ]);
  const chopperStorage = device('ch', 'DJK20', '电抗器与电解电容', [
    [['l1a', 'L1 ①', 'blue'], ['l1b', 'L1 ②', 'blue']],
    [['l2a', 'L2 ①', 'blue'], ['l2b', 'L2 ②', 'blue']],
    [['c1p', 'C1 +', 'dc'], ['c1n', 'C1 −', 'return']],
    [['c2p', 'C2 +', 'dc'], ['c2n', 'C2 −', 'return']]
  ]);
  const loadMeter = device('ch-ammeter', 'DJK02', '直流电流表', [
    [['p', 'A +', 'dc'], ['n', 'A −', 'return']]
  ]);

  function group(label, pairs) {
    return { label, pairs };
  }

  function layout(racks, groups, note) {
    const pairs = groups.flatMap(item => item.pairs);
    return { racks, groups, note, variants: [{ pairs, expected: wiring.nodeMap(pairs) }] };
  }

  const singleSync = group('同步电源', [['src-a', 'ujt-ac', 'red'], ['src-n', 'ujt-n', 'black']]);
  const singleGate = group('触发脉冲', [['ujt-g', 'scr-g1', 'green'], ['ujt-k', 'scr-k', 'black']]);

  function single(withReactor, withDiode) {
    const loadEnd = withReactor ? 'reactor-out' : 'r-out';
    const groups = [singleSync, singleGate, group('主电路与负载', [
      ['src-a', 'scr-a', 'red'], ['scr-k', 'r-in', 'red'],
      ...(withReactor ? [['r-out', 'reactor-in', 'blue']] : []), [loadEnd, 'src-n', 'black']
    ])];
    if (withDiode) groups.push(group('续流支路', [
      ['r-in', 'vd-k', 'red'], ['vd-a', 'vd-s1', 'green'], ['vd-s2', loadEnd, 'black']
    ]));
    return layout([[source, trigger], withReactor ? [scr, reactor] : [scr], withDiode ? [resistor, freewheel] : [resistor]],
      groups, withDiode ? 'S 在此分项置闭合位，VD 阴极接负载正端。' : 'DJK03-1 的 G/K 对应接入 DJK02 的 VT1 门极和阴极。');
  }

  const threeSync = group('数字触发同步与接地', [
    ['src-a', 'trig-a', 'red'], ['src-b', 'trig-b', 'yellow'], ['src-c', 'trig-c', 'blue'],
    ['src-n', 'trig-n', 'black'], ['src-earth', 'trig-ulf', 'green']
  ]);
  const threeGate = group('三相触发脉冲', [
    ['trig-g1', 'scr-g1', 'green'], ['trig-g3', 'scr-g3', 'green'],
    ['trig-g5', 'scr-g5', 'green'], ['trig-k', 'scr-k', 'black']
  ]);
  const primary = group('变压器高压侧', [
    ['src-a', 'tx-a', 'red'], ['src-b', 'tx-b', 'yellow'], ['src-c', 'tx-c', 'blue'], ['src-n', 'tx-n', 'black']
  ]);
  const secondary = group('变压器中压侧', [
    ['tx-am', 'scr-a', 'red'], ['tx-bm', 'scr-b', 'yellow'], ['tx-cm', 'scr-c', 'blue']
  ]);

  function three(withReactor, active) {
    const loadEnd = withReactor ? 'reactor-out' : 'r-out';
    const load = [
      ['scr-k', 'r-in', 'red'],
      ...(withReactor ? [['r-out', 'reactor-in', 'blue']] : []),
      ...(active ? [[loadEnd, 'src-minus', 'black'], ['src-plus', 'tx-nm', 'red']] : [[loadEnd, 'tx-nm', 'black']])
    ];
    return layout([[source, digital], [transformer, resistor], withReactor ? [scr, reactor] : [scr]],
      [threeSync, threeGate, primary, secondary, group(active ? '负载与直流反电动势' : '负载与中压中性点', load)],
      '将 U_lf 接到控制地。高压 N 与中压 N′ 分属独立绕组，禁止短接。');
  }

  const spwmControl = group('控制电源', [['src-a', 'spwm-ac', 'red'], ['src-n', 'spwm-n', 'black']]);
  const spwmDC = group('调压整流及直流母线', [
    ['src-a', 'dc-ac', 'red'], ['src-n', 'dc-n', 'black'],
    ['dc-plus', 'spwm-plus', 'red'], ['dc-minus', 'spwm-minus', 'black']
  ]);

  function spwm(withReactor) {
    const load = [
      ['spwm-out', 'lamp-in', 'red'],
      ...(withReactor ? [['lamp-out', 'lamp-l-in', 'blue'], ['lamp-l-out', 'spwm-ret', 'black']] :
        [['lamp-out', 'spwm-ret', 'black']])
    ];
    return layout([[source, rectifier], [bridge], withReactor ? [lamp, lampReactor] : [lamp]],
      [spwmControl, spwmDC, group('滤波输出与负载', load)], '运行档先接通控制电源，再合上主电路直流电源。');
  }

  const chopperSupply = group('SG3525 控制电源', [['src-a', 'ch-ac', 'red'], ['src-n', 'ch-n', 'black']]);
  const chopperFeed = group('单相调压与整流', [['src-a', 'dc-ac', 'red'], ['src-n', 'dc-n', 'black']]);
  const chopperDrive = group('IGBT 驱动', [['ch-vg', 'ch-g', 'green'], ['ch-ve', 'ch-e', 'black']]);

  function chopper(mainNodes, inverted = false) {
    const polarity = inverted ? '反极性：C1 + 接母线 E−，C1 − 接输出。' : 'C1 + 接输出，C1 − 接母线 E−。';
    const load = inverted ? [['r-out', 'ch-ammeter-p', 'red'], ['ch-ammeter-n', 'ch-c1n', 'black']] :
      [['ch-c1p', 'ch-ammeter-p', 'red'], ['ch-ammeter-n', 'r-out', 'black']];
    const main = mainNodes.flatMap(([color, terminal, ...others]) => others.map(other => [terminal, other, color]));
    return layout([[source, rectifier], [chopperControl, chopperSwitch, chopperStorage], [loadMeter, resistor]],
      [chopperSupply, chopperFeed, chopperDrive, group('主电路节点', main), group('负载电流表', load)],
      polarity + ' 按端子标记核对 C1/C2 极性，断电后再改线。');
  }

  const layouts = {
    trigger: layout([[source], [trigger]], [singleSync], '仅接同步电源，在示波器中观测触发波形。'),
    'single-r': single(false, false), 'single-rl': single(true, false), freewheel: single(true, true),
    'three-r': three(false, false), 'three-rl': three(true, false), active: three(true, true),
    control: layout([[source], [bridge]], [spwmControl], '测试档仅接控制电源。E+、E− 保持空置，主电路断电。'),
    'lamp-r': spwm(false), 'lamp-rl': spwm(true),
    'chopper-pwm': layout([[source], [chopperControl, chopperSwitch]], [chopperSupply],
      '图 3-19 · 仅给 SG3525 控制电路供电。V-G/V-E 保持空置，主电路断开。'),
    buck: chopper([
      ['red', 'dc-plus', 'ch-c'],
      ['blue', 'ch-e', 'ch-l1a', 'ch-dk'],
      ['red', 'ch-l1b', 'ch-c1p'],
      ['black', 'dc-minus', 'ch-da', 'ch-c1n', 'r-in']
    ]),
    boost: chopper([
      ['red', 'dc-plus', 'ch-l1a'],
      ['blue', 'ch-l1b', 'ch-c', 'ch-da'],
      ['red', 'ch-dk', 'ch-c1p'],
      ['black', 'dc-minus', 'ch-e', 'ch-c1n', 'r-in']
    ]),
    'buck-boost': chopper([
      ['red', 'dc-plus', 'ch-c'],
      ['blue', 'ch-e', 'ch-l1a', 'ch-dk'],
      ['black', 'ch-da', 'ch-c1n'],
      ['black', 'dc-minus', 'ch-l1b', 'ch-c1p', 'r-in']
    ], true),
    cuk: chopper([
      ['red', 'dc-plus', 'ch-l1a'],
      ['blue', 'ch-l1b', 'ch-c', 'ch-c2p'],
      ['yellow', 'ch-c2n', 'ch-da', 'ch-l2a'],
      ['black', 'ch-l2b', 'ch-c1n'],
      ['black', 'dc-minus', 'ch-e', 'ch-dk', 'ch-c1p', 'r-in']
    ], true),
    sepic: chopper([
      ['red', 'dc-plus', 'ch-l1a'],
      ['blue', 'ch-l1b', 'ch-c', 'ch-c2p'],
      ['yellow', 'ch-c2n', 'ch-da', 'ch-l2a'],
      ['red', 'ch-dk', 'ch-c1p'],
      ['black', 'dc-minus', 'ch-e', 'ch-l2b', 'ch-c1n', 'r-in']
    ]),
    zeta: chopper([
      ['red', 'dc-plus', 'ch-c'],
      ['blue', 'ch-e', 'ch-l1a', 'ch-c2n'],
      ['yellow', 'ch-c2p', 'ch-dk', 'ch-l2a'],
      ['red', 'ch-l2b', 'ch-c1p'],
      ['black', 'dc-minus', 'ch-l1b', 'ch-da', 'ch-c1n', 'r-in']
    ])
  };

  function example(layout) {
    return layout.variants[0].pairs.map(pair => [...pair]);
  }

  function check(layout, leads) {
    return wiring.checkConnections(leads, layout.variants);
  }

  globalThis.PowerElectronicsWiring = { layouts, example, check, nameOf: id => names.get(id) };
})();
