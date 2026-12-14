/**
 * YT KeyControl - Real Chrome Extension E2E Test & Store Screenshot Suite
 * Launches real Chrome with the unpacked MV3 extension loaded and drives it via CDP.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT_DIR, 'store', 'screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      } else if (data.method) {
        const list = this.events.get(data.method) || [];
        list.forEach((fn) => fn(data.params));
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    this.ws.close();
  }
}

async function waitFor(fn, timeoutMs = 10000, intervalMs = 150) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error('Timed out waiting for condition');
}

function startMockServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/watch') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!DOCTYPE html>
<html>
<head><title>Test Video - YouTube</title></head>
<body style="margin:0;background:#0f0f0f;color:#fff;font-family:sans-serif;">
  <input id="search-input" type="text" placeholder="Search YouTube" style="display:none;" />
  <ytd-watch-flexy>
    <div id="movie_player" class="html5-video-player" style="position:relative;width:960px;height:540px;background:radial-gradient(circle at 35% 45%, rgba(255,46,76,0.22), transparent 55%), linear-gradient(155deg, #161b26 0%, #0d1017 100%);">
      <video class="html5-main-video" style="width:960px;height:540px;"></video>
      <div class="ytp-right-controls" style="position:absolute;bottom:10px;right:14px;display:flex;align-items:center;gap:8px;">
        <button class="ytp-subtitles-button" aria-pressed="false" style="width:40px;height:32px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.16);border-radius:6px;">CC</button>
        <button class="ytp-settings-button" style="width:40px;height:32px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.16);border-radius:6px;">⚙</button>
        <button class="ytp-size-button" style="width:58px;height:32px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.16);border-radius:6px;">Theater</button>
        <button class="ytp-fullscreen-button" style="width:40px;height:32px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.16);border-radius:6px;">⛶</button>
        <button class="ytp-next-button" aria-disabled="false" style="width:44px;height:32px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.16);border-radius:6px;">Next</button>
      </div>
    </div>
  </ytd-watch-flexy>
  <script>
    const mp = document.getElementById('movie_player');
    const vid = mp.querySelector('video');
    let _paused = true;
    let _muted = false;
    let _vol = 75;
    let _rate = 1;
    let _time = 120;
    let _quality = 'hd720';
    let _availableQualities = ['hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'auto'];
    let _ccDisabled = false;
    window.__ytEvents = [];

    Object.defineProperty(vid, 'paused', { get: () => _paused, configurable: true });
    Object.defineProperty(vid, 'duration', { get: () => 600, configurable: true });
    Object.defineProperty(vid, 'currentTime', {
      get: () => _time,
      set: (v) => { _time = v; },
      configurable: true
    });
    Object.defineProperty(vid, 'playbackRate', {
      get: () => _rate,
      set: (v) => { _rate = v; },
      configurable: true
    });
    Object.defineProperty(vid, 'muted', {
      get: () => _muted,
      set: (v) => { _muted = v; },
      configurable: true
    });
    Object.defineProperty(vid, 'volume', {
      get: () => _vol / 100,
      set: (v) => { _vol = Math.round(v * 100); },
      configurable: true
    });

    mp.playVideo = () => { _paused = false; window.__ytEvents.push('playVideo'); };
    mp.pauseVideo = () => { _paused = true; window.__ytEvents.push('pauseVideo'); };
    mp.seekTo = (t) => { _time = t; window.__ytEvents.push('seekTo:' + t); };
    mp.getAvailablePlaybackRates = () => [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    mp.setPlaybackRate = (r) => { _rate = r; window.__ytEvents.push('setPlaybackRate:' + r); };
    mp.isMuted = () => _muted;
    mp.mute = () => { _muted = true; };
    mp.unMute = () => { _muted = false; };
    mp.getVolume = () => _vol;
    mp.setVolume = (v) => { _vol = v; };
    mp.getAvailableQualityLevels = () => _availableQualities;
    mp.getPlaybackQuality = () => _quality;
    mp.setPlaybackQualityRange = (minQ, maxQ) => { _quality = maxQ; window.__ytEvents.push('setQualityRange:' + maxQ); };
    mp.setPlaybackQuality = (q) => { _quality = q; };
    mp.getVideoData = () => ({ title: 'Building YT KeyControl Demo' });

    const ccBtn = mp.querySelector('.ytp-subtitles-button');
    ccBtn.addEventListener('click', () => {
      if (_ccDisabled) return;
      const on = ccBtn.getAttribute('aria-pressed') === 'true';
      ccBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
    });
    window.__setCcDisabled = (flag) => {
      _ccDisabled = flag;
      ccBtn.disabled = flag;
    };
    mp.querySelector('.ytp-size-button').addEventListener('click', () => {
      const flexy = document.querySelector('ytd-watch-flexy');
      if (flexy.hasAttribute('theater')) flexy.removeAttribute('theater');
      else flexy.setAttribute('theater', '');
    });
  </script>
</body>
</html>`);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function run() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytkc-chrome-'));
  const port = 9333 + Math.floor(Math.random() * 400);

  const chrome = spawn(CHROME_PATH, [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--enable-unsafe-extension-debugging',
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,800',
    'about:blank'
  ], { stdio: 'ignore' });

  let mockServer;
  try {
    // 1. Connect to browser CDP and load unpacked extension cleanly
    const versionInfo = await waitFor(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`);
        return await res.json();
      } catch {
        return null;
      }
    }, 15000);

    const browserCdp = new CDPClient(versionInfo.webSocketDebuggerUrl);
    await browserCdp.connect();

    const { id: extId } = await browserCdp.send('Extensions.loadUnpacked', { path: ROOT_DIR });
    assert.ok(extId, 'Extension failed to load');
    console.log(`Loaded extension ID: ${extId}`);
    await new Promise((r) => setTimeout(r, 400));

    async function openTab(url, width = 1280, height = 800) {
      const { targetId } = await browserCdp.send('Target.createTarget', { url });
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const target = list.find((t) => t.id === targetId);
      const client = new CDPClient(target.webSocketDebuggerUrl);
      await client.connect();
      await client.send('Page.enable');
      await client.send('Runtime.enable');
      await client.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false
      });
      await new Promise((r) => setTimeout(r, 600));
      return { client, targetId };
    }

    // 2. Test Options Page (Settings Dashboard)
    const optionsUrl = `chrome-extension://${extId}/src/options/options.html`;
    const { client: opt, targetId: optTargetId } = await openTab(optionsUrl, 1280, 800);
    const optErrors = [];
    opt.on('Runtime.exceptionThrown', (p) => optErrors.push(JSON.stringify(p)));

    const initialStats = await opt.eval(`({
      active: document.getElementById('statActive').textContent,
      dups: document.getElementById('statDuplicates').textContent,
      overrides: document.getElementById('statOverrides').textContent,
      rowCount: document.querySelectorAll('.shortcut-row').length
    })`);
    assert.equal(initialStats.active, '36');
    assert.equal(initialStats.dups, '0');
    assert.equal(initialStats.overrides, '0');
    assert.equal(initialStats.rowCount, 36);

    // Screenshot 1: Dark Mode Dashboard (1280x800)
    const darkShot = await opt.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, '01-dashboard-dark.png'), Buffer.from(darkShot.data, 'base64'));

    // Record new shortcut Alt+KeyZ on playPause
    await opt.eval(`document.querySelector('.recorder-btn[data-action-id="playPause"]').click()`);
    assert.equal(await opt.eval(`document.querySelector('.recorder-btn[data-action-id="playPause"]').classList.contains('is-recording')`), true);

    await opt.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code: 'KeyZ',
      key: 'z',
      modifiers: 1 // Alt
    });
    await new Promise((r) => setTimeout(r, 300));

    // Reload options page and confirm persistence
    await opt.send('Page.reload');
    await new Promise((r) => setTimeout(r, 500));
    assert.match(await opt.eval(`document.querySelector('.recorder-btn[data-action-id="playPause"]').textContent`), /Alt.*Z/);

    // Attempt to assign Alt+KeyZ (already on playPause) to restartVideo -> MUST FAIL with clear instructions & Force-Enable option!
    await opt.eval(`document.querySelector('.recorder-btn[data-action-id="restartVideo"]').click()`);
    await opt.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyZ', key: 'z', modifiers: 1 });
    await new Promise((r) => setTimeout(r, 250));

    const conflictCheck = await opt.eval(`({
      title: document.querySelector('.conflict-resolver-title')?.textContent || '',
      inst: document.querySelector('.conflict-resolver-inst')?.textContent || '',
      btnText: document.querySelector('.conflict-resolver .btn-primary')?.textContent || ''
    })`);
    assert.match(conflictCheck.title, /Assignment Failed/i);
    assert.match(conflictCheck.inst, /Play \/ Pause/);
    assert.match(conflictCheck.btnText, /Force Enable Here & Disable/i);

    // Click "Force Enable Here & Disable Play / Pause" -> restartVideo gets Alt+Z, playPause is disabled, 0 duplicates!
    await opt.eval(`document.querySelector('.conflict-resolver .btn-primary').click()`);
    await new Promise((r) => setTimeout(r, 350));

    const afterForce = await opt.eval(`({
      restartText: document.querySelector('.recorder-btn[data-action-id="restartVideo"]').textContent,
      playRowDisabled: document.querySelector('.recorder-btn[data-action-id="playPause"]').closest('.shortcut-row').classList.contains('is-disabled'),
      dups: document.getElementById('statDuplicates').textContent,
      active: document.getElementById('statActive').textContent
    })`);
    assert.match(afterForce.restartText, /Alt.*Z/);
    assert.equal(afterForce.playRowDisabled, true);
    assert.equal(afterForce.dups, '0');
    assert.equal(afterForce.active, '35');

    // Reset all back to defaults via modal
    await opt.eval(`document.getElementById('resetAllBtn').click()`);
    await opt.eval(`document.getElementById('modalConfirmBtn').click()`);
    await new Promise((r) => setTimeout(r, 400));
    assert.match(await opt.eval(`document.querySelector('.recorder-btn[data-action-id="playPause"]').textContent`), /Shift.*K/);

    // Test 3-Mode Speed Switch Configuration in Speed & 3-Mode Switch section
    await opt.eval(`Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('Speed')).click()`);
    await new Promise((r) => setTimeout(r, 250));
    await opt.eval(`document.querySelectorAll('.mode-slot button')[1].click()`);
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(await opt.eval(`document.querySelectorAll('.mode-slot')[1].classList.contains('is-active')`), true);

    // Switch to Preferences view, change theme to Light, capture screenshots
    await opt.eval(`Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('Preferences')).click()`);
    await new Promise((r) => setTimeout(r, 250));
    await opt.eval(`document.querySelector('[data-theme-opt="light"]').click()`);
    await new Promise((r) => setTimeout(r, 2100));
    assert.equal(await opt.eval(`document.documentElement.getAttribute('data-theme')`), 'light');

    const prefsShot = await opt.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, '04-preferences-light.png'), Buffer.from(prefsShot.data, 'base64'));

    // Switch to Speed & 3-Mode Switch in Light Theme for screenshot 2
    await opt.eval(`Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('Speed')).click()`);
    await new Promise((r) => setTimeout(r, 250));
    const lightShot = await opt.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, '02-dashboard-light.png'), Buffer.from(lightShot.data, 'base64'));

    // Reset back to factory defaults
    await opt.eval(`document.getElementById('resetAllBtn').click()`);
    await opt.eval(`document.getElementById('modalConfirmBtn').click()`);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(optErrors.length, 0, `Options console errors: ${optErrors.join('; ')}`);
    await browserCdp.send('Target.closeTarget', { targetId: optTargetId });
    opt.close();

    // 3. Test Popup Page (including 3-Mode Speed Switch)
    const popupUrl = `chrome-extension://${extId}/src/popup/popup.html`;
    const { client: pop, targetId: popTargetId } = await openTab(popupUrl, 392, 600);
    const popErrors = [];
    pop.on('Runtime.exceptionThrown', (p) => popErrors.push(JSON.stringify(p)));

    assert.equal(await pop.eval(`document.getElementById('activeCountPill').textContent`), '36');
    await pop.eval(`document.querySelectorAll('#popupSpeedModes .mode-pill-btn')[1].click()`);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(await pop.eval(`document.querySelectorAll('#popupSpeedModes .mode-pill-btn')[1].classList.contains('active')`), true);

    await pop.eval(`(() => {
      const s = document.getElementById('shortcutSearch');
      s.value = 'speed';
      s.dispatchEvent(new Event('input'));
    })()`);
    const filteredCount = Number(await pop.eval(`document.getElementById('activeCountPill').textContent`));
    assert.ok(filteredCount > 0 && filteredCount < 36, `Expected filtered count < 36, got ${filteredCount}`);

    await pop.eval(`(() => {
      const s = document.getElementById('shortcutSearch');
      s.value = '';
      s.dispatchEvent(new Event('input'));
    })()`);
    await pop.eval(`document.getElementById('themeBtn').click()`);
    await new Promise((r) => setTimeout(r, 200));
    await pop.eval(`document.getElementById('themeBtn').click()`);
    await new Promise((r) => setTimeout(r, 200));
    const popupShot = await pop.send('Page.captureScreenshot', { format: 'png' });
    assert.equal(popErrors.length, 0, `Popup console errors: ${popErrors.join('; ')}`);
    await browserCdp.send('Target.closeTarget', { targetId: popTargetId });
    pop.close();

    // 4. Test page-bridge.js + hud.js + player-overlay.js on Mock YouTube Player in Chrome
    mockServer = await startMockServer();
    const watchUrl = `http://127.0.0.1:${mockServer.port}/watch?v=demo123`;
    const { client: yt, targetId: ytTargetId } = await openTab(watchUrl, 1280, 800);

    const bridgeCode = fs.readFileSync(path.join(ROOT_DIR, 'src/content/page-bridge.js'), 'utf8');
    const actionsCode = fs.readFileSync(path.join(ROOT_DIR, 'src/shared/actions.js'), 'utf8');
    const shortcutsCode = fs.readFileSync(path.join(ROOT_DIR, 'src/shared/shortcuts.js'), 'utf8');
    const storageCode = fs.readFileSync(path.join(ROOT_DIR, 'src/shared/storage.js'), 'utf8');
    const hudCode = fs.readFileSync(path.join(ROOT_DIR, 'src/content/hud.js'), 'utf8');
    const overlayCode = fs.readFileSync(path.join(ROOT_DIR, 'src/content/player-overlay.js'), 'utf8');

    await yt.eval(bridgeCode);
    await yt.eval(actionsCode);
    await yt.eval(shortcutsCode);
    await yt.eval(storageCode);
    await yt.eval(hudCode);
    await yt.eval(overlayCode);

    const overlayResults = await yt.eval(`(() => {
      const settings = window.YTKC.getDefaultSettings();
      function dispatch(command, payload = {}) {
        let out = null;
        const id = 'test_' + Math.random();
        const listener = (e) => { if (e.detail && e.detail.id === id) out = e.detail.result; };
        window.addEventListener('ytkc:res', listener);
        window.dispatchEvent(new CustomEvent('ytkc:req', { detail: { id, command, payload } }));
        window.removeEventListener('ytkc:res', listener);
        return out;
      }

      window.YTKC.initPlayerOverlay({
        getSettings: () => settings,
        runAction: (id) => {
          const act = window.YTKC.ACTION_MAP[id];
          const b = settings.bindings[id];
          const p = Object.assign({}, b?.params || {}, act?.qualityLevel ? { quality: act.qualityLevel } : {});
          return dispatch(id, p);
        },
        getState: () => dispatch('getState', {}).state,
        setSpeedMode: (idx) => {
          settings.speedModes.activeIndex = idx;
          const r = settings.speedModes.modes[idx];
          return dispatch('setSpeed', { rate: r });
        },
        setViewMode: (mode) => dispatch('setViewMode', { mode })
      });

      const playerBtn = document.querySelector('[data-ytkc-player-btn="true"]');
      const hasBtn = Boolean(playerBtn);
      playerBtn.click(); // Open quick shortcuts panel on video!

      const menuHost = document.getElementById('ytkc-player-menu-host');
      const sr = menuHost && menuHost.shadowRoot;
      const modeBtns = sr ? Array.from(sr.querySelectorAll('.ytkc-mode-btn')) : [];
      modeBtns[1].click(); // Click Mode 2 (1.5x) inside the video menu!
      const speedAfterModeClick = document.querySelector('video').playbackRate;
      const activeModeText = sr.querySelector('.ytkc-mode-btn.active')?.textContent || '';

      // Click Play/Pause button inside the video menu
      const actionBtns = Array.from(sr.querySelectorAll('.ytkc-action-btn'));
      actionBtns[0].click();
      const pausedAfterClick = document.querySelector('video').paused;

      // Test Quality Step Up (720p -> 1080p) and 2K (1440p) click inside On-Video Menu!
      const stepUpRes = dispatch('qualityUp'); // 720p -> 1080p
      const q2kBtn = Array.from(sr.querySelectorAll('.ytkc-q-btn')).find((b) => b.textContent.includes('2K'));
      q2kBtn.click();
      const qualityAfter2k = dispatch('getState', {}).state.qualityLabel;
      const feedbackAfter2k = sr.querySelector('.ytkc-feedback.show')?.textContent || '';

      // Verify 4K button is disabled when max quality is 2K (1440p)
      const q4kBtn = Array.from(sr.querySelectorAll('.ytkc-q-btn')).find((b) => b.textContent.includes('4K'));
      const q4kDisabled = q4kBtn.disabled;

      // Test 3-Mode View Switch
      const view1 = dispatch('cycleViewModes'); // Default -> Theater
      const view2 = dispatch('cycleViewModes'); // Theater -> Fullscreen

      // Test clicking outside the menu closes it cleanly ("pop down")
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      const menuOpenAfterOutsideClick = Boolean(document.getElementById('ytkc-player-menu-host')?.parentNode);
      // Re-open for screenshot showcase
      playerBtn.click();

      return {
        hasBtn,
        menuOpen: Boolean(menuHost && menuHost.parentNode),
        menuOpenAfterOutsideClick,
        speedAfterModeClick,
        activeModeText,
        pausedAfterClick,
        stepUpRes,
        qualityAfter2k,
        feedbackAfter2k,
        q4kDisabled,
        view1,
        view2
      };
    })()`);

    assert.equal(overlayResults.hasBtn, true);
    assert.equal(overlayResults.menuOpen, true);
    assert.equal(overlayResults.menuOpenAfterOutsideClick, false, 'Clicking outside menu must close it');
    assert.equal(overlayResults.speedAfterModeClick, 1.5);
    assert.match(overlayResults.activeModeText, /1\.5x.*Enabled/);
    assert.equal(overlayResults.pausedAfterClick, false);
    assert.equal(overlayResults.stepUpRes.value, '1080p');
    assert.equal(overlayResults.qualityAfter2k, '2K (1440p)');
    assert.match(overlayResults.feedbackAfter2k, /Quality: 2K \(1440p\)/);
    assert.equal(overlayResults.q4kDisabled, true);
    assert.equal(overlayResults.view1.value, 'Theater Mode');

    // Capture Screenshot 3: Showcase with In-Video Quick Menu + Popup!
    const menuShot = await yt.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: 960, height: 540, scale: 1 }
    });
    await browserCdp.send('Target.closeTarget', { targetId: ytTargetId });
    yt.close();

    const showcaseHtml = `<!DOCTYPE html>
<html>
<head>
<style>
  body {
    margin: 0; width: 1280px; height: 800px; overflow: hidden;
    background: radial-gradient(circle at 20% 20%, #1c192b 0%, #0b0d12 70%);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    color: #f8fafc;
    display: flex; align-items: center; justify-content: center; gap: 36px; padding: 36px; box-sizing: border-box;
  }
  .player-frame {
    width: 760px; border-radius: 16px; overflow: hidden;
    border: 1px solid rgba(255,255,255,0.16);
    box-shadow: 0 28px 70px rgba(0,0,0,0.65);
    background: #111;
  }
  .popup-frame {
    width: 392px; height: 600px; border-radius: 16px; overflow: hidden;
    border: 1px solid rgba(255,255,255,0.16);
    box-shadow: 0 28px 70px rgba(0,0,0,0.65);
    background: #0b0d12;
  }
  img { display: block; width: 100%; height: auto; }
</style>
</head>
<body>
  <div class="player-frame">
    <img src="data:image/png;base64,${menuShot.data}" />
  </div>
  <div class="popup-frame">
    <img src="data:image/png;base64,${popupShot.data}" />
  </div>
</body>
</html>`;
    const showcasePath = path.join(SCREENSHOT_DIR, '_showcase.html');
    fs.writeFileSync(showcasePath, showcaseHtml, 'utf8');
    const { client: sc, targetId: scTargetId } = await openTab('file:///' + showcasePath.replace(/\\/g, '/'), 1280, 800);
    await new Promise((r) => setTimeout(r, 500));
    const scShot = await sc.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, '03-popup-and-hud.png'), Buffer.from(scShot.data, 'base64'));
    await browserCdp.send('Target.closeTarget', { targetId: scTargetId });
    sc.close();
    fs.unlinkSync(showcasePath);

    // Small promo tile 440x280 with updated easy shortcuts
    const iconData = fs.readFileSync(path.join(ROOT_DIR, 'assets/icons/icon128.png')).toString('base64');
    const promoHtml = `<!DOCTYPE html>
<html>
<head>
<style>
  body {
    margin: 0; width: 440px; height: 280px; overflow: hidden;
    background: radial-gradient(circle at 80% 20%, rgba(255,46,76,0.28), transparent 55%),
                linear-gradient(135deg, #131824 0%, #090b10 100%);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    color: #f8fafc; display: flex; flex-direction: column; justify-content: center; padding: 28px; box-sizing: border-box; gap: 16px;
  }
  .top { display: flex; align-items: center; gap: 14px; }
  .top img { width: 54px; height: 54px; border-radius: 14px; }
  h1 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
  p { margin: 2px 0 0; font-size: 13px; color: #94a3b8; }
  .keys { display: flex; gap: 8px; flex-wrap: wrap; }
  .pill { padding: 6px 10px; border-radius: 8px; background: #1e2433; border: 1px solid #323b4f; font-size: 12px; font-weight: 600; }
  .pill span { color: #ff4762; }
</style>
</head>
<body>
  <div class="top">
    <img src="data:image/png;base64,${iconData}" />
    <div>
      <h1>YT KeyControl</h1>
      <p>Easy Non-Conflicting Shortcuts for YouTube</p>
    </div>
  </div>
  <div class="keys">
    <div class="pill"><span>S</span> 3-Mode Speed</div>
    <div class="pill"><span>Q</span> On-Video Menu</div>
    <div class="pill"><span>Z / X</span> Seek ±10s</div>
    <div class="pill"><span>[ / ]</span> Speed Step</div>
  </div>
</body>
</html>`;
    const promoPath = path.join(SCREENSHOT_DIR, '_promo.html');
    fs.writeFileSync(promoPath, promoHtml, 'utf8');
    const { client: pr, targetId: prTargetId } = await openTab('file:///' + promoPath.replace(/\\/g, '/'), 440, 280);
    await new Promise((r) => setTimeout(r, 400));
    const prShot = await pr.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, 'promo-small-440x280.png'), Buffer.from(prShot.data, 'base64'));
    await browserCdp.send('Target.closeTarget', { targetId: prTargetId });
    pr.close();
    fs.unlinkSync(promoPath);

    browserCdp.close();
    console.log('All real-Chrome E2E tests passed and CWS/Edge screenshots generated!');
  } finally {
    if (mockServer) mockServer.server.close();
    chrome.kill();
    await new Promise((r) => setTimeout(r, 800));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (_) {}
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
