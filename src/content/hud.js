/**
 * YT KeyControl - Isolated Shadow DOM On-Screen HUD Overlay
 */
(function (root, factory) {
  const api = factory();
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const HOST_ID = 'ytkc-hud-host';
  let hideTimer = null;
  let shadowRootRef = null;
  let pillEl = null;
  let badgeEl = null;
  let labelEl = null;
  let valueEl = null;

  const STYLES = `
    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    }
    :host([data-mounted="player"]) {
      position: absolute;
    }
    .ytkc-wrap {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      padding: 20px;
      box-sizing: border-box;
    }
    :host([data-mounted="player"]) .ytkc-wrap {
      position: absolute;
    }
    .ytkc-wrap[data-pos="top-right"] {
      justify-content: flex-end;
      align-items: flex-start;
    }
    .ytkc-wrap[data-pos="top-left"] {
      justify-content: flex-start;
      align-items: flex-start;
    }
    .ytkc-wrap[data-pos="center"] {
      justify-content: center;
      align-items: center;
    }
    .ytkc-wrap[data-pos="bottom-center"] {
      justify-content: center;
      align-items: flex-end;
      padding-bottom: 68px;
    }
    .ytkc-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 9px 14px;
      border-radius: 12px;
      background: rgba(15, 17, 23, 0.86);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      color: #f8fafc;
      font-size: 13px;
      line-height: 1.25;
      opacity: 0;
      transform: translateY(-6px) scale(0.97);
      transition: opacity 150ms ease, transform 150ms ease;
      max-width: 340px;
    }
    .ytkc-pill[data-visible="true"] {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    .ytkc-pill[data-status="error"] {
      border-color: rgba(251, 113, 133, 0.45);
      background: rgba(28, 14, 18, 0.9);
    }
    .ytkc-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #ff2e4c;
      flex-shrink: 0;
      box-shadow: 0 0 8px rgba(255, 46, 76, 0.7);
    }
    .ytkc-pill[data-status="error"] .ytkc-dot {
      background: #fbbf24;
      box-shadow: 0 0 8px rgba(251, 191, 36, 0.7);
    }
    .ytkc-label {
      color: rgba(226, 232, 240, 0.78);
      font-weight: 500;
      white-space: nowrap;
    }
    .ytkc-value {
      color: #ffffff;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ytkc-badge {
      display: none;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(251, 191, 36, 0.16);
      color: #fcd34d;
      border: 1px solid rgba(251, 191, 36, 0.3);
      flex-shrink: 0;
    }
    .ytkc-badge[data-show="true"] {
      display: inline-block;
    }
  `;

  function getTargetMountNode() {
    if (document.fullscreenElement) {
      return { node: document.fullscreenElement, mode: 'player' };
    }
    const moviePlayer = document.querySelector('#movie_player');
    if (moviePlayer && moviePlayer.offsetWidth > 0 && moviePlayer.offsetHeight > 0) {
      return { node: moviePlayer, mode: 'player' };
    }
    const shortsPlayer = document.querySelector('#shorts-player');
    if (shortsPlayer && shortsPlayer.offsetWidth > 0 && shortsPlayer.offsetHeight > 0) {
      return { node: shortsPlayer, mode: 'player' };
    }
    return { node: document.body || document.documentElement, mode: 'window' };
  }

  function ensureHost() {
    const { node, mode } = getTargetMountNode();
    if (!node) return null;

    let host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_ID;
      shadowRootRef = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = STYLES;

      const wrap = document.createElement('div');
      wrap.className = 'ytkc-wrap';
      wrap.setAttribute('data-pos', 'top-right');

      pillEl = document.createElement('div');
      pillEl.className = 'ytkc-pill';
      pillEl.setAttribute('role', 'status');
      pillEl.setAttribute('aria-live', 'polite');

      const dot = document.createElement('span');
      dot.className = 'ytkc-dot';

      labelEl = document.createElement('span');
      labelEl.className = 'ytkc-label';

      valueEl = document.createElement('span');
      valueEl.className = 'ytkc-value';

      badgeEl = document.createElement('span');
      badgeEl.className = 'ytkc-badge';
      badgeEl.textContent = 'Exp';

      pillEl.append(dot, labelEl, valueEl, badgeEl);
      wrap.appendChild(pillEl);
      shadowRootRef.append(style, wrap);
    }

    host.setAttribute('data-mounted', mode);
    if (mode === 'player') {
      host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2147483647;';
    } else {
      host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    }

    if (host.parentNode !== node) {
      node.appendChild(host);
    }

    return host;
  }

  function showHud(options) {
    const host = ensureHost();
    if (!host || !shadowRootRef || !pillEl) return;

    const wrap = shadowRootRef.querySelector('.ytkc-wrap');
    if (wrap) {
      wrap.setAttribute('data-pos', options.position || 'top-right');
    }

    const isError = Boolean(options.isError);
    pillEl.setAttribute('data-status', isError ? 'error' : 'ok');
    labelEl.textContent = options.label || '';
    labelEl.style.display = options.label ? '' : 'none';
    valueEl.textContent = options.value || '';
    badgeEl.setAttribute('data-show', options.experimental ? 'true' : 'false');

    // Trigger reflow for smooth re-entry
    pillEl.setAttribute('data-visible', 'false');
    void pillEl.offsetWidth;
    pillEl.setAttribute('data-visible', 'true');

    if (hideTimer) {
      clearTimeout(hideTimer);
    }
    const duration = Math.max(500, Math.min(5000, Number(options.durationMs) || 1400));
    hideTimer = setTimeout(() => {
      if (pillEl) {
        pillEl.setAttribute('data-visible', 'false');
      }
    }, duration);
  }

  return {
    showHud
  };
});
