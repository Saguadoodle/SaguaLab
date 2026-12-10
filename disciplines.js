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
      status: 'active',
      labs: [14, 26],
      defaultLab: 14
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
  const digital = disciplines[1];

  function parseHash(hash, currentMachineLab, currentDigitalLab) {
    const digMatch = /^#digital-(\d+)$/.exec(hash);
    if (digMatch) {
      const id = Number(digMatch[1]);
      if (digital.labs.includes(id)) return { discipline: digital.id, lab: id };
    }

    const discipline = disciplines.find(item => hash === '#' + item.id);
    if (discipline) {
      if (discipline.id === machines.id) {
        const lab = machines.labs.includes(currentMachineLab) ? currentMachineLab : machines.defaultLab;
        return { discipline: machines.id, lab };
      }
      if (discipline.id === digital.id) {
        const lab = digital.labs.includes(currentDigitalLab) ? currentDigitalLab : digital.defaultLab;
        return { discipline: digital.id, lab };
      }
      return { discipline: discipline.id, lab: null };
    }

    const lab = machines.labs.find(id => hash === '#lab-' + id) ?? machines.defaultLab;
    return { discipline: machines.id, lab };
  }

  globalThis.SaguaLabDisciplines = { disciplines, parseHash };
})();
