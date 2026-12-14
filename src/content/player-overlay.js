/**
 * YT KeyControl - In-Video Player Button & Functional Quick Shortcuts Panel
 * Injects one clean control button on every YouTube video (Watch & Shorts)
 * that opens a live, clickable Shadow DOM quick shortcuts & 3-mode switch menu.
 */
(function (root, factory) {
  const deps = root.YTKC || {};
  const api = factory(deps);
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (YTKC) {
  'use strict';

  const BTN_ATTR = 'data-ytkc-player-btn';
  const POPOVER_HOST_ID = 'ytkc-player-menu-host';

  let isMenuOpen = false;
  let hostEl = null;
  let shadowRef = null;
  let panelEl = null;
  let feedbackEl = null;
  let lastFeedback = null; // { text, isError }
  let feedbackTimer = null;
  let getSettingsFn = () => YTKC.getDefaultSettings();
  let runActionFn = () => ({ ok: false });
  let getStateFn = () => ({ hasVideo: false });
  let setSpeedModeFn = () => ({ ok: false });
  let setQualityModeFn = () => ({ ok: false });
  let setViewModeFn = () => ({ ok: false });
  let observer = null;
  let syncRaf = null;
  let outsideListenerAttached = false;

  const STYLES = `
    :host {
      all: initial;
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 2147483646;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    }
    .ytkc-backdrop {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: transparent;
    }
    .ytkc-panel {
      position: absolute;
      right: 16px;
      bottom: 62px;
      width: 372px;
      max-width: calc(100% - 32px);
      max-height: calc(100% - 84px);
      display: flex;
      flex-direction: column;
      background: rgba(15, 18, 26, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
      color: #f1f5f9;
      pointer-events: auto;
      overflow: hidden;
      animation: popIn 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @keyframes popIn {
      from { opacity: 0; transform: translateY(8px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .ytkc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.03);
    }
    .ytkc-brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 700;
    }
    .ytkc-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ff2e4c;
      box-shadow: 0 0 8px rgba(255, 46, 76, 0.7);
    }
    .ytkc-head-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ytkc-icon-btn {
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .ytkc-icon-btn:hover {
      background: rgba(255, 255, 255, 0.14);
    }
    .ytkc-body {
      padding: 12px 14px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ytkc-section-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #94a3b8;
      margin-bottom: 6px;
    }
    .ytkc-mode-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      padding: 4px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ytkc-mode-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 6px 8px;
      border-radius: 7px;
      border: 1px solid transparent;
      background: transparent;
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 140ms ease;
    }
    .ytkc-mode-btn:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .ytkc-mode-btn.active {
      background: rgba(255, 46, 76, 0.2);
      border-color: #ff2e4c;
      color: #ffffff;
    }
    .ytkc-mode-sub {
      font-size: 10px;
      font-weight: 500;
      color: #94a3b8;
    }
    .ytkc-mode-btn.active .ytkc-mode-sub {
      color: #fda4af;
    }
    .ytkc-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .ytkc-action-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.04);
      color: #f8fafc;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .ytkc-action-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.11);
      border-color: rgba(255, 255, 255, 0.22);
    }
    .ytkc-action-btn.is-on {
      border-color: rgba(255, 46, 76, 0.6);
      background: rgba(255, 46, 76, 0.14);
    }
    .ytkc-action-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .ytkc-kbd {
      font-family: "JetBrains Mono", Consolas, monospace;
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 5px;
      background: #1e2433;
      border: 1px solid #354057;
      color: #e2e8f0;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .ytkc-quality-step-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 6px;
    }
    .ytkc-quality-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
    }
    .ytkc-q-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.04);
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
    }
    .ytkc-q-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.12);
    }
    .ytkc-q-btn.active {
      border-color: #ff2e4c;
      background: rgba(255, 46, 76, 0.2);
      color: #ffffff;
    }
    .ytkc-q-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .ytkc-q-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(255, 46, 76, 0.2);
      color: #fda4af;
    }
    .ytkc-feedback {
      font-size: 11.5px;
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.06);
      color: #cbd5e1;
      display: none;
    }
    .ytkc-feedback.show {
      display: block;
    }
    .ytkc-feedback.is-error {
      background: rgba(245, 158, 11, 0.16);
      color: #fcd34d;
    }
  `;

  function isShortsPage() {
    return location.pathname.startsWith('/shorts/');
  }

  function getPlayerContainer() {
    if (document.fullscreenElement) return document.fullscreenElement;
    if (isShortsPage()) {
      return document.querySelector('#shorts-player') || document.querySelector('ytd-reel-video-renderer[is-active]');
    }
    return document.querySelector('#movie_player');
  }

  function createButtonIconSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '3');
    rect.setAttribute('y', '4');
    rect.setAttribute('width', '18');
    rect.setAttribute('height', '16');
    rect.setAttribute('rx', '4');
    rect.setAttribute('stroke', 'currentColor');
    rect.setAttribute('stroke-width', '2');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M10 8.5L16 12L10 15.5V8.5Z');
    path.setAttribute('fill', '#ff2e4c');

    svg.append(rect, path);
    return svg;
  }

  function ensurePlayerButton() {
    const settings = getSettingsFn();
    const existingBtns = document.querySelectorAll(`[${BTN_ATTR}="true"]`);

    if (!settings.enabled || !settings.showPlayerButton) {
      existingBtns.forEach((b) => b.remove());
      closeMenu();
      return;
    }

    if (isShortsPage()) {
      const container = document.querySelector('#shorts-player') || document.querySelector('ytd-reel-video-renderer[is-active]');
      if (!container) return;
      if (container.querySelector(`[${BTN_ATTR}="true"]`)) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute(BTN_ATTR, 'true');
      btn.title = `YT KeyControl Shortcuts (${shortcutLabel('togglePlayerMenu')})`;
      btn.setAttribute('aria-label', 'YT KeyControl Shortcuts');
      btn.style.cssText = [
        'position:absolute',
        'top:14px',
        'right:14px',
        'z-index:2000',
        'width:36px',
        'height:36px',
        'border-radius:10px',
        'border:1px solid rgba(255,255,255,0.22)',
        'background:rgba(15,18,26,0.78)',
        'color:#fff',
        'display:inline-flex',
        'align-items:center',
        'justify-content:center',
        'cursor:pointer'
      ].join(';');
      btn.appendChild(createButtonIconSvg());
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleMenu();
      });
      container.appendChild(btn);
      return;
    }

    const rightControls = document.querySelector('#movie_player .ytp-right-controls');
    if (!rightControls) return;
    if (rightControls.querySelector(`[${BTN_ATTR}="true"]`)) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytp-button ytkc-player-btn';
    btn.setAttribute(BTN_ATTR, 'true');
    btn.title = `YT KeyControl Shortcuts (${shortcutLabel('togglePlayerMenu')})`;
    btn.setAttribute('aria-label', 'YT KeyControl Shortcuts');
    btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;vertical-align:top;';
    btn.appendChild(createButtonIconSvg());
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleMenu();
    });

    const settingsBtn = rightControls.querySelector('.ytp-settings-button');
    if (settingsBtn && settingsBtn.parentNode === rightControls) {
      rightControls.insertBefore(btn, settingsBtn);
    } else {
      rightControls.appendChild(btn);
    }
  }

  function shortcutLabel(actionId) {
    const settings = getSettingsFn();
    const binding = settings.bindings && settings.bindings[actionId];
    if (!binding || !binding.enabled || !binding.shortcut) return '—';
    return YTKC.formatShortcut(binding.shortcut);
  }

  function showMenuFeedback(text, isError) {
    lastFeedback = text ? { text, isError: Boolean(isError) } : null;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (lastFeedback) {
      feedbackTimer = setTimeout(() => {
        lastFeedback = null;
        if (feedbackEl) feedbackEl.classList.remove('show');
      }, 2400);
    }
    if (!feedbackEl) return;
    if (!lastFeedback) {
      feedbackEl.classList.remove('show');
      return;
    }
    feedbackEl.textContent = lastFeedback.text;
    feedbackEl.classList.toggle('is-error', lastFeedback.isError);
    feedbackEl.classList.add('show');
  }

  function renderMenuContents() {
    if (!panelEl) return;
    const prevBody = panelEl.querySelector('.ytkc-body');
    const prevScrollTop = prevBody ? prevBody.scrollTop : 0;

    const settings = getSettingsFn();
    const state = getStateFn() || { hasVideo: false };
    panelEl.textContent = '';

    // Header
    const head = document.createElement('div');
    head.className = 'ytkc-head';

    const brand = document.createElement('div');
    brand.className = 'ytkc-brand';
    const dot = document.createElement('span');
    dot.className = 'ytkc-dot';
    const title = document.createElement('span');
    title.textContent = state.hasVideo
      ? `YT KeyControl · ${state.speed || 1}x`
      : 'YT KeyControl';
    brand.append(dot, title);

    const headRight = document.createElement('div');
    headRight.className = 'ytkc-head-right';

    const gearBtn = document.createElement('button');
    gearBtn.type = 'button';
    gearBtn.className = 'ytkc-icon-btn';
    gearBtn.textContent = 'Settings';
    gearBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'YTKC_OPEN_OPTIONS' }, () => {});
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ytkc-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close menu');
    closeBtn.addEventListener('click', closeMenu);

    headRight.append(gearBtn, closeBtn);
    head.append(brand, headRight);

    // Body
    const body = document.createElement('div');
    body.className = 'ytkc-body';

    // 1. 3-Mode Speed Switch
    const speedSec = document.createElement('div');
    const speedHeader = document.createElement('div');
    speedHeader.className = 'ytkc-section-label';
    const speedTitle = document.createElement('span');
    speedTitle.textContent = '3-Mode Speed Switch';
    const speedKey = document.createElement('span');
    speedKey.className = 'ytkc-kbd';
    speedKey.textContent = shortcutLabel('cycleSpeedModes');
    speedHeader.append(speedTitle, speedKey);

    const speedBar = document.createElement('div');
    speedBar.className = 'ytkc-mode-bar';
    const modes = (settings.speedModes && settings.speedModes.modes) || [1.0, 1.5, 2.0];
    const activeIdx = settings.speedModes ? settings.speedModes.activeIndex : 0;

    modes.forEach((rate, idx) => {
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = 'ytkc-mode-btn' + (idx === activeIdx ? ' active' : '');
      const valSpan = document.createElement('span');
      valSpan.textContent = `${rate}x`;
      const subSpan = document.createElement('span');
      subSpan.className = 'ytkc-mode-sub';
      subSpan.textContent = idx === activeIdx ? 'Enabled' : `Mode ${idx + 1}`;
      mBtn.append(valSpan, subSpan);
      mBtn.addEventListener('click', () => {
        const res = setSpeedModeFn(idx);
        renderMenuContents();
        if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
        else if (res) showMenuFeedback(`${res.label}: ${res.value}`, false);
      });
      speedBar.appendChild(mBtn);
    });
    speedSec.append(speedHeader, speedBar);
    body.appendChild(speedSec);

    // 2. 3-Mode View Switch (Watch pages)
    if (!state.isShorts) {
      const viewSec = document.createElement('div');
      const viewHeader = document.createElement('div');
      viewHeader.className = 'ytkc-section-label';
      const viewTitle = document.createElement('span');
      viewTitle.textContent = '3-Mode View Switch';
      const viewKey = document.createElement('span');
      viewKey.className = 'ytkc-kbd';
      viewKey.textContent = shortcutLabel('cycleViewModes');
      viewHeader.append(viewTitle, viewKey);

      const viewBar = document.createElement('div');
      viewBar.className = 'ytkc-mode-bar';
      const curView = state.viewMode || 'default';
      [
        { id: 'default', label: 'Default' },
        { id: 'theater', label: 'Theater' },
        { id: 'fullscreen', label: 'Fullscreen' }
      ].forEach((vm) => {
        const vBtn = document.createElement('button');
        vBtn.type = 'button';
        vBtn.className = 'ytkc-mode-btn' + (curView === vm.id ? ' active' : '');
        const lSpan = document.createElement('span');
        lSpan.textContent = vm.label;
        const sSpan = document.createElement('span');
        sSpan.className = 'ytkc-mode-sub';
        sSpan.textContent = curView === vm.id ? 'Enabled' : 'Switch';
        vBtn.append(lSpan, sSpan);
        vBtn.addEventListener('click', () => {
          const res = setViewModeFn(vm.id);
          setTimeout(renderMenuContents, 100);
          if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
          else if (res) showMenuFeedback(`${res.label}: ${res.value}`, false);
        });
        viewBar.appendChild(vBtn);
      });
      viewSec.append(viewHeader, viewBar);
      body.appendChild(viewSec);
    }

    // 3. Important Shortcuts Grid (All clickable!)
    const gridSec = document.createElement('div');
    const gridHead = document.createElement('div');
    gridHead.className = 'ytkc-section-label';
    gridHead.textContent = 'Important Shortcuts (Click to Run)';

    const grid = document.createElement('div');
    grid.className = 'ytkc-grid';

    const seekSec = settings.bindings.seekForward?.params?.seconds ?? 10;
    const backSec = settings.bindings.seekBackward?.params?.seconds ?? 10;
    const importantItems = [
      { id: 'playPause', label: state.paused ? 'Play' : 'Pause', active: !state.paused },
      { id: 'toggleMute', label: state.muted ? 'Unmute' : 'Mute', active: state.muted },
      { id: 'seekBackward', label: `Rewind ${backSec}s` },
      { id: 'seekForward', label: `Forward ${seekSec}s` },
      { id: 'speedDown', label: 'Speed -' },
      { id: 'speedUp', label: 'Speed +' },
      {
        id: 'toggleCaptions',
        label: state.captionsAvailable ? (state.captionsOn ? 'Captions On' : 'Captions Off') : 'No Captions',
        active: Boolean(state.captionsOn),
        disabled: state.hasVideo && !state.captionsAvailable
      },
      { id: 'togglePip', label: 'Picture-in-Pic' },
      { id: 'toggleLoop', label: state.loop ? 'Loop On' : 'Loop Off', active: Boolean(state.loop) },
      { id: 'copyTimestampUrl', label: 'Copy Time URL' }
    ];

    importantItems.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ytkc-action-btn' + (item.active ? ' is-on' : '');
      btn.disabled = Boolean(item.disabled);

      const lbl = document.createElement('span');
      lbl.textContent = item.label;
      const kbd = document.createElement('span');
      kbd.className = 'ytkc-kbd';
      kbd.textContent = shortcutLabel(item.id);

      btn.append(lbl, kbd);
      btn.addEventListener('click', () => {
        const res = runActionFn(item.id);
        if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
        else if (res) showMenuFeedback(`${res.label ? res.label + ': ' : ''}${res.value || 'Done'}`, false);
        renderMenuContents();
      });
      grid.appendChild(btn);
    });

    gridSec.append(gridHead, grid);
    body.appendChild(gridSec);

    // 4. Video Quality (3-Mode Switch + Step Up/Down + Auto, 360p, 720p, 1080p, 2K, 4K)
    if (!state.isShorts) {
      const qSec = document.createElement('div');
      const qHead = document.createElement('div');
      qHead.className = 'ytkc-section-label';
      const qTitle = document.createElement('span');
      qTitle.textContent = `3-Mode Quality · ${state.qualityLabel || 'Auto'}`;
      const qModeKey = document.createElement('span');
      qModeKey.className = 'ytkc-kbd';
      qModeKey.textContent = shortcutLabel('cycleQualityModes');
      qHead.append(qTitle, qModeKey);

      const qModeBar = document.createElement('div');
      qModeBar.className = 'ytkc-mode-bar';
      qModeBar.style.marginBottom = '6px';
      const qModes = (settings.qualityModes && settings.qualityModes.modes) || ['auto', 'hd720', 'hd1080'];
      const qActiveIdx = settings.qualityModes ? settings.qualityModes.activeIndex : 0;
      qModes.forEach((level, idx) => {
        const qmBtn = document.createElement('button');
        qmBtn.type = 'button';
        qmBtn.className = 'ytkc-mode-btn' + (idx === qActiveIdx ? ' active' : '');
        const valSpan = document.createElement('span');
        valSpan.textContent = (YTKC.QUALITY_LABELS && YTKC.QUALITY_LABELS[level]) || level;
        const subSpan = document.createElement('span');
        subSpan.className = 'ytkc-mode-sub';
        subSpan.textContent = idx === qActiveIdx ? 'Enabled' : `Mode ${idx + 1}`;
        qmBtn.append(valSpan, subSpan);
        qmBtn.addEventListener('click', () => {
          const res = setQualityModeFn(idx);
          if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
          else if (res) showMenuFeedback(`${res.label}: ${res.value}`, false);
          renderMenuContents();
        });
        qModeBar.appendChild(qmBtn);
      });

      const stepRow = document.createElement('div');
      stepRow.className = 'ytkc-quality-step-row';
      [
        { id: 'qualityDown', label: 'Quality -1 Step' },
        { id: 'qualityUp', label: 'Quality +1 Step' }
      ].forEach((stepItem) => {
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'ytkc-action-btn';
        const lbl = document.createElement('span');
        lbl.textContent = stepItem.label;
        const kbd = document.createElement('span');
        kbd.className = 'ytkc-kbd';
        kbd.textContent = shortcutLabel(stepItem.id);
        sBtn.append(lbl, kbd);
        sBtn.addEventListener('click', () => {
          const res = runActionFn(stepItem.id);
          if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
          else if (res) showMenuFeedback(`${res.label}: ${res.value}`, false);
          renderMenuContents();
        });
        stepRow.appendChild(sBtn);
      });

      const qRow = document.createElement('div');
      qRow.className = 'ytkc-quality-row';
      const avail = Array.isArray(state.availableQualities) ? state.availableQualities : [];

      [
        { id: 'qualityAuto', level: 'auto', text: 'Auto' },
        { id: 'quality360', level: 'medium', text: '360p' },
        { id: 'quality720', level: 'hd720', text: '720p' },
        { id: 'quality1080', level: 'hd1080', text: '1080p' },
        { id: 'quality1440', level: 'hd1440', text: '2K' },
        { id: 'quality2160', level: 'hd2160', text: '4K' }
      ].forEach((q) => {
        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        const isCurrent = state.quality === q.level;
        const isUnavailable = q.level !== 'auto' && avail.length > 0 && !avail.includes(q.level);
        qBtn.className = 'ytkc-q-btn' + (isCurrent ? ' active' : '');
        qBtn.disabled = isUnavailable;
        qBtn.title = isUnavailable
          ? `${q.text} unavailable on this video`
          : `${q.text} (${shortcutLabel(q.id)})`;

        const qText = document.createElement('span');
        qText.textContent = q.text;
        const qKbd = document.createElement('span');
        qKbd.className = 'ytkc-kbd';
        qKbd.textContent = shortcutLabel(q.id).replace('Shift + ', '⇧');
        qBtn.append(qText, qKbd);

        qBtn.addEventListener('click', () => {
          const res = runActionFn(q.id);
          if (res && !res.ok) showMenuFeedback(res.reason || 'Unavailable', true);
          else if (res) showMenuFeedback(`${res.label}: ${res.value}`, false);
          renderMenuContents();
        });
        qRow.appendChild(qBtn);
      });

      qSec.append(qHead, qModeBar, stepRow, qRow);
      body.appendChild(qSec);
    }

    feedbackEl = document.createElement('div');
    feedbackEl.className = 'ytkc-feedback';
    if (lastFeedback) {
      feedbackEl.textContent = lastFeedback.text;
      feedbackEl.classList.toggle('is-error', lastFeedback.isError);
      feedbackEl.classList.add('show');
    }
    body.appendChild(feedbackEl);

    panelEl.append(head, body);
    body.scrollTop = prevScrollTop;
  }

  function onDocumentPointerDown(event) {
    if (!isMenuOpen) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    for (const node of path) {
      if (!node || node === document || node === window) continue;
      if (node === hostEl) return;
      if (node.getAttribute && node.getAttribute(BTN_ATTR) === 'true') return;
    }
    closeMenu();
  }

  function attachOutsideListener() {
    if (outsideListenerAttached) return;
    document.addEventListener('pointerdown', onDocumentPointerDown, { capture: true });
    outsideListenerAttached = true;
  }

  function detachOutsideListener() {
    if (!outsideListenerAttached) return;
    document.removeEventListener('pointerdown', onDocumentPointerDown, { capture: true });
    outsideListenerAttached = false;
  }

  function openMenu() {
    const container = getPlayerContainer();
    if (!container) return false;

    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = POPOVER_HOST_ID;
      shadowRef = hostEl.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = STYLES;

      const backdrop = document.createElement('div');
      backdrop.className = 'ytkc-backdrop';

      panelEl = document.createElement('div');
      panelEl.className = 'ytkc-panel';
      panelEl.addEventListener('click', (e) => e.stopPropagation());
      panelEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          closeMenu();
        }
      });

      backdrop.appendChild(panelEl);
      shadowRef.append(style, backdrop);
    }

    if (hostEl.parentNode !== container) {
      container.appendChild(hostEl);
    }

    isMenuOpen = true;
    attachOutsideListener();
    renderMenuContents();
    return true;
  }

  function closeMenu() {
    isMenuOpen = false;
    detachOutsideListener();
    if (hostEl && hostEl.parentNode) {
      hostEl.parentNode.removeChild(hostEl);
    }
  }

  function toggleMenu() {
    if (isMenuOpen) {
      closeMenu();
      return { ok: true, label: 'Quick Menu', value: 'Closed' };
    }
    const opened = openMenu();
    return opened
      ? { ok: true, label: 'Quick Menu', value: 'Opened' }
      : { ok: false, reason: 'No active YouTube video found' };
  }

  function scheduleButtonSync() {
    if (syncRaf) return;
    syncRaf = requestAnimationFrame(() => {
      syncRaf = null;
      ensurePlayerButton();
      if (isMenuOpen) renderMenuContents();
    });
  }

  function initPlayerOverlay(hooks) {
    getSettingsFn = hooks.getSettings;
    runActionFn = hooks.runAction;
    getStateFn = hooks.getState;
    setSpeedModeFn = hooks.setSpeedMode;
    setQualityModeFn = hooks.setQualityMode || (() => ({ ok: false }));
    setViewModeFn = hooks.setViewMode;

    ensurePlayerButton();

    if (!observer && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        scheduleButtonSync();
      });
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  }

  return {
    initPlayerOverlay,
    ensurePlayerButton,
    togglePlayerMenu: toggleMenu,
    closePlayerMenu: closeMenu,
    refreshPlayerMenu: () => {
      ensurePlayerButton();
      if (isMenuOpen) renderMenuContents();
    }
  };
});
