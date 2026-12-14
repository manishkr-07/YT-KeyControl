/**
 * YT KeyControl - Shortcut Normalization, Formatting, & Conflict Detection
 */
(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? require('./actions.js')
    : root.YTKC;
  const api = factory(deps);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.YTKC = root.YTKC || {};
  Object.assign(root.YTKC, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (deps) {
  'use strict';

  const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'];

  const MODIFIER_CODES = new Set([
    'ControlLeft', 'ControlRight',
    'AltLeft', 'AltRight',
    'ShiftLeft', 'ShiftRight',
    'MetaLeft', 'MetaRight',
    'OSLeft', 'OSRight'
  ]);

  const CODE_LABELS = {
    Space: 'Space',
    Enter: 'Enter',
    NumpadEnter: 'Num Enter',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Del',
    Insert: 'Ins',
    Home: 'Home',
    End: 'End',
    PageUp: 'PgUp',
    PageDown: 'PgDn',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Equal: '=',
    Minus: '-',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
    NumpadAdd: 'Num +',
    NumpadSubtract: 'Num -',
    NumpadMultiply: 'Num *',
    NumpadDivide: 'Num /',
    NumpadDecimal: 'Num .'
  };

  /**
   * Known YouTube built-in keyboard shortcuts (canonical key strings).
   */
  const YOUTUBE_NATIVE_SHORTCUTS = {
    Space: 'YouTube Play / Pause',
    KeyK: 'YouTube Play / Pause',
    KeyJ: 'YouTube Rewind 10s',
    KeyL: 'YouTube Forward 10s',
    ArrowLeft: 'YouTube Rewind 5s',
    ArrowRight: 'YouTube Forward 5s',
    'Ctrl+ArrowLeft': 'YouTube Previous Chapter',
    'Ctrl+ArrowRight': 'YouTube Next Chapter',
    ArrowUp: 'YouTube Volume Up',
    ArrowDown: 'YouTube Volume Down',
    KeyM: 'YouTube Mute / Unmute',
    KeyF: 'YouTube Fullscreen',
    KeyT: 'YouTube Theater Mode',
    KeyI: 'YouTube Miniplayer',
    KeyC: 'YouTube Captions',
    KeyO: 'YouTube Caption Text Opacity',
    KeyW: 'YouTube Caption Window Opacity',
    Equal: 'YouTube Increase Caption Size',
    Minus: 'YouTube Decrease Caption Size',
    Comma: 'YouTube Previous Frame',
    Period: 'YouTube Next Frame',
    'Shift+Comma': 'YouTube Decrease Speed',
    'Shift+Period': 'YouTube Increase Speed',
    'Shift+KeyN': 'YouTube Next Video',
    'Shift+KeyP': 'YouTube Previous Video',
    Slash: 'YouTube Focus Search',
    'Shift+Slash': 'YouTube Shortcuts Help',
    Home: 'YouTube Seek to Start',
    End: 'YouTube Seek to End',
    Digit0: 'YouTube Seek to 0%',
    Digit1: 'YouTube Seek to 10%',
    Digit2: 'YouTube Seek to 20%',
    Digit3: 'YouTube Seek to 30%',
    Digit4: 'YouTube Seek to 40%',
    Digit5: 'YouTube Seek to 50%',
    Digit6: 'YouTube Seek to 60%',
    Digit7: 'YouTube Seek to 70%',
    Digit8: 'YouTube Seek to 80%',
    Digit9: 'YouTube Seek to 90%'
  };

  /**
   * Browser/OS shortcuts commonly intercepted before webpage listeners.
   */
  const BROWSER_RESERVED_SHORTCUTS = {
    'Ctrl+KeyT': 'Browser New Tab',
    'Ctrl+KeyW': 'Browser Close Tab',
    'Ctrl+KeyN': 'Browser New Window',
    'Ctrl+KeyR': 'Browser Reload Page',
    'Ctrl+KeyL': 'Browser Address Bar',
    'Ctrl+KeyF': 'Browser Find in Page',
    'Ctrl+Shift+KeyT': 'Browser Reopen Closed Tab',
    'Ctrl+Shift+KeyW': 'Browser Close Window',
    'Ctrl+Shift+KeyN': 'Browser Incognito Window',
    'Ctrl+Shift+KeyI': 'Browser DevTools',
    'Ctrl+Shift+KeyJ': 'Browser Console',
    'Alt+KeyF': 'Chrome Menu (Windows/Linux)',
    'Alt+KeyE': 'Chrome Menu (Windows/Linux)',
    'Alt+KeyD': 'Browser Address Bar',
    'Alt+ArrowLeft': 'Browser Back',
    'Alt+ArrowRight': 'Browser Forward',
    'Alt+Home': 'Browser Home',
    'Alt+Space': 'OS Window Menu (Windows)',
    'Alt+F4': 'OS Close Window',
    'Meta+KeyW': 'Browser Close Tab (macOS)',
    'Meta+KeyT': 'Browser New Tab (macOS)',
    'Meta+KeyQ': 'Quit Browser (macOS)',
    'Meta+KeyR': 'Reload Page (macOS)',
    F5: 'Browser Reload',
    F11: 'Browser Fullscreen',
    F12: 'Browser DevTools'
  };

  function normalizeCodeFromEvent(event) {
    if (event.code && typeof event.code === 'string' && event.code !== 'Unidentified') {
      return event.code;
    }
    const key = event.key || '';
    if (key === ' ') return 'Space';
    if (/^[a-zA-Z]$/.test(key)) return 'Key' + key.toUpperCase();
    if (/^[0-9]$/.test(key)) return 'Digit' + key;
    return key;
  }

  function isModifierOnlyEvent(event) {
    const code = normalizeCodeFromEvent(event);
    if (MODIFIER_CODES.has(code)) return true;
    return ['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(event.key);
  }

  /**
   * Convert a KeyboardEvent into a canonical shortcut string like "Alt+Shift+KeyF".
   * Returns null if only a modifier key was pressed or key is Escape (used to cancel recording).
   */
  function eventToShortcut(event) {
    if (!event || isModifierOnlyEvent(event)) return null;
    const code = normalizeCodeFromEvent(event);
    if (!code) return null;

    const parts = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    if (event.metaKey) parts.push('Meta');
    parts.push(code);
    return parts.join('+');
  }

  /**
   * Normalize a shortcut string into canonical modifier order + code.
   */
  function normalizeShortcut(shortcut) {
    if (!shortcut || typeof shortcut !== 'string') return '';
    const tokens = shortcut.split('+').map((t) => t.trim()).filter(Boolean);
    if (tokens.length === 0) return '';

    const mods = new Set();
    let mainCode = '';
    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (lower === 'ctrl' || lower === 'control') mods.add('Ctrl');
      else if (lower === 'alt' || lower === 'option') mods.add('Alt');
      else if (lower === 'shift') mods.add('Shift');
      else if (lower === 'meta' || lower === 'cmd' || lower === 'command') mods.add('Meta');
      else mainCode = token;
    }
    if (!mainCode) return '';

    const ordered = MODIFIER_ORDER.filter((m) => mods.has(m));
    ordered.push(mainCode);
    return ordered.join('+');
  }

  function formatCodeLabel(code) {
    if (!code) return '';
    if (CODE_LABELS[code]) return CODE_LABELS[code];
    if (code.startsWith('Key') && code.length === 4) return code.slice(3);
    if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
    if (code.startsWith('Numpad') && code.length === 7) return 'Num ' + code.slice(6);
    return code;
  }

  function formatShortcutTokens(shortcut) {
    const normalized = normalizeShortcut(shortcut);
    if (!normalized) return [];
    const parts = normalized.split('+');
    const code = parts.pop();
    return [...parts, formatCodeLabel(code)];
  }

  function formatShortcut(shortcut) {
    const tokens = formatShortcutTokens(shortcut);
    return tokens.length ? tokens.join(' + ') : 'Unassigned';
  }

  /**
   * Determine if keyboard event originated inside an editable input or YouTube comment/search box.
   */
  function isEditableTarget(event) {
    if (!event) return false;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];

    for (const node of path) {
      if (!node || node.nodeType !== 1) continue;
      const tag = node.tagName ? node.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        const type = (node.type || '').toLowerCase();
        if (tag === 'INPUT' && ['button', 'submit', 'reset', 'checkbox', 'radio', 'range'].includes(type)) {
          continue;
        }
        return true;
      }
      if (node.isContentEditable) return true;
      if (node.getAttribute && node.getAttribute('role') === 'textbox') return true;
    }

    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active && active.nodeType === 1) {
      const tag = active.tagName.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable) {
        return true;
      }
    }
    return false;
  }

  /**
   * Analyze all bindings for internal duplicates, YouTube native conflicts, and browser warnings.
   * @param {Record<string, {shortcut: string, enabled: boolean}>} bindings
   */
  function analyzeConflicts(bindings) {
    const byShortcut = new Map();
    const youtubeConflicts = {};
    const browserWarnings = {};
    const duplicateActionIds = new Set();

    const actionEntries = Object.entries(bindings || {});
    for (const [actionId, binding] of actionEntries) {
      if (!binding || !binding.enabled) continue;
      const norm = normalizeShortcut(binding.shortcut);
      if (!norm) continue;

      if (!byShortcut.has(norm)) {
        byShortcut.set(norm, []);
      }
      byShortcut.get(norm).push(actionId);

      if (YOUTUBE_NATIVE_SHORTCUTS[norm]) {
        youtubeConflicts[actionId] = YOUTUBE_NATIVE_SHORTCUTS[norm];
      }
      if (BROWSER_RESERVED_SHORTCUTS[norm]) {
        browserWarnings[actionId] = BROWSER_RESERVED_SHORTCUTS[norm];
      }
    }

    const duplicates = {};
    for (const [shortcut, ids] of byShortcut.entries()) {
      if (ids.length > 1) {
        duplicates[shortcut] = ids;
        ids.forEach((id) => duplicateActionIds.add(id));
      }
    }

    return {
      duplicates,
      duplicateActionIds,
      youtubeConflicts,
      browserWarnings,
      duplicateCount: Object.keys(duplicates).length,
      youtubeConflictCount: Object.keys(youtubeConflicts).length,
      browserWarningCount: Object.keys(browserWarnings).length
    };
  }

  /**
   * Check conflicts for a candidate shortcut being recorded for targetActionId.
   */
  function checkCandidateConflict(bindings, targetActionId, candidateShortcut) {
    const norm = normalizeShortcut(candidateShortcut);
    if (!norm) {
      return { shortcut: '', duplicateWith: [], youtubeConflict: null, browserWarning: null };
    }

    const actionMap = (deps && deps.ACTION_MAP) || {};
    const duplicateWith = [];
    for (const [otherId, binding] of Object.entries(bindings || {})) {
      if (otherId === targetActionId) continue;
      if (!binding || !binding.enabled) continue;
      if (normalizeShortcut(binding.shortcut) === norm) {
        duplicateWith.push({
          id: otherId,
          label: actionMap[otherId] ? actionMap[otherId].label : otherId
        });
      }
    }

    return {
      shortcut: norm,
      duplicateWith,
      youtubeConflict: YOUTUBE_NATIVE_SHORTCUTS[norm] || null,
      browserWarning: BROWSER_RESERVED_SHORTCUTS[norm] || null
    };
  }

  /**
   * Build fast lookup map: normalizedShortcut -> actionId for enabled actions.
   */
  function buildShortcutLookup(bindings) {
    const lookup = new Map();
    for (const [actionId, binding] of Object.entries(bindings || {})) {
      if (!binding || !binding.enabled) continue;
      const norm = normalizeShortcut(binding.shortcut);
      if (norm && !lookup.has(norm)) {
        lookup.set(norm, actionId);
      }
    }
    return lookup;
  }

  return {
    YOUTUBE_NATIVE_SHORTCUTS,
    BROWSER_RESERVED_SHORTCUTS,
    isModifierOnlyEvent,
    eventToShortcut,
    normalizeShortcut,
    formatShortcutTokens,
    formatShortcut,
    isEditableTarget,
    analyzeConflicts,
    checkCandidateConflict,
    buildShortcutLookup
  };
});
