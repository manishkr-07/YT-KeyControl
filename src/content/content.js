/**
 * YT KeyControl - Content Script (ISOLATED World)
 * Manages settings sync, SPA lifecycle, keyboard shortcut interception,
 * 3-mode speed/view switching, in-video quick shortcuts button, and HUD.
 */
(function () {
  'use strict';

  if (window.__YTKC_CONTENT_LOADED__) return;
  window.__YTKC_CONTENT_LOADED__ = true;

  const YTKC = window.YTKC;
  if (!YTKC) return;

  const REQ_EVENT = 'ytkc:req';
  const RES_EVENT = 'ytkc:res';

  let currentSettings = YTKC.getDefaultSettings();
  let shortcutLookup = YTKC.buildShortcutLookup(currentSettings.bindings);
  let reqCounter = 0;

  function refreshLookup() {
    shortcutLookup = YTKC.buildShortcutLookup(currentSettings.bindings);
  }

  function isShortsPage() {
    return location.pathname.startsWith('/shorts/');
  }

  function hasActiveVideo() {
    if (isShortsPage()) {
      return Boolean(document.querySelector('#shorts-player video, ytd-reel-video-renderer[is-active] video'));
    }
    if (location.pathname === '/watch') {
      return Boolean(document.querySelector('#movie_player video, video.html5-main-video'));
    }
    const miniplayer = document.querySelector('ytd-miniplayer[active]');
    if (miniplayer) {
      return Boolean(document.querySelector('#movie_player video, video.html5-main-video'));
    }
    const videos = document.querySelectorAll('video.html5-main-video');
    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && !v.paused) {
        return true;
      }
    }
    return false;
  }

  /**
   * Synchronously dispatch a command to the MAIN-world bridge so user activation
   * (needed for Fullscreen and Picture-in-Picture) is preserved.
   */
  function dispatchToBridgeSync(command, payload) {
    const id = `ytkc_${Date.now()}_${++reqCounter}`;
    let response = null;

    const onResponse = (event) => {
      const detail = event && event.detail;
      if (detail && detail.id === id) {
        response = detail.result;
      }
    };

    window.addEventListener(RES_EVENT, onResponse);
    try {
      window.dispatchEvent(new CustomEvent(REQ_EVENT, {
        detail: { id, command, payload: payload || {} }
      }));
    } finally {
      window.removeEventListener(RES_EVENT, onResponse);
    }

    return response || { ok: false, reason: 'Player bridge did not respond' };
  }

  function notifyHud(result) {
    if (!currentSettings.hud || !currentSettings.hud.enabled) return;
    if (!result) return;

    if (result.ok) {
      YTKC.showHud({
        label: result.label || '',
        value: result.value || 'Done',
        experimental: Boolean(result.experimental),
        isError: false,
        position: currentSettings.hud.position,
        durationMs: currentSettings.hud.durationMs
      });
    } else {
      YTKC.showHud({
        label: 'YT KeyControl',
        value: result.reason || 'Action unavailable',
        experimental: Boolean(result.experimental),
        isError: true,
        position: currentSettings.hud.position,
        durationMs: Math.max(1800, currentSettings.hud.durationMs)
      });
    }
  }

  async function handleCopyText(result) {
    if (!result || !result.ok || !result.copyText) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(result.copyText);
        notifyHud({ ok: true, label: 'Copied URL', value: result.value });
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch (_) {
      notifyHud({ ok: false, reason: 'Clipboard write blocked by browser permission' });
    }
  }

  function applySpeedModeIndex(nextIndex) {
    const modes = (currentSettings.speedModes && currentSettings.speedModes.modes) || [1.0, 1.5, 2.0];
    const safeIndex = ((Number(nextIndex) % 3) + 3) % 3;
    const rate = modes[safeIndex];

    const bridgeRes = dispatchToBridgeSync('setSpeed', { rate });
    if (!bridgeRes || !bridgeRes.ok) {
      notifyHud(bridgeRes);
      return bridgeRes;
    }

    currentSettings.speedModes = {
      modes: [...modes],
      activeIndex: safeIndex
    };
    YTKC.saveSettings(currentSettings).catch(() => {});

    const result = {
      ok: true,
      label: `Speed Mode ${safeIndex + 1}/3`,
      value: `${rate}x`
    };
    notifyHud(result);
    if (YTKC.refreshPlayerMenu) YTKC.refreshPlayerMenu();
    return result;
  }

  function applyQualityModeIndex(nextIndex) {
    const modes = (currentSettings.qualityModes && currentSettings.qualityModes.modes) || ['auto', 'hd720', 'hd1080'];
    const safeIndex = ((Number(nextIndex) % 3) + 3) % 3;
    const quality = modes[safeIndex];

    const bridgeRes = dispatchToBridgeSync('setQuality', { quality });
    if (!bridgeRes || !bridgeRes.ok) {
      notifyHud(bridgeRes);
      return bridgeRes;
    }

    currentSettings.qualityModes = {
      modes: [...modes],
      activeIndex: safeIndex
    };
    YTKC.saveSettings(currentSettings).catch(() => {});

    const labelText = YTKC.QUALITY_LABELS[quality] || quality;
    const result = {
      ok: true,
      label: `Quality Mode ${safeIndex + 1}/3`,
      value: labelText,
      quality
    };
    notifyHud(result);
    if (YTKC.refreshPlayerMenu) YTKC.refreshPlayerMenu();
    return result;
  }

  function runAction(actionId, payloadOverride) {
    if (actionId === 'togglePlayerMenu') {
      const menuRes = YTKC.togglePlayerMenu ? YTKC.togglePlayerMenu() : { ok: false, reason: 'Menu unavailable' };
      return menuRes;
    }

    if (actionId === 'cycleSpeedModes') {
      const currentIdx = currentSettings.speedModes ? currentSettings.speedModes.activeIndex : 0;
      return applySpeedModeIndex((currentIdx + 1) % 3);
    }

    if (actionId === 'cycleQualityModes') {
      const currentIdx = currentSettings.qualityModes ? currentSettings.qualityModes.activeIndex : 0;
      return applyQualityModeIndex((currentIdx + 1) % 3);
    }

    const action = YTKC.ACTION_MAP[actionId];
    const binding = currentSettings.bindings[actionId];
    const payload = Object.assign(
      {},
      binding && binding.params ? binding.params : {},
      action && action.qualityLevel ? { quality: action.qualityLevel } : {},
      payloadOverride || {}
    );

    const result = dispatchToBridgeSync(actionId, payload);
    if (result && result.copyText) {
      handleCopyText(result);
    } else {
      notifyHud(result);
    }
    if (YTKC.refreshPlayerMenu) YTKC.refreshPlayerMenu();
    return result;
  }

  function onKeyDown(event) {
    if (!currentSettings.enabled) return;
    if (event.isComposing || event.keyCode === 229) return;
    if (!currentSettings.enableOnShorts && isShortsPage()) return;
    if (YTKC.isEditableTarget(event)) return;

    const combo = YTKC.eventToShortcut(event);
    if (!combo) return;

    const actionId = shortcutLookup.get(combo);
    if (!actionId) return;

    if (!hasActiveVideo()) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const repeatableActions = new Set([
      'seekForward', 'seekBackward', 'volumeUp', 'volumeDown',
      'speedUp', 'speedDown', 'prevFrame', 'nextFrame'
    ]);
    if (event.repeat && !repeatableActions.has(actionId)) {
      return;
    }

    runAction(actionId);
  }

  function handleSpaNavigation() {
    if (YTKC.closePlayerMenu) YTKC.closePlayerMenu();
    YTKC.loadSettings().then((loaded) => {
      currentSettings = loaded;
      refreshLookup();
      if (YTKC.refreshPlayerMenu) YTKC.refreshPlayerMenu();
    });
  }

  // Initialize settings, overlay button, & listeners
  YTKC.loadSettings().then((loaded) => {
    currentSettings = loaded;
    refreshLookup();
    if (YTKC.initPlayerOverlay) {
      YTKC.initPlayerOverlay({
        getSettings: () => currentSettings,
        runAction: (id, payload) => runAction(id, payload),
        getState: () => {
          const res = dispatchToBridgeSync('getState', {});
          return res && res.state ? res.state : { hasVideo: false, isShorts: isShortsPage() };
        },
        setSpeedMode: (idx) => applySpeedModeIndex(idx),
        setQualityMode: (idx) => applyQualityModeIndex(idx),
        setViewMode: (mode) => {
          const res = dispatchToBridgeSync('setViewMode', { mode });
          notifyHud(res);
          return res;
        }
      });
    }
  });

  YTKC.onSettingsChanged((updated) => {
    currentSettings = updated;
    refreshLookup();
    if (YTKC.refreshPlayerMenu) YTKC.refreshPlayerMenu();
  });

  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('yt-navigate-finish', handleSpaNavigation);
  window.addEventListener('yt-page-data-updated', handleSpaNavigation);
  window.addEventListener('popstate', handleSpaNavigation);

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || !message.type) return;

      if (message.type === 'YTKC_GET_STATE') {
        const res = dispatchToBridgeSync('getState', {});
        sendResponse({
          ok: Boolean(res && res.ok),
          state: res && res.state ? res.state : { hasVideo: false, isShorts: isShortsPage() }
        });
        return;
      }

      if (message.type === 'YTKC_RUN_COMMAND') {
        if (message.command === 'setSpeedMode') {
          sendResponse(applySpeedModeIndex(message.payload ? message.payload.index : 0));
          return;
        }
        if (message.command === 'setQualityMode') {
          sendResponse(applyQualityModeIndex(message.payload ? message.payload.index : 0));
          return;
        }
        const res = message.actionId && YTKC.ACTION_MAP[message.actionId]
          ? runAction(message.actionId, message.payload)
          : (() => {
              const r = dispatchToBridgeSync(message.command, message.payload || {});
              notifyHud(r);
              return r;
            })();
        sendResponse(res);
      }
    });
  }
})();
