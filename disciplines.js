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
      labs: [14, 16, 26],
      defaultLab: 14
    },
    {
      id: 'power-electronics',
      name: '电力电子技术实验',
      status: 'active',
      labs: [1, 3, 9, 10],
      defaultLab: 1
    }
  ];
  const machines = disciplines[0];
  const digital = disciplines[1];
  const power = disciplines[2];

  function parseHash(hash, currentMachineLab, currentDigitalLab) {
    const digMatch = /^#digital-(\d+)$/.exec(hash);
    if (digMatch) {
      const id = Number(digMatch[1]);
      if (digital.labs.includes(id)) return { discipline: digital.id, lab: id };
    }

    const powerLab = power.labs.find(id => hash === '#pe-' + id);
    if (powerLab !== undefined) return { discipline: power.id, lab: powerLab };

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
      return { discipline: discipline.id, lab: discipline.defaultLab };
    }

    const lab = machines.labs.find(id => hash === '#lab-' + id) ?? machines.defaultLab;
    return { discipline: machines.id, lab };
  }

  globalThis.SaguaLabDisciplines = { disciplines, parseHash };
})();
