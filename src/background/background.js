/**
 * YT KeyControl - MV3 Service Worker
 * Initializes/migrates user preferences and handles options-page requests.
 */
importScripts(
  '../shared/actions.js',
  '../shared/shortcuts.js',
  '../shared/storage.js'
);

chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    const existing = await YTKC.loadSettings();
    if (details.reason === 'install' || details.reason === 'update') {
      await YTKC.saveSettings(existing);
    }
  } catch (err) {
    console.warn('YT KeyControl initialization warning:', err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'YTKC_OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage(() => {
      sendResponse({ ok: !chrome.runtime.lastError });
    });
    return true;
  }
});
