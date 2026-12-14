/**
 * YT KeyControl - Popup Controller
 */
(function () {
  'use strict';

  const YTKC = window.YTKC;
  if (!YTKC) return;

  const els = {
    statusText: document.getElementById('statusText'),
    themeBtn: document.getElementById('themeBtn'),
    openOptionsBtn: document.getElementById('openOptionsBtn'),
    globalToggle: document.getElementById('globalToggle'),
    conflictBanner: document.getElementById('conflictBanner'),
    conflictText: document.getElementById('conflictText'),
    fixConflictBtn: document.getElementById('fixConflictBtn'),
    playerActiveView: document.getElementById('playerActiveView'),
    playerIdleView: document.getElementById('playerIdleView'),
    videoTitle: document.getElementById('videoTitle'),
    playerStats: document.getElementById('playerStats'),
    quickSpeeds: document.getElementById('quickSpeeds'),
    quickPlayBtn: document.getElementById('quickPlayBtn'),
    quickMuteBtn: document.getElementById('quickMuteBtn'),
    popupFeedback: document.getElementById('popupFeedback'),
    openYoutubeBtn: document.getElementById('openYoutubeBtn'),
    shortcutSearch: document.getElementById('shortcutSearch'),
    activeCountPill: document.getElementById('activeCountPill'),
    shortcutList: document.getElementById('shortcutList'),
    manageBtn: document.getElementById('manageBtn'),
    speedModeShortcut: document.getElementById('speedModeShortcut'),
    popupSpeedModes: document.getElementById('popupSpeedModes'),
    qualityModeShortcut: document.getElementById('qualityModeShortcut'),
    popupQualityModes: document.getElementById('popupQualityModes')
  };

  let settings = YTKC.getDefaultSettings();
  let activeYouTubeTabId = null;
  let playerState = null;

  function openOptions() {
    if (chrome.runtime && chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('src/options/options.html'));
    }
  }

  function renderHeaderStatus() {
    els.globalToggle.checked = settings.enabled;
    if (!settings.enabled) {
      els.statusText.textContent = 'Paused globally';
    } else if (activeYouTubeTabId && playerState && playerState.hasVideo) {
      els.statusText.textContent = playerState.isShorts ? 'Active on YouTube Shorts' : 'Active on YouTube';
    } else {
      els.statusText.textContent = 'Ready for YouTube';
    }
  }

  function renderConflicts() {
    const analysis = YTKC.analyzeConflicts(settings.bindings);
    if (analysis.duplicateCount > 0) {
      els.conflictBanner.classList.remove('hidden');
      els.conflictText.textContent = `${analysis.duplicateCount} duplicate shortcut conflict${analysis.duplicateCount > 1 ? 's' : ''} found`;
    } else {
      els.conflictBanner.classList.add('hidden');
    }
  }

  function showFeedback(text, isError) {
    if (!text) {
      els.popupFeedback.classList.add('hidden');
      return;
    }
    els.popupFeedback.textContent = text;
    els.popupFeedback.classList.toggle('is-error', Boolean(isError));
    els.popupFeedback.classList.remove('hidden');
  }

  function renderPlayerCard() {
    if (!activeYouTubeTabId || !playerState || !playerState.hasVideo) {
      els.playerActiveView.classList.add('hidden');
      els.playerIdleView.classList.remove('hidden');
      return;
    }

    els.playerIdleView.classList.add('hidden');
    els.playerActiveView.classList.remove('hidden');

    els.videoTitle.textContent = playerState.title || 'YouTube Video';

    // Stats chips
    els.playerStats.textContent = '';
    const chips = [
      `${playerState.speed || 1}x Speed`,
      playerState.muted ? 'Muted' : `Vol ${playerState.volume ?? 100}%`,
      playerState.qualityLabel ? `Quality ${playerState.qualityLabel}` : null,
      playerState.captionsAvailable ? (playerState.captionsOn ? 'CC On' : 'CC Off') : 'No CC'
    ].filter(Boolean);

    chips.forEach((text) => {
      const chip = document.createElement('span');
      chip.className = 'stat-chip';
      chip.textContent = text;
      els.playerStats.appendChild(chip);
    });

    // Quick speed pills using user's configured presets + 1.0x
    const p1 = settings.bindings.speedPreset1?.params?.rate ?? 1.25;
    const p2 = settings.bindings.speedPreset2?.params?.rate ?? 1.5;
    const p3 = settings.bindings.speedPreset3?.params?.rate ?? 2.0;
    const rates = Array.from(new Set([1, p1, p2, p3])).slice(0, 4);

    els.quickSpeeds.textContent = '';
    rates.forEach((rate) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'speed-pill' + (Math.abs((playerState.speed || 1) - rate) < 0.01 ? ' active' : '');
      btn.textContent = `${rate}x`;
      btn.addEventListener('click', () => triggerRemoteCommand('setSpeed', { rate }));
      els.quickSpeeds.appendChild(btn);
    });

    els.quickPlayBtn.textContent = playerState.paused ? 'Play' : 'Pause';
    els.quickMuteBtn.textContent = playerState.muted ? 'Unmute' : 'Mute';
  }

  function renderSpeedModeSwitch() {
    const binding = settings.bindings.cycleSpeedModes;
    YTKC.renderKeycaps(
      els.speedModeShortcut,
      binding && binding.enabled ? binding.shortcut : ''
    );

    const modes = (settings.speedModes && settings.speedModes.modes) || [1.0, 1.5, 2.0];
    const activeIdx = settings.speedModes ? settings.speedModes.activeIndex : 0;

    els.popupSpeedModes.textContent = '';
    modes.forEach((rate, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-pill-btn' + (idx === activeIdx ? ' active' : '');

      const rateSpan = document.createElement('span');
      rateSpan.textContent = `${rate}x`;

      const subSpan = document.createElement('span');
      subSpan.className = 'mode-pill-sub';
      subSpan.textContent = idx === activeIdx ? 'Enabled' : `Mode ${idx + 1}`;

      btn.append(rateSpan, subSpan);
      btn.addEventListener('click', async () => {
        settings.speedModes.activeIndex = idx;
        settings = await YTKC.saveSettings(settings);
        renderSpeedModeSwitch();
        if (activeYouTubeTabId && playerState && playerState.hasVideo) {
          triggerRemoteCommand('setSpeedMode', { index: idx });
        }
      });
      els.popupSpeedModes.appendChild(btn);
    });
  }

  function renderQualityModeSwitch() {
    const binding = settings.bindings.cycleQualityModes;
    YTKC.renderKeycaps(
      els.qualityModeShortcut,
      binding && binding.enabled ? binding.shortcut : ''
    );

    const modes = (settings.qualityModes && settings.qualityModes.modes) || ['auto', 'hd720', 'hd1080'];
    const activeIdx = settings.qualityModes ? settings.qualityModes.activeIndex : 0;

    els.popupQualityModes.textContent = '';
    modes.forEach((level, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-pill-btn' + (idx === activeIdx ? ' active' : '');

      const rateSpan = document.createElement('span');
      rateSpan.textContent = YTKC.QUALITY_LABELS[level] || level;

      const subSpan = document.createElement('span');
      subSpan.className = 'mode-pill-sub';
      subSpan.textContent = idx === activeIdx ? 'Enabled' : `Mode ${idx + 1}`;

      btn.append(rateSpan, subSpan);
      btn.addEventListener('click', async () => {
        settings.qualityModes.activeIndex = idx;
        settings = await YTKC.saveSettings(settings);
        renderQualityModeSwitch();
        if (activeYouTubeTabId && playerState && playerState.hasVideo) {
          triggerRemoteCommand('setQualityMode', { index: idx });
        }
      });
      els.popupQualityModes.appendChild(btn);
    });
  }

  function renderShortcutList() {
    const query = (els.shortcutSearch.value || '').trim().toLowerCase();
    els.shortcutList.textContent = '';

    const activeActions = YTKC.ACTIONS.filter((action) => {
      const binding = settings.bindings[action.id];
      if (!binding || !binding.enabled || !binding.shortcut) return false;
      if (!query) return true;
      const formatted = YTKC.formatShortcut(binding.shortcut).toLowerCase();
      return (
        action.label.toLowerCase().includes(query) ||
        formatted.includes(query) ||
        action.category.toLowerCase().includes(query)
      );
    });

    els.activeCountPill.textContent = String(activeActions.length);

    if (activeActions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-list';
      empty.textContent = query ? 'No matching active shortcuts.' : 'No shortcuts enabled.';
      els.shortcutList.appendChild(empty);
      return;
    }

    const canTrigger = Boolean(activeYouTubeTabId && playerState && playerState.hasVideo);

    activeActions.forEach((action) => {
      const binding = settings.bindings[action.id];
      const row = document.createElement('div');
      row.className = 'shortcut-item' + (canTrigger ? ' clickable' : '');
      if (canTrigger) {
        row.title = `Click to run "${action.label}"`;
        row.addEventListener('click', () => triggerRemoteAction(action.id));
      }

      const info = document.createElement('div');
      info.className = 'shortcut-item-info';

      const label = document.createElement('span');
      label.className = 'shortcut-item-label';
      let labelText = action.label;
      if (action.param && binding.params && binding.params[action.param.key] !== undefined) {
        labelText += ` (${binding.params[action.param.key]}${action.param.unit})`;
      }
      label.textContent = labelText;
      info.appendChild(label);

      if (action.experimental) {
        const badge = document.createElement('span');
        badge.className = 'badge badge-exp';
        badge.textContent = 'Exp';
        info.appendChild(badge);
      }

      const keyContainer = document.createElement('div');
      YTKC.renderKeycaps(keyContainer, binding.shortcut);

      row.append(info, keyContainer);
      els.shortcutList.appendChild(row);
    });
  }

  function queryActiveTabState() {
    if (!chrome.tabs) return Promise.resolve();
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id || !tab.url || !tab.url.startsWith('https://www.youtube.com/')) {
          activeYouTubeTabId = null;
          playerState = null;
          resolve();
          return;
        }

        activeYouTubeTabId = tab.id;
        chrome.tabs.sendMessage(tab.id, { type: 'YTKC_GET_STATE' }, (resp) => {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            playerState = null;
          } else {
            playerState = resp.state;
          }
          resolve();
        });
      });
    });
  }

  function triggerRemoteAction(actionId) {
    if (!activeYouTubeTabId) return;
    chrome.tabs.sendMessage(
      activeYouTubeTabId,
      { type: 'YTKC_RUN_COMMAND', actionId },
      async (resp) => {
        if (chrome.runtime.lastError) {
          showFeedback('Could not reach YouTube tab. Try reloading the page.', true);
          return;
        }
        if (resp && !resp.ok) {
          showFeedback(resp.reason || 'Action unavailable', true);
        } else if (resp) {
          showFeedback(`${resp.label ? resp.label + ': ' : ''}${resp.value || 'Done'}`, false);
        }
        await queryActiveTabState();
        renderHeaderStatus();
        renderPlayerCard();
      }
    );
  }

  function triggerRemoteCommand(command, payload) {
    if (!activeYouTubeTabId) return;
    chrome.tabs.sendMessage(
      activeYouTubeTabId,
      { type: 'YTKC_RUN_COMMAND', command, payload },
      async (resp) => {
        if (chrome.runtime.lastError) {
          showFeedback('Could not reach YouTube tab. Try reloading the page.', true);
          return;
        }
        if (resp && !resp.ok) {
          showFeedback(resp.reason || 'Action unavailable', true);
        } else {
          showFeedback('', false);
        }
        await queryActiveTabState();
        renderHeaderStatus();
        renderPlayerCard();
      }
    );
  }

  async function init() {
    settings = await YTKC.loadSettings();
    YTKC.applyTheme(settings.theme);

    await queryActiveTabState();
    renderHeaderStatus();
    renderConflicts();
    renderPlayerCard();
    renderSpeedModeSwitch();
    renderQualityModeSwitch();
    renderShortcutList();

    YTKC.watchSystemTheme(() => settings.theme);

    YTKC.onSettingsChanged((updated) => {
      settings = updated;
      YTKC.applyTheme(settings.theme);
      renderHeaderStatus();
      renderConflicts();
      renderPlayerCard();
      renderSpeedModeSwitch();
      renderQualityModeSwitch();
      renderShortcutList();
    });
  }

  // Event listeners
  els.globalToggle.addEventListener('change', async () => {
    settings.enabled = els.globalToggle.checked;
    settings = await YTKC.saveSettings(settings);
    renderHeaderStatus();
  });

  els.themeBtn.addEventListener('click', async () => {
    const currentResolved = YTKC.resolveTheme(settings.theme);
    settings.theme = currentResolved === 'dark' ? 'light' : 'dark';
    YTKC.applyTheme(settings.theme);
    settings = await YTKC.saveSettings(settings);
  });

  els.openOptionsBtn.addEventListener('click', openOptions);
  els.manageBtn.addEventListener('click', openOptions);
  els.fixConflictBtn.addEventListener('click', openOptions);

  els.openYoutubeBtn.addEventListener('click', () => {
    if (chrome.tabs) {
      chrome.tabs.create({ url: 'https://www.youtube.com/' });
    } else {
      window.open('https://www.youtube.com/', '_blank');
    }
  });

  els.quickPlayBtn.addEventListener('click', () => triggerRemoteAction('playPause'));
  els.quickMuteBtn.addEventListener('click', () => triggerRemoteAction('toggleMute'));
  els.shortcutSearch.addEventListener('input', renderShortcutList);

  init();
})();
