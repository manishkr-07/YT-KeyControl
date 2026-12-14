/**
 * YT KeyControl - Storage, Schema Validation, & Preferences Management
 */
(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? Object.assign({}, require('./actions.js'), require('./shortcuts.js'))
    : root.YTKC;
  const api = factory(deps);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (deps) {
  'use strict';

  const STORAGE_KEY = 'ytkc_settings_v1';
  const SCHEMA_VERSION = 2;
  const VALID_THEMES = new Set(['system', 'light', 'dark']);
  const VALID_HUD_POSITIONS = new Set(['top-left', 'top-right', 'center', 'bottom-center']);

  function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    const clamped = Math.min(max, Math.max(min, num));
    return Math.round(clamped * 100) / 100;
  }

  function buildDefaultBindings() {
    const bindings = {};
    for (const action of deps.ACTIONS) {
      bindings[action.id] = {
        shortcut: action.defaultShortcut,
        enabled: true
      };
      if (action.param) {
        bindings[action.id].params = {
          [action.param.key]: action.param.default
        };
      }
    }
    return bindings;
  }

  const VALID_QUALITY_MODES = new Set(['auto', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160']);

  function getDefaultSettings() {
    return {
      schemaVersion: SCHEMA_VERSION,
      enabled: true,
      theme: 'system',
      enableOnShorts: true,
      showPlayerButton: true,
      speedModes: {
        modes: [1.0, 1.5, 2.0],
        activeIndex: 0
      },
      qualityModes: {
        modes: ['auto', 'hd720', 'hd1080'],
        activeIndex: 0
      },
      hud: {
        enabled: true,
        position: 'top-right',
        durationMs: 1400
      },
      bindings: buildDefaultBindings()
    };
  }

  function mergeWithDefaults(raw) {
    const defaults = getDefaultSettings();
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }

    const rawModes = raw.speedModes && Array.isArray(raw.speedModes.modes)
      ? raw.speedModes.modes
      : defaults.speedModes.modes;
    const modes = [0, 1, 2].map((i) =>
      clampNumber(rawModes[i], 0.25, 4.0, defaults.speedModes.modes[i])
    );
    const rawIdx = raw.speedModes ? Number(raw.speedModes.activeIndex) : 0;
    const activeIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 2 ? rawIdx : 0;

    const rawQModes = raw.qualityModes && Array.isArray(raw.qualityModes.modes)
      ? raw.qualityModes.modes
      : defaults.qualityModes.modes;
    const qModes = [0, 1, 2].map((i) =>
      VALID_QUALITY_MODES.has(rawQModes[i]) ? rawQModes[i] : defaults.qualityModes.modes[i]
    );
    const rawQIdx = raw.qualityModes ? Number(raw.qualityModes.activeIndex) : 0;
    const qActiveIndex = Number.isInteger(rawQIdx) && rawQIdx >= 0 && rawQIdx <= 2 ? rawQIdx : 0;

    const merged = {
      schemaVersion: SCHEMA_VERSION,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
      theme: VALID_THEMES.has(raw.theme) ? raw.theme : defaults.theme,
      enableOnShorts: typeof raw.enableOnShorts === 'boolean' ? raw.enableOnShorts : defaults.enableOnShorts,
      showPlayerButton: typeof raw.showPlayerButton === 'boolean' ? raw.showPlayerButton : defaults.showPlayerButton,
      speedModes: {
        modes,
        activeIndex
      },
      qualityModes: {
        modes: qModes,
        activeIndex: qActiveIndex
      },
      hud: {
        enabled: raw.hud && typeof raw.hud.enabled === 'boolean' ? raw.hud.enabled : defaults.hud.enabled,
        position: raw.hud && VALID_HUD_POSITIONS.has(raw.hud.position) ? raw.hud.position : defaults.hud.position,
        durationMs: raw.hud
          ? clampNumber(raw.hud.durationMs, 500, 5000, defaults.hud.durationMs)
          : defaults.hud.durationMs
      },
      bindings: {}
    };

    const rawBindings = raw.bindings && typeof raw.bindings === 'object' ? raw.bindings : {};
    const seenShortcuts = new Set();

    for (const action of deps.ACTIONS) {
      const defBinding = defaults.bindings[action.id];
      const userBinding = rawBindings[action.id];
      const nextBinding = {
        shortcut: defBinding.shortcut,
        enabled: defBinding.enabled
      };

      if (userBinding && typeof userBinding === 'object') {
        if (typeof userBinding.shortcut === 'string') {
          nextBinding.shortcut = userBinding.shortcut === ''
            ? ''
            : deps.normalizeShortcut(userBinding.shortcut);
        }
        if (typeof userBinding.enabled === 'boolean') {
          nextBinding.enabled = userBinding.enabled;
        }
      }

      if (action.param) {
        const p = action.param;
        const rawVal = userBinding && userBinding.params ? userBinding.params[p.key] : p.default;
        nextBinding.params = {
          [p.key]: clampNumber(rawVal, p.min, p.max, p.default)
        };
      }

      // Enforce zero active duplicates across enabled bindings
      if (nextBinding.enabled && nextBinding.shortcut) {
        if (seenShortcuts.has(nextBinding.shortcut)) {
          nextBinding.enabled = false;
        } else {
          seenShortcuts.add(nextBinding.shortcut);
        }
      }

      merged.bindings[action.id] = nextBinding;
    }

    return merged;
  }

  function getChromeStorageArea() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      return chrome.storage.sync || chrome.storage.local;
    }
    return null;
  }

  function loadSettings(storageArea) {
    const area = storageArea || getChromeStorageArea();
    if (!area) {
      return Promise.resolve(getDefaultSettings());
    }
    return new Promise((resolve) => {
      area.get([STORAGE_KEY], (result) => {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
          resolve(getDefaultSettings());
          return;
        }
        const raw = result ? result[STORAGE_KEY] : null;
        resolve(mergeWithDefaults(raw));
      });
    });
  }

  function saveSettings(settings, storageArea) {
    const sanitized = mergeWithDefaults(settings);
    const area = storageArea || getChromeStorageArea();
    if (!area) {
      return Promise.resolve(sanitized);
    }
    return new Promise((resolve, reject) => {
      area.set({ [STORAGE_KEY]: sanitized }, () => {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(sanitized);
      });
    });
  }

  async function resetAllSettings(storageArea) {
    const defaults = getDefaultSettings();
    return saveSettings(defaults, storageArea);
  }

  async function resetSingleBinding(actionId, storageArea) {
    const action = deps.ACTION_MAP[actionId];
    if (!action) {
      throw new Error(`Unknown action: ${actionId}`);
    }
    const current = await loadSettings(storageArea);
    current.bindings[actionId] = {
      shortcut: action.defaultShortcut,
      enabled: true
    };
    if (action.param) {
      current.bindings[actionId].params = {
        [action.param.key]: action.param.default
      };
    }
    return saveSettings(current, storageArea);
  }

  function exportSettingsJson(settings) {
    const sanitized = mergeWithDefaults(settings);
    return JSON.stringify({
      app: 'YT KeyControl',
      exportedAt: new Date().toISOString(),
      settings: sanitized
    }, null, 2);
  }

  function parseImportedSettingsJson(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      throw new Error('Invalid JSON file. Please select a valid YT KeyControl backup.');
    }

    const candidate = parsed && parsed.settings && typeof parsed.settings === 'object'
      ? parsed.settings
      : parsed;

    if (!candidate || typeof candidate !== 'object' || !candidate.bindings || typeof candidate.bindings !== 'object') {
      throw new Error('JSON file does not contain YT KeyControl shortcut settings.');
    }

    return mergeWithDefaults(candidate);
  }

  function onSettingsChanged(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const listener = (changes, areaName) => {
      if ((areaName === 'sync' || areaName === 'local') && changes[STORAGE_KEY]) {
        callback(mergeWithDefaults(changes[STORAGE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  return {
    STORAGE_KEY,
    SCHEMA_VERSION,
    getDefaultSettings,
    mergeWithDefaults,
    loadSettings,
    saveSettings,
    resetAllSettings,
    resetSingleBinding,
    exportSettingsJson,
    parseImportedSettingsJson,
    onSettingsChanged
  };
});
