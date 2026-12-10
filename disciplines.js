(() => {
  'use strict';

  const disciplines = [
    {
      id: 'machines',
      name: '电机学实验',
      status: 'active',
      labs: [5, 6, 7, 8, 9],
      defaultLab: 6
    },
    {
      id: 'digital',
      name: '数字电子技术实验',
      status: 'planned',
      description: '研究数字信号如何在逻辑电路中运算、存储与传递。',
      directions: [
        { title: '组合逻辑', description: '用真值表分析逻辑门、译码器和数据选择器的输入与输出。' },
        { title: '时序逻辑', description: '观察触发器、计数器和寄存器在时钟驱动下的状态变化。' }
      ]
    },
    {
      id: 'power-electronics',
      name: '电力电子技术实验',
      status: 'planned',
      description: '研究功率半导体开关如何变换电能，以及控制方式如何影响输出波形。',
      directions: [
        { title: '整流与直流变换', description: '观察负载条件和控制参数对整流与 DC–DC 变换输出的影响。' },
        { title: '逆变与调制', description: '观察逆变器输出波形及脉宽调制对输出的影响。' }
      ]
    }
  ];
  const machines = disciplines[0];

  function parseHash(hash, currentLab) {
    const discipline = disciplines.find(item => hash === '#' + item.id);
    if (discipline) {
      const lab = discipline.labs?.includes(currentLab) ? currentLab : discipline.defaultLab;
      return { discipline: discipline.id, lab: lab ?? null };
    }

    const lab = machines.labs.find(id => hash === '#lab-' + id) ?? machines.defaultLab;
    return { discipline: machines.id, lab };
  }

  globalThis.SaguaLabDisciplines = { disciplines, parseHash };
})();
