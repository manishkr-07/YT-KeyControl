'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const actions = require('../src/shared/actions.js');
const shortcuts = require('../src/shared/shortcuts.js');
const storage = require('../src/shared/storage.js');

test('default actions have unique IDs and zero default conflicts', () => {
  const ids = actions.ACTIONS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'Action IDs must be unique');
  assert.equal(ids.length, 36, 'Expected 36 actions');
  assert.equal(actions.ACTIONS.some((a) => a.experimental), false, 'Quality actions should not be marked experimental');

  const defaults = storage.getDefaultSettings();
  const analysis = shortcuts.analyzeConflicts(defaults.bindings);
  assert.equal(analysis.duplicateCount, 0, `Expected 0 default duplicates, got ${JSON.stringify(analysis.duplicates)}`);
  assert.equal(analysis.youtubeConflictCount, 0, `Expected 0 YouTube conflicts in defaults, got ${JSON.stringify(analysis.youtubeConflicts)}`);
  assert.equal(analysis.browserWarningCount, 0, `Expected 0 browser warnings in defaults, got ${JSON.stringify(analysis.browserWarnings)}`);
});

test('eventToShortcut normalizes modifiers and ignores modifier-only presses', () => {
  assert.equal(shortcuts.eventToShortcut({ code: 'ShiftLeft', key: 'Shift', shiftKey: true }), null);
  assert.equal(shortcuts.eventToShortcut({ code: 'AltRight', key: 'Alt', altKey: true }), null);
  assert.equal(
    shortcuts.eventToShortcut({ code: 'KeyF', key: 'F', altKey: true, shiftKey: true }),
    'Alt+Shift+KeyF'
  );
  assert.equal(
    shortcuts.eventToShortcut({ code: 'BracketRight', key: ']', altKey: true }),
    'Alt+BracketRight'
  );
  assert.equal(
    shortcuts.formatShortcut('Shift+KeyK'),
    'Shift + K'
  );
  assert.deepEqual(
    shortcuts.formatShortcutTokens('Ctrl+Alt+ArrowUp'),
    ['Ctrl', 'Alt', '↑']
  );
});

test('duplicate, YouTube native, and browser conflict detection work accurately', () => {
  const defaults = storage.getDefaultSettings();
  defaults.bindings.restartVideo.shortcut = 'Shift+KeyK'; // Duplicates playPause
  defaults.bindings.toggleMute.shortcut = 'KeyM'; // YouTube native Mute
  defaults.bindings.toggleFullscreen.shortcut = 'Alt+KeyF'; // Browser menu warning

  const analysis = shortcuts.analyzeConflicts(defaults.bindings);
  assert.equal(analysis.duplicateCount, 1);
  assert.deepEqual(analysis.duplicates['Shift+KeyK'], ['playPause', 'restartVideo']);
  assert.ok(analysis.youtubeConflicts.toggleMute);
  assert.ok(analysis.browserWarnings.toggleFullscreen);

  const check = shortcuts.checkCandidateConflict(defaults.bindings, 'seekForward', 'KeyZ');
  assert.equal(check.duplicateWith.length, 1);
  assert.equal(check.duplicateWith[0].id, 'seekBackward');
});

test('storage mergeWithDefaults clamps params, speedModes, and prevents duplicate enabled shortcuts', () => {
  const merged = storage.mergeWithDefaults({
    enabled: false,
    theme: 'light',
    enableOnShorts: false,
    showPlayerButton: false,
    speedModes: { modes: [0.1, 1.75, 9.9], activeIndex: 2 },
    hud: { enabled: false, position: 'center', durationMs: 99999 },
    bindings: {
      playPause: { shortcut: 'KeyR', enabled: true },
      restartVideo: { shortcut: 'KeyR', enabled: true }, // Duplicate of playPause!
      seekForward: { shortcut: 'shift+alt+KeyL', enabled: true, params: { seconds: 999 } },
      speedPreset1: { shortcut: 'Shift+Digit1', enabled: true, params: { rate: 0.01 } }
    }
  });

  assert.equal(merged.enabled, false);
  assert.equal(merged.theme, 'light');
  assert.equal(merged.enableOnShorts, false);
  assert.equal(merged.showPlayerButton, false);
  assert.deepEqual(merged.speedModes.modes, [0.25, 1.75, 4]);
  assert.equal(merged.speedModes.activeIndex, 2);
  assert.equal(merged.hud.durationMs, 5000);
  assert.equal(merged.bindings.playPause.enabled, true);
  assert.equal(merged.bindings.restartVideo.enabled, false, 'Second duplicate binding must be disabled automatically');
  assert.equal(merged.bindings.seekForward.shortcut, 'Alt+Shift+KeyL');
  assert.equal(merged.bindings.seekForward.params.seconds, 300);
  assert.equal(merged.bindings.speedPreset1.params.rate, 0.25);
});

test('storage load/save/reset/import/export cycle with mock storage area', async () => {
  const backing = {};
  const mockArea = {
    get(keys, cb) {
      const out = {};
      keys.forEach((k) => { if (k in backing) out[k] = backing[k]; });
      cb(out);
    },
    set(obj, cb) {
      Object.assign(backing, obj);
      cb();
    }
  };

  const initial = await storage.loadSettings(mockArea);
  assert.equal(initial.bindings.playPause.shortcut, 'Shift+KeyK');

  initial.bindings.playPause.shortcut = 'Alt+KeyZ';
  await storage.saveSettings(initial, mockArea);

  const reloaded = await storage.loadSettings(mockArea);
  assert.equal(reloaded.bindings.playPause.shortcut, 'Alt+KeyZ');

  const json = storage.exportSettingsJson(reloaded);
  const parsed = storage.parseImportedSettingsJson(json);
  assert.equal(parsed.bindings.playPause.shortcut, 'Alt+KeyZ');

  assert.throws(() => storage.parseImportedSettingsJson('{bad json'), /Invalid JSON/);
  assert.throws(() => storage.parseImportedSettingsJson('{"foo":1}'), /does not contain/);

  const resetOne = await storage.resetSingleBinding('playPause', mockArea);
  assert.equal(resetOne.bindings.playPause.shortcut, 'Shift+KeyK');
});

test('isEditableTarget accurately detects inputs and contenteditable elements', () => {
  assert.equal(shortcuts.isEditableTarget({ target: { nodeType: 1, tagName: 'INPUT', type: 'text' } }), true);
  assert.equal(shortcuts.isEditableTarget({ target: { nodeType: 1, tagName: 'TEXTAREA' } }), true);
  assert.equal(shortcuts.isEditableTarget({ target: { nodeType: 1, tagName: 'DIV', isContentEditable: true } }), true);
  assert.equal(shortcuts.isEditableTarget({ target: { nodeType: 1, tagName: 'INPUT', type: 'checkbox' } }), false);
  assert.equal(shortcuts.isEditableTarget({ target: { nodeType: 1, tagName: 'DIV', isContentEditable: false } }), false);
});
