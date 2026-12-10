(() => {
  'use strict';

  const guides = {
    5: {
      title: '三相同步发电机的运行特性',
      principle: '同步发电机的感应电势随转速和励磁磁通变化。额定转速下，开路电压随励磁增加而逐渐进入磁饱和区。三相稳态短路时，电枢反应以去磁为主，短路电流与励磁电流近似成正比。带载后，电枢电阻、漏抗和电枢反应会改变端电压，降压幅度受负载功率因数影响。',
      steps: [
        '将定子接成星形并保持开路，使原动机稳定在 1500 r/min。先升励磁，再单向降低励磁，记录空载电压与励磁电流。',
        '励磁降到最小后设置三相短接回路。保持额定转速，升励磁使短路电流约达 1.1 倍额定值，再逐点降低至零。',
        '接入三相纯电阻负载。电压调至额定值，电流接近额定值，保持励磁不变，逐点减载，测端电压随电流的变化。',
        '测调节特性时保持转速和额定端电压。每改变一次电阻负载，就重新调整励磁并读数。'
      ],
      analysis: '绘制 U₀–I_f、Iₖ–I_f、U–I 和 I_f–I 曲线，估计直轴同步电抗、短路比和电压调整率。工作台另提供冷态电阻、纯电感及滞后功率因数负载练习。'
    },
    6: {
      title: '三相同步发电机的并联运行',
      principle: '准同期并网要求两侧相序一致，电压、频率和相位差接近零。并到电网上后，电网约束机端电压和同步转速。改变原动机机械输入主要调节有功，改变发电机励磁主要调节无功。',
      steps: [
        '按实验六主回路、灯光及整步回路、原动机与发电机励磁回路接线并检查。起动电阻置大，调压器归零。',
        '投入电源，先上原动机励磁，再上电枢电源。调转速、机端电压和频差，用旋转灯判断相序。',
        '当同相灯熄灭、另外两组灯亮度接近时合闸。记录有功调节数据前，调至定子电流近零并标定励磁。',
        '把有功保持在教学基准的一半，从过励到欠励逐点改变励磁，在额定电流以下采样，绘制 V 形曲线。结束后先分闸，再停机、断电并归零。'
      ],
      analysis: '三相有功 P₂ = PⅠ + PⅡ。比较过励、欠励和接近单位功率因数时的定子电流。'
    },
    7: {
      title: '三相同步电机参数的测定',
      principle: '凸极同步机的直轴和交轴磁路不同，转子相对定子磁场缓慢转动时，电枢电流随相对位置周期变化。反相序与同向串联分别构造负序、零序试验条件。静止法通过改变转子位置，测两相串联的直轴和交轴阻抗。',
      steps: [
        '转差法。转子由原动机同向拖动至接近同步转速，定子加低压。成对记录 Imin 与 Umax、Imax 与 Umin。',
        '反同步旋转法。交换定子两相，使定子旋转磁场与转子转向相反。励磁绕组短接，定子电流升到额定值的 30%–40% 后，读取三相电压、电流和总功率。',
        '零序试验。将三相定子绕组首尾同向串联，接单相电源。在额定转速、励磁绕组短接下，把串联电流调到接近额定值并记录电压、电流和功率。',
        '静止法。转子保持静止，两相串联加低压。转动转子并根据电流极值找直轴与交轴，再换算各轴电抗。'
      ],
      analysis: '转差法 X_d≈Umax/(√3·Imin)，X_q≈Umin/(√3·Imax)。零序试验的单相读数须按三相串联换算，静止法按两相串联换算。'
    },
    8: {
      title: '三相鼠笼异步电动机的工作特性',
      principle: '鼠笼电机的转子电流由相对旋转磁场感应产生。负载增加时，转差和吸收电流一般增大。空载输入功率主要用于弥补铁耗、机械损耗和铜耗。堵转时转差率为 1，可用低电压读数估算短路阻抗。',
      steps: [
        '用日光灯频闪观察联轴器的四条标记后移，估计转差率，并和测速法结果对照。',
        '空载升压起动，待转速稳定后从约 1.2 倍额定电压逐步降压，记录电压、电流及两瓦特表功率。',
        '断电后锁定转子。从零缓升低压，直到电流达到给定范围，分点记录堵转电压、电流和功率。',
        '接同轴测功机，在额定端电压下逐步调整轴负载，测转速、转矩和输入功率，结束后逐级卸载并停机。'
      ],
      analysis: '用 P₂=2πnT₂/60、s=(n_s−n)/n_s、η=P₂/P₁ 计算工作特性。Δ 接的堵转数据先换成相电压与相电流。工作台也可练习定子绕组电阻与首末端测量。'
    },
    9: {
      title: '三相异步电动机的起动与调速',
      principle: '起动时转差率为 1。对同一台鼠笼电动机，Y 接的绕组相电压为 Δ 接的 1/√3，起动线电流和转矩约为 Δ 接的 1/3。线绕式电机的转子外串电阻改变起动转矩，并增大恒转矩运行时的转差。',
      steps: [
        '直接起动。将 DJ16 接成 Δ，由零升至 220 V，再断电等待停转。保持调压器设定重新合闸，记录起动电流峰值。',
        'Y–Δ 换接起动。S 初始置 Y。同电压下记录 Y 接起动峰值，转速稳定后换接至 Δ，观察换接电流。',
        '转子串电阻起动。锁定 DJ17 转子，定子调至约 180 V，按 0、2、5、15 Ω 逐档读取起动电流和测力计。连续通电满 10 秒将触发断电。',
        '转子串电阻调速。DJ17 定子约 220 V，DJ23 励磁校正档为 50 mA。保持轴上转矩，逐档改变每相转子电阻并记录转速、转差率和电流。'
      ],
      analysis: '比较同电压的两种起动峰值。表 9-1 用 T_st = 0.10F 换算并找出最大起动转矩对应档位；表 9-2 比较恒转矩条件下的电阻与转速。'
    }
  };

  const commonSteps = [
    ['connect', '端子接线'], ['power', '接通电源'], ['tune', '建立工况'], ['record', '测量记录'], ['stop', '停机归零']
  ];
  const gridSteps = [
    ['connect', '检查接线'], ['power', '起动机组'], ['sync', '同期合闸'], ['p', '有功调节'], ['q', '励磁调节'], ['stop', '解列停机']
  ];

  function overview(id) {
    const guide = guides[id];
    const node = document.getElementById('lab-overview');
    node.querySelector('h2').textContent = guide.title;
    node.querySelector('[data-principle]').textContent = guide.principle;
    node.querySelector('[data-analysis]').textContent = guide.analysis;
    const items = guide.steps.map(step => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    });
    node.querySelector('ol').replaceChildren(...items);
    node.showModal();
  }

  function steps(root, isGrid, action) {
    for (const [key, title] of isGrid ? gridSteps : commonSteps) {
      const item = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = title;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn quiet';
      button.textContent = '跳过此步';
      button.setAttribute('aria-label', '跳过此步 · ' + title);
      button.addEventListener('click', () => action(key));
      item.append(label, button);
      root.append(item);
    }
  }

  function dial(input) {
    return '<div class="rotary">' + input + '<span class="rotary-scale" aria-hidden="true"></span><span class="rotary-knob" aria-hidden="true"></span></div>';
  }

  function refreshDial(input) {
    if (!input) return;
    const rotary = input.closest('.rotary');
    const ratio = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
    if (rotary && Number.isFinite(ratio)) rotary.style.setProperty('--rotation', (-135 + 270 * ratio) + 'deg');
  }

  let drag = null;
  function turn(event) {
    const { input, bounds } = drag;
    const x = event.clientX - (bounds.left + bounds.width / 2);
    const y = event.clientY - (bounds.top + bounds.height / 2);
    if (Math.hypot(x, y) < 7) return;
    const angle = Math.atan2(x, -y) * 180 / Math.PI;
    const min = Number(input.min);
    const max = Number(input.max);
    const step = Number(input.step) || 1;
    let value;
    if (Math.abs(angle) > 135) value = input.valueAsNumber > (min + max) / 2 ? max : min;
    else value = min + Math.round(((angle + 135) / 270) * (max - min) / step) * step;
    const fixed = Math.max(min, Math.min(max, +value.toFixed(6)));
    if (input.valueAsNumber !== fixed) {
      input.value = String(fixed);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  document.addEventListener('pointerdown', event => {
    const rotary = event.target.closest('.rotary');
    if (!rotary || event.button !== 0) return;
    const input = rotary.querySelector('input[type=range]');
    if (input.disabled) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    rotary.setPointerCapture(event.pointerId);
    drag = { input, pointer: event.pointerId, bounds: rotary.getBoundingClientRect() };
    turn(event);
  });
  document.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) turn(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(type, event => {
      if (drag?.pointer === event.pointerId) drag = null;
    });
  }
  document.addEventListener('input', event => {
    if (event.target.matches('.rotary input[type=range]')) refreshDial(event.target);
  });

  globalThis.MachineLabUi = Object.freeze({ overview, steps, dial, refreshDial });
})();
