(() => {
  'use strict';

  const sequence = [6, 6, 5, 7];
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a', 'b', 'a'];
  const history = [];
  const input = [];
  const dialog = document.getElementById('developer-card');
  const controller = document.getElementById('arcade-controller');
  const status = document.getElementById('arcade-status');
  let taps = 0;
  let unlocked = false;

  document.querySelector('.lab-nav').addEventListener('click', event => {
    const link = event.target.closest('[data-lab-link]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
    history.push(Number(link.dataset.labLink));
    if (history.length > sequence.length) history.shift();
    if (sequence.every((id, index) => history[index] === id) && !dialog.open) {
      history.length = 0;
      dialog.showModal();
    }
  });

  document.getElementById('developer-avatar-button').addEventListener('click', () => {
    taps++;
    if (taps >= 5 && controller.hidden) {
      controller.hidden = false;
      status.textContent = '手柄已接通';
      controller.querySelector('button').focus();
    }
  });

  function enter(key) {
    if (unlocked || !code.includes(key)) return;
    input.push(key);
    if (input.length > code.length) input.shift();
    if (!code.every((item, index) => input[index] === item)) {
      status.textContent = '输入 ' + input.length + ' / ' + code.length;
      return;
    }
    unlocked = true;
    const generators = [...document.querySelectorAll('[data-unlock-generator]')];
    for (const button of generators) button.hidden = false;
    status.textContent = generators.some(button => button.disabled)
      ? '部分实验的生成模块加载失败，请刷新页面后重新解锁。'
      : '开挂模式已解锁。关闭面板，在「操作与记录」或实验六的「数据记录」中生成演示数据。';
  }

  controller.addEventListener('click', event => {
    const key = event.target.closest('[data-game-key]')?.dataset.gameKey;
    if (key) enter(key);
  });
  dialog.addEventListener('keydown', event => {
    if (controller.hidden || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (code.includes(key)) {
      event.preventDefault();
      enter(key);
    }
  });
})();
