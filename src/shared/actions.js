/**
 * YT KeyControl - Action Definitions & Ergonomic Non-Conflicting Defaults
 * Shared across background, content scripts, popup, and options pages.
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

  const CATEGORIES = [
    { id: 'playback', label: 'Playback & Navigation', description: 'Control playback, seeking, frames, and playlist navigation.' },
    { id: 'speed', label: 'Speed & 3-Mode Switch', description: 'Cycle your 3 custom speed modes, step rate smoothly, or jump to presets.' },
    { id: 'audio', label: 'Audio & Volume', description: 'Mute audio or fine-tune volume levels.' },
    { id: 'view', label: 'View & Player', description: 'Cycle view modes, captions, fullscreen, theater, and Picture-in-Picture.' },
    { id: 'quality', label: 'Video Quality', description: 'Use 1-key shortcuts for 3-Mode Quality (H), Step Up/Down (E/D), Auto (A), or direct resolutions.' },
    { id: 'utility', label: 'Quick Menu & Utilities', description: 'Open the on-video shortcuts menu and copy timestamp links.' }
  ];

  const ACTIONS = [
    // Playback & Navigation
    {
      id: 'playPause',
      category: 'playback',
      label: 'Play / Pause',
      description: 'Toggle video playback between play and pause.',
      defaultShortcut: 'Shift+KeyK'
    },
    {
      id: 'seekBackward',
      category: 'playback',
      label: 'Seek Backward',
      description: 'Jump backward by a customizable number of seconds.',
      defaultShortcut: 'KeyZ',
      param: { key: 'seconds', label: 'Seconds', type: 'number', default: 10, min: 1, max: 300, step: 1, unit: 's' }
    },
    {
      id: 'seekForward',
      category: 'playback',
      label: 'Seek Forward',
      description: 'Jump forward by a customizable number of seconds.',
      defaultShortcut: 'KeyX',
      param: { key: 'seconds', label: 'Seconds', type: 'number', default: 10, min: 1, max: 300, step: 1, unit: 's' }
    },
    {
      id: 'restartVideo',
      category: 'playback',
      label: 'Restart Video',
      description: 'Jump immediately back to 0:00.',
      defaultShortcut: 'KeyR'
    },
    {
      id: 'prevFrame',
      category: 'playback',
      label: 'Previous Frame',
      description: 'Step backward by one frame (pauses video if playing).',
      defaultShortcut: 'Semicolon'
    },
    {
      id: 'nextFrame',
      category: 'playback',
      label: 'Next Frame',
      description: 'Step forward by one frame (pauses video if playing).',
      defaultShortcut: 'Quote'
    },
    {
      id: 'prevVideo',
      category: 'playback',
      label: 'Previous Video',
      description: 'Go to the previous video in a playlist or session.',
      defaultShortcut: 'Alt+BracketLeft'
    },
    {
      id: 'nextVideo',
      category: 'playback',
      label: 'Next Video',
      description: 'Skip to the next video in autoplay or playlist.',
      defaultShortcut: 'Alt+BracketRight'
    },
    {
      id: 'toggleLoop',
      category: 'playback',
      label: 'Toggle Loop',
      description: 'Enable or disable continuous video looping.',
      defaultShortcut: 'Shift+KeyL'
    },

    // Speed & 3-Mode Switch
    {
      id: 'cycleSpeedModes',
      category: 'speed',
      label: '3-Mode Speed Switch',
      description: 'Cycle cleanly through your 3 configured speed modes and highlight the active mode.',
      defaultShortcut: 'KeyS'
    },
    {
      id: 'speedDown',
      category: 'speed',
      label: 'Decrease Speed',
      description: 'Slow down playback by the configured step.',
      defaultShortcut: 'BracketLeft',
      param: { key: 'step', label: 'Step', type: 'number', default: 0.25, min: 0.05, max: 1.0, step: 0.05, unit: 'x' }
    },
    {
      id: 'speedUp',
      category: 'speed',
      label: 'Increase Speed',
      description: 'Speed up playback by the configured step.',
      defaultShortcut: 'BracketRight',
      param: { key: 'step', label: 'Step', type: 'number', default: 0.25, min: 0.05, max: 1.0, step: 0.05, unit: 'x' }
    },
    {
      id: 'speedReset',
      category: 'speed',
      label: 'Reset Speed (1x)',
      description: 'Restore normal 1.0x playback speed.',
      defaultShortcut: 'Backslash'
    },
    {
      id: 'speedPreset1',
      category: 'speed',
      label: 'Custom Speed Preset 1',
      description: 'Jump directly to your first custom speed preset.',
      defaultShortcut: 'Shift+Digit1',
      param: { key: 'rate', label: 'Speed', type: 'number', default: 1.25, min: 0.25, max: 4.0, step: 0.05, unit: 'x' }
    },
    {
      id: 'speedPreset2',
      category: 'speed',
      label: 'Custom Speed Preset 2',
      description: 'Jump directly to your second custom speed preset.',
      defaultShortcut: 'Shift+Digit2',
      param: { key: 'rate', label: 'Speed', type: 'number', default: 1.5, min: 0.25, max: 4.0, step: 0.05, unit: 'x' }
    },
    {
      id: 'speedPreset3',
      category: 'speed',
      label: 'Custom Speed Preset 3',
      description: 'Jump directly to your third custom speed preset.',
      defaultShortcut: 'Shift+Digit3',
      param: { key: 'rate', label: 'Speed', type: 'number', default: 2.0, min: 0.25, max: 4.0, step: 0.05, unit: 'x' }
    },

    // Audio & Volume
    {
      id: 'toggleMute',
      category: 'audio',
      label: 'Mute / Unmute',
      description: 'Toggle audio mute on the current video.',
      defaultShortcut: 'Shift+KeyM'
    },
    {
      id: 'volumeDown',
      category: 'audio',
      label: 'Volume Down',
      description: 'Decrease player volume by the configured percentage.',
      defaultShortcut: 'Shift+ArrowDown',
      param: { key: 'step', label: 'Step', type: 'number', default: 5, min: 1, max: 50, step: 1, unit: '%' }
    },
    {
      id: 'volumeUp',
      category: 'audio',
      label: 'Volume Up',
      description: 'Increase player volume by the configured percentage.',
      defaultShortcut: 'Shift+ArrowUp',
      param: { key: 'step', label: 'Step', type: 'number', default: 5, min: 1, max: 50, step: 1, unit: '%' }
    },

    // View & Player
    {
      id: 'cycleViewModes',
      category: 'view',
      label: '3-Mode View Switch',
      description: 'Cycle between Default View, Theater Mode, and Fullscreen.',
      defaultShortcut: 'KeyV'
    },
    {
      id: 'toggleCaptions',
      category: 'view',
      label: 'Toggle Captions',
      description: 'Turn subtitles/closed captions on or off when available.',
      defaultShortcut: 'Shift+KeyC'
    },
    {
      id: 'toggleFullscreen',
      category: 'view',
      label: 'Fullscreen Toggle',
      description: 'Enter or exit fullscreen video mode.',
      defaultShortcut: 'Shift+KeyF'
    },
    {
      id: 'toggleTheater',
      category: 'view',
      label: 'Theater Mode Toggle',
      description: 'Switch between default view and theater mode.',
      defaultShortcut: 'Shift+KeyT'
    },
    {
      id: 'toggleMiniplayer',
      category: 'view',
      label: 'Miniplayer Toggle',
      description: 'Open or close YouTube Miniplayer.',
      defaultShortcut: 'Shift+KeyI'
    },
    {
      id: 'togglePip',
      category: 'view',
      label: 'Picture-in-Picture',
      description: 'Pop video out into a floating Picture-in-Picture window.',
      defaultShortcut: 'KeyP'
    },

    // Video Quality
    {
      id: 'cycleQualityModes',
      category: 'quality',
      label: '3-Mode Quality Switch',
      description: 'Cycle cleanly through your 3 configured quality modes and highlight the active mode.',
      defaultShortcut: 'KeyH'
    },
    {
      id: 'qualityDown',
      category: 'quality',
      label: 'Quality Step Down',
      description: 'Lower video quality by one step along the video’s available resolutions.',
      defaultShortcut: 'KeyD'
    },
    {
      id: 'qualityUp',
      category: 'quality',
      label: 'Quality Step Up',
      description: 'Enhance video quality by one step along the video’s available resolutions.',
      defaultShortcut: 'KeyE'
    },
    {
      id: 'qualityAuto',
      category: 'quality',
      label: 'Quality: Auto',
      description: 'Switch YouTube player to automatic adaptive quality.',
      defaultShortcut: 'KeyA',
      qualityLevel: 'auto'
    },
    {
      id: 'quality360',
      category: 'quality',
      label: 'Quality: 360p',
      description: 'Switch to 360p resolution when available on this video.',
      defaultShortcut: 'Shift+Digit4',
      qualityLevel: 'medium'
    },
    {
      id: 'quality720',
      category: 'quality',
      label: 'Quality: 720p HD',
      description: 'Switch to 720p HD resolution when available on this video.',
      defaultShortcut: 'Shift+Digit7',
      qualityLevel: 'hd720'
    },
    {
      id: 'quality1080',
      category: 'quality',
      label: 'Quality: 1080p Full HD',
      description: 'Switch to 1080p resolution when available on this video.',
      defaultShortcut: 'Shift+Digit8',
      qualityLevel: 'hd1080'
    },
    {
      id: 'quality1440',
      category: 'quality',
      label: 'Quality: 2K (1440p)',
      description: 'Switch to 2K (1440p) resolution when available on this video.',
      defaultShortcut: 'Shift+Digit9',
      qualityLevel: 'hd1440'
    },
    {
      id: 'quality2160',
      category: 'quality',
      label: 'Quality: 4K (2160p)',
      description: 'Switch to 4K (2160p) resolution when available on this video.',
      defaultShortcut: 'Shift+Digit0',
      qualityLevel: 'hd2160'
    },

    // Utilities
    {
      id: 'togglePlayerMenu',
      category: 'utility',
      label: 'Toggle On-Video Shortcuts Menu',
      description: 'Open or close the quick controls & shortcuts panel directly on the video player.',
      defaultShortcut: 'KeyQ'
    },
    {
      id: 'copyTimestampUrl',
      category: 'utility',
      label: 'Copy Timestamp URL',
      description: 'Copy a shareable YouTube link at the current playback time.',
      defaultShortcut: 'KeyU'
    }
  ];

  const ACTION_MAP = Object.freeze(
    ACTIONS.reduce((acc, action) => {
      acc[action.id] = action;
      return acc;
    }, {})
  );

  const QUALITY_LABELS = Object.freeze({
    highres: '8K / Highres',
    hd2160: '4K (2160p)',
    hd1440: '2K (1440p)',
    hd1080: '1080p',
    hd720: '720p',
    large: '480p',
    medium: '360p',
    small: '240p',
    tiny: '144p',
    auto: 'Auto'
  });

  return {
    CATEGORIES,
    ACTIONS,
    ACTION_MAP,
    QUALITY_LABELS
  };
});
