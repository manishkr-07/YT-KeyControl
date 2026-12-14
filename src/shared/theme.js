/**
 * YT KeyControl - Theme Helper
 * Applies 'light' or 'dark' resolved theme to documentElement.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function resolveTheme(themePref) {
    if (themePref === 'light' || themePref === 'dark') {
      return themePref;
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  }

  function applyTheme(themePref) {
    const resolved = resolveTheme(themePref);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.setAttribute('data-theme-pref', themePref || 'system');
    }
    return resolved;
  }

  function watchSystemTheme(getPref, onUpdate) {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (getPref() === 'system') {
        const resolved = applyTheme('system');
        if (typeof onUpdate === 'function') onUpdate(resolved);
      }
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }

  return {
    resolveTheme,
    applyTheme,
    watchSystemTheme
  };
});
