/**
 * YT KeyControl - Shared UI DOM Builders
 */
(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? require('./shortcuts.js')
    : root.YTKC;
  const api = factory(deps);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (deps) {
  'use strict';

  function renderKeycaps(container, shortcut) {
    container.textContent = '';
    const tokens = deps.formatShortcutTokens(shortcut);
    if (!tokens.length) {
      const empty = document.createElement('span');
      empty.className = 'kbd-empty';
      empty.textContent = 'Unassigned';
      container.appendChild(empty);
      return;
    }

    const group = document.createElement('span');
    group.className = 'kbd-group';
    tokens.forEach((token, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'kbd-sep';
        sep.textContent = '+';
        group.appendChild(sep);
      }
      const kbd = document.createElement('kbd');
      kbd.className = 'kbd';
      kbd.textContent = token;
      group.appendChild(kbd);
    });
    container.appendChild(group);
  }

  return {
    renderKeycaps
  };
});
