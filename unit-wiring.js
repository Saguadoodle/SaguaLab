(() => {
  'use strict';

  const wiring = globalThis.MachineLabWiring;
  const byId = id => document.getElementById('unit-wire-' + id);

  function setup(getSession, onChange) {
    const board = byId('board');
    const tabs = byId('tabs');
    const groups = byId('groups');
    const position = byId('position');
    const feedback = byId('feedback');
    let groupKey;
    let selected = null;
    let selectedColor = 'red';
    let checked = false;
    let locked;

    function notice(message = '', tone = '') {
      feedback.textContent = message;
      feedback.dataset.tone = tone;
    }

    function redraw(session = getSession()) {
      if (!session || !groupKey) return;
      const result = session.connection.groups[groupKey];
      wiring.drawWires(board, session.station.wiring.leads[groupKey], selected, checked ? result.bad : []);
    }

    function refresh() {
      const session = getSession();
      if (!session || !groupKey) return;
      const spec = session.wiringLayout.groups[groupKey];
      const model = session.station.wiring;
      const { groups: results } = session.connection;
      const result = results[groupKey];
      const leads = model.leads[groupKey];
      const name = id => spec.ports.get(id).name;
      const route = (a, b, options) => wiring.routeItem(name(a) + ' ↔ ' + name(b), options);
      locked = !session.canWire;
      if (locked) selected = null;
      wiring.updateJacks(board, leads, selected, locked);
      byId('selection').textContent = locked ? '请在操作台断电并等转子停稳后改线。'
        : selected ? '已选 ' + name(selected) + '。请点另一端子。' : '请选择起始端子。';

      let matched = 0;
      let total = 0;
      for (const row of groups.children) {
        const state = results[row.dataset.wiringGroup];
        const required = state.variant.pairs.length;
        matched += state.matched;
        total += required;
        row.dataset.ready = state.ready;
        row.querySelector('output').textContent = state.ready ? '接通 ✓'
          : state.valid ? '待核对开关' : state.matched + ' / ' + required;
      }
      byId('progress').style.width = matched / total * 100 + '%';
      byId('count').textContent = matched + ' / ' + total + ' 处连接已接通';
      byId('undo').disabled = locked || !session.station.wireHistory.length;
      byId('clear').disabled = locked || leads.length === 0;
      byId('example').disabled = locked;
      position.disabled = locked;
      if (spec.selector) position.value = model.positions[groupKey];

      const connected = leads.map(([a, b], index) => {
        const item = route(a, b, { index, bad: checked && result.bad.includes(index) });
        item.querySelector('button').disabled = locked;
        return item;
      });
      if (!connected.length) {
        const empty = document.createElement('li');
        empty.textContent = '本组还没有接线。';
        connected.push(empty);
      }
      byId('list').replaceChildren(...connected);
      const guide = result.variant.pairs.map(([a, b]) =>
        route(a, b, { connected: result.actual(a) === result.actual(b) })
      );
      byId('routes').replaceChildren(...guide);
      redraw(session);
    }

    function chooseGroup(key) {
      const { groups: specs } = getSession().wiringLayout;
      groupKey = key;
      selected = null;
      const { racks, ports, selector, note } = specs[key];
      wiring.renderBoard(board, racks, id => ports.get(id).name);
      byId('scroll').scrollLeft = 0;
      for (const tab of tabs.children) {
        const active = tab.dataset.wiringGroup === key;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      }
      byId('group').setAttribute('aria-labelledby', 'unit-wire-tab-' + key);
      byId('switch').hidden = !selector;
      byId('switch').querySelector('span').textContent = selector?.label ?? '';
      position.replaceChildren(...(selector?.options ?? []).map(value => new Option(value, value)));
      byId('notes').textContent = note + (selector ? ' 此分项开关应置于「' + selector.required + '」。' : '');
      refresh();
    }

    function show() {
      const { reference, groups: specs } = getSession().wiringLayout;
      const buttons = Object.entries(specs).map(([key, spec]) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.id = 'unit-wire-tab-' + key;
        tab.className = 'subtab';
        tab.dataset.wiringGroup = key;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', 'unit-wire-group');
        tab.textContent = spec.label;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'group-row';
        row.dataset.wiringGroup = key;
        row.append(spec.label, document.createElement('output'));
        return { tab, row };
      });
      tabs.replaceChildren(...buttons.map(button => button.tab));
      groups.replaceChildren(...buttons.map(button => button.row));
      document.getElementById('unit-wiring-reference').textContent = reference;
      checked = false;
      notice();
      byId('guide').open = false;
      chooseGroup(Object.keys(specs)[0]);
    }

    function edited(message = '') {
      checked = false;
      selected = null;
      notice(message, message ? 'ok' : '');
      refresh();
      onChange();
    }

    for (const container of [tabs, groups]) {
      container.addEventListener('click', event => {
        const key = event.target.closest('[data-wiring-group]')?.dataset.wiringGroup;
        if (key && key !== groupKey) chooseGroup(key);
      });
    }
    board.addEventListener('click', event => {
      const id = event.target.closest('[data-terminal]')?.dataset.terminal;
      const session = getSession();
      if (!id || !session?.canWire) return;
      if (!selected || selected === id) {
        selected = selected === id ? null : id;
        refresh();
        return;
      }
      const leads = session.station.wiring.leads[groupKey];
      const existing = leads.findIndex(([a, b]) => (a === id && b === selected) || (b === id && a === selected));
      const next = existing < 0 ? [...leads, [selected, id, selectedColor]] : leads.filter((_, index) => index !== existing);
      if (session.setLeads(groupKey, next)) edited();
    });
    board.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !selected) return;
      selected = null;
      refresh();
    });
    byId('colors').addEventListener('click', event => {
      const choice = event.target.closest('[data-wire-color]');
      if (!choice) return;
      selectedColor = choice.dataset.wireColor;
      for (const button of byId('colors').querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button === choice));
      }
    });
    position.addEventListener('change', () => {
      if (getSession().setSwitch(groupKey, position.value)) edited();
    });
    byId('list').addEventListener('click', event => {
      const remove = event.target.closest('[data-remove]');
      if (!remove) return;
      const session = getSession();
      const leads = session.station.wiring.leads[groupKey].filter((_, index) => index !== Number(remove.dataset.remove));
      if (session.setLeads(groupKey, leads)) edited();
    });
    byId('undo').addEventListener('click', () => {
      if (getSession().undoWiring()) edited('已撤销上一步接线操作。');
    });
    byId('clear').addEventListener('click', () => {
      if (getSession().setLeads(groupKey, [])) edited('本组导线已清空。');
    });
    byId('example').addEventListener('click', () => {
      if (getSession().wireExample()) edited('示范接线已接通。可前往操作台。');
    });
    byId('check').addEventListener('click', () => {
      checked = true;
      const session = getSession();
      const { ready, groups: results } = session.connection;
      if (ready) {
        notice('接线和开关位置正确，可以上电。', 'ok');
        refresh();
        return;
      }
      const wrong = Object.keys(results).find(key => results[key].bad.length);
      const pending = wrong ?? Object.keys(results).find(key => !results[key].ready);
      const spec = session.wiringLayout.groups[pending];
      if (pending !== groupKey) chooseGroup(pending);
      else refresh();
      if (wrong) notice('「' + spec.label + '」有错线，已用红色虚线标出。', 'error');
      else if (results[pending].valid) notice('请将' + spec.selector.label + '置于「' + spec.selector.required + '」。', 'warn');
      else notice('「' + spec.label + '」还有端子未接通。可查看本组接线表。', 'warn');
    });

    function updateLock(session) {
      if (locked !== !session.canWire) refresh();
    }

    new ResizeObserver(() => redraw()).observe(board);
    return { show, refresh, updateLock, notice };
  }

  globalThis.MachineUnitWiring = Object.freeze({ setup });
})();
