(() => {
  'use strict';

  const colors = {
    red: '#f0646b', yellow: '#f2cb61', blue: '#5ba6ee', green: '#65cc8b', black: '#101114'
  };
  const terminalColors = { a: 'red', b: 'yellow', c: 'blue', neutral: 'black', dc: 'red', return: 'black', field: 'green', blue: 'blue' };
  const wattVoltageRows = [
    [['wcv', 'U2 ★', 'c'], ['wav', 'U1 ★', 'a']],
    [['w-u2-blue', 'U2 蓝孔', 'blue'], ['w-u1-blue', 'U1 蓝孔', 'blue']]
  ];

  function nodeMap(pairs) {
    const nodes = new Map();
    function node(port) {
      if (!nodes.has(port)) nodes.set(port, port);
      const parent = nodes.get(port);
      if (parent === port) return port;
      const root = node(parent);
      nodes.set(port, root);
      return root;
    }
    for (const [a, b] of pairs) nodes.set(node(a), node(b));
    return node;
  }

  function checkConnections(wires, variants) {
    const actual = nodeMap(wires);
    let best;
    for (const variant of variants) {
      const bad = [];
      wires.forEach(([a, b], index) => {
        if (variant.expected(a) !== variant.expected(b)) bad.push(index);
      });
      const matched = variant.pairs.filter(([a, b]) => actual(a) === actual(b)).length;
      const score = matched - 2 * bad.length;
      if (!best || score > best.score) best = { matched, bad, score, variant };
      if (matched === variant.pairs.length && bad.length === 0) {
        return { matched, bad, actual, variant, valid: true };
      }
    }
    return { ...best, actual, valid: false };
  }

  function jackElement(terminal, position, nameOf) {
    if (!terminal) return document.createElement('span');
    const [id, label, color] = terminal;
    const button = document.createElement('button');
    button.className = 'jack ' + position;
    button.type = 'button';
    button.dataset.terminal = id;
    button.style.setProperty('--terminal', colors[terminalColors[color]]);
    button.title = nameOf(id);
    button.setAttribute('aria-label', button.title);
    const socket = document.createElement('span');
    socket.className = 'socket';
    socket.setAttribute('aria-hidden', 'true');
    button.append(socket, label);
    return button;
  }

  function renderBoard(board, racks, nameOf) {
    board.querySelectorAll('.rack').forEach(rack => rack.remove());
    board.style.setProperty('--columns', racks.length);
    board.style.setProperty('--board-width', Math.max(345, 150 * racks.length + 75) + 'px');
    for (const rackSpec of racks) {
      const rack = document.createElement('div');
      rack.className = 'rack';
      for (const { code, title, rows } of rackSpec) {
        const device = document.createElement('section');
        device.className = 'module';
        const header = document.createElement('div');
        header.className = 'module-title';
        const model = document.createElement('strong');
        model.textContent = code;
        header.append(model, title);
        const body = document.createElement('div');
        body.className = 'module-body';
        for (const [left, right] of rows) {
          const row = document.createElement('div');
          row.className = 'jack-row';
          row.append(jackElement(left, 'left', nameOf), jackElement(right, 'right', nameOf));
          body.append(row);
        }
        device.append(header, body);
        rack.append(device);
      }
      board.append(rack);
    }
  }

  function updateJacks(board, wires, selected, disabled = false) {
    const connected = new Set(wires.flatMap(([a, b]) => [a, b]));
    board.querySelectorAll('[data-terminal]').forEach(button => {
      const id = button.dataset.terminal;
      button.classList.toggle('connected', connected.has(id));
      button.setAttribute('aria-pressed', String(id === selected));
      button.disabled = disabled;
    });
  }

  function routeItem(title, { connected = false, bad = false, index = null } = {}) {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = title;
    row.append(label);
    if (connected) row.className = 'done';
    if (bad) row.className = 'bad';
    if (index !== null) {
      const button = document.createElement('button');
      button.className = 'btn quiet remove';
      button.type = 'button';
      button.textContent = '拔除';
      button.dataset.remove = index;
      button.setAttribute('aria-label', '拔除 ' + title);
      row.append(button);
    } else if (connected) {
      const mark = document.createElement('span');
      mark.setAttribute('aria-label', '已接通');
      mark.textContent = '✓';
      row.append(mark);
    }
    return row;
  }

  function canvasSurface(canvas) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return null;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * scale);
    const pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function drawWires(board, wires, selected, badIndices = []) {
    const canvas = board.querySelector('.wire-layer');
    const surface = canvasSurface(canvas);
    if (!surface) return;
    const { ctx } = surface;
    const origin = canvas.getBoundingClientRect();
    const points = new Map();
    board.querySelectorAll('[data-terminal]').forEach(button => {
      const rect = button.querySelector('.socket').getBoundingClientRect();
      points.set(button.dataset.terminal, {
        x: rect.left - origin.left + rect.width / 2,
        y: rect.top - origin.top + rect.height / 2,
        side: button.classList.contains('right') ? 1 : -1
      });
    });
    ctx.lineCap = 'round';
    wires.forEach(([a, b, color = 'black'], index) => {
      const start = points.get(a);
      const end = points.get(b);
      if (!start || !end) return;
      const bad = badIndices.includes(index);
      const reach = Math.min(138, Math.max(22, Math.abs(end.x - start.x) * .44));
      const slack = 9 + (index % 4) * 7;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.bezierCurveTo(start.x + start.side * reach, start.y + slack,
        end.x + end.side * reach, end.y + slack, end.x, end.y);
      ctx.setLineDash([]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = color === 'black' ? '#a1a2a8' : '#101114';
      ctx.stroke();
      ctx.setLineDash(bad ? [5, 4] : []);
      ctx.lineWidth = a === selected || b === selected ? 3 : 2;
      ctx.strokeStyle = bad ? '#ff9e92' : colors[color];
      ctx.stroke();
    });
  }

  globalThis.MachineLabWiring = Object.freeze({
    colors, terminalColors, wattVoltageRows, nodeMap, checkConnections, renderBoard, updateJacks, routeItem, canvasSurface, drawWires
  });
})();
