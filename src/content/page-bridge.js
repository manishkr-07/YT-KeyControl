/**
 * YT KeyControl - MAIN World Player Bridge
 * Runs in Chrome MV3 MAIN world on youtube.com to access YouTube's internal player API
 * cleanly without inline script injection or CSP workarounds.
 */
(function () {
  'use strict';

  if (window.__YTKC_BRIDGE_LOADED__) return;
  window.__YTKC_BRIDGE_LOADED__ = true;

  const REQ_EVENT = 'ytkc:req';
  const RES_EVENT = 'ytkc:res';

  const QUALITY_ORDER = [
    'highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'
  ];

  const QUALITY_LABELS = {
    highres: '8K',
    hd2160: '4K (2160p)',
    hd1440: '2K (1440p)',
    hd1080: '1080p',
    hd720: '720p',
    large: '480p',
    medium: '360p',
    small: '240p',
    tiny: '144p',
    auto: 'Auto'
  };

  const QUALITY_TEXT_PATTERNS = {
    highres: ['4320p', '8k'],
    hd2160: ['2160p', '4k'],
    hd1440: ['1440p', '2k'],
    hd1080: ['1080p'],
    hd720: ['720p'],
    large: ['480p'],
    medium: ['360p'],
    small: ['240p'],
    tiny: ['144p'],
    auto: ['auto']
  };

  let lastQualityUrl = '';
  let lastSelectedQuality = '';

  function isShortsPage() {
    return location.pathname.startsWith('/shorts/');
  }

  function isElementVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findActiveVideoAndPlayer() {
    // 1. Shorts active reel video
    if (isShortsPage()) {
      const shortsPlayer = document.querySelector('#shorts-player');
      const activeReel = document.querySelector('ytd-reel-video-renderer[is-active] video');
      const shortsVideo = activeReel || (shortsPlayer && shortsPlayer.querySelector('video'));
      if (shortsVideo) {
        return {
          video: shortsVideo,
          player: shortsPlayer || shortsVideo.closest('.html5-video-player')
        };
      }
    }

    // 2. Standard watch / miniplayer #movie_player
    const moviePlayer = document.querySelector('#movie_player');
    if (moviePlayer) {
      const video = moviePlayer.querySelector('video.html5-main-video') || moviePlayer.querySelector('video');
      if (video && (isElementVisible(moviePlayer) || location.pathname === '/watch')) {
        return { video, player: moviePlayer };
      }
    }

    // 3. Fallback: visible html5-main-video
    const videos = Array.from(document.querySelectorAll('video.html5-main-video, video'));
    const visible = videos.find((v) => isElementVisible(v) && (v.src || v.currentSrc || v.readyState > 0));
    if (visible) {
      return {
        video: visible,
        player: visible.closest('.html5-video-player') || moviePlayer || null
      };
    }

    return { video: null, player: null };
  }

  function formatTime(totalSeconds) {
    const secs = Math.max(0, Math.floor(totalSeconds || 0));
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${mins}:${pad(rem)}`;
  }

  function formatQualityLabel(level) {
    return QUALITY_LABELS[level] || level || 'Unknown';
  }

  function applyPlaybackSpeed(player, video, rawRate) {
    const rate = Math.round(Math.min(4.0, Math.max(0.25, rawRate)) * 100) / 100;
    let supportedNative = false;

    if (player && typeof player.getAvailablePlaybackRates === 'function') {
      try {
        const rates = player.getAvailablePlaybackRates();
        if (Array.isArray(rates) && rates.includes(rate) && typeof player.setPlaybackRate === 'function') {
          player.setPlaybackRate(rate);
          supportedNative = true;
        }
      } catch (_) {
        // Fallback to HTML5 video.playbackRate below
      }
    }

    try {
      video.playbackRate = rate;
    } catch (err) {
      return { ok: false, reason: 'Could not change playback speed on this video' };
    }

    const actual = Math.round(video.playbackRate * 100) / 100;
    return {
      ok: true,
      label: 'Speed',
      value: `${actual}x`,
      note: !supportedNative && actual > 2 ? 'Extended speed' : undefined
    };
  }

  function tryQualityViaMenu(player, targetLevel) {
    if (!player) return false;
    const settingsBtn = player.querySelector('.ytp-settings-button');
    if (!settingsBtn) return false;

    const patterns = QUALITY_TEXT_PATTERNS[targetLevel] || [targetLevel];
    let openedHere = false;

    try {
      const panel = player.querySelector('.ytp-settings-menu');
      const wasOpen = panel && panel.style.display !== 'none' && isElementVisible(panel);
      if (!wasOpen) {
        settingsBtn.click();
        openedHere = true;
      }

      const menuItems = Array.from(player.querySelectorAll('.ytp-settings-menu .ytp-menuitem'));
      const qualityItem = menuItems.find((item) => {
        const label = (item.querySelector('.ytp-menuitem-label')?.textContent || '').toLowerCase();
        const content = (item.querySelector('.ytp-menuitem-content')?.textContent || '').toLowerCase();
        return label.includes('quality') || /\b(2160p|1440p|1080p|720p|480p|360p|240p|144p|auto)\b/.test(content);
      });

      if (!qualityItem) {
        if (openedHere) settingsBtn.click();
        return false;
      }

      qualityItem.click();

      const qualityOptions = Array.from(player.querySelectorAll('.ytp-quality-menu .ytp-menuitem'));
      const match = qualityOptions.find((opt) => {
        const text = (opt.textContent || '').toLowerCase();
        return patterns.some((p) => text.includes(p));
      });

      if (match) {
        match.click();
        return true;
      }

      if (openedHere) {
        settingsBtn.click();
      }
      return false;
    } catch (_) {
      if (openedHere) {
        try { settingsBtn.click(); } catch (__) {}
      }
      return false;
    }
  }

  function getOrderedAvailableQualities(player) {
    if (!player || typeof player.getAvailableQualityLevels !== 'function') return [];
    try {
      const raw = player.getAvailableQualityLevels() || [];
      const unique = Array.from(new Set(raw));
      return unique.sort((a, b) => {
        if (a === 'auto') return 1;
        if (b === 'auto') return -1;
        const ia = QUALITY_ORDER.indexOf(a);
        const ib = QUALITY_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    } catch (_) {
      return [];
    }
  }

  function inferQualityFromVideoHeight(video, availableNonAuto) {
    const h = video && video.videoHeight ? video.videoHeight : 0;
    let target = 'hd720';
    if (h >= 2800) target = 'highres';
    else if (h >= 1900) target = 'hd2160';
    else if (h >= 1300) target = 'hd1440';
    else if (h >= 960) target = 'hd1080';
    else if (h >= 640) target = 'hd720';
    else if (h >= 420) target = 'large';
    else if (h >= 300) target = 'medium';
    else if (h >= 200) target = 'small';
    else if (h > 0) target = 'tiny';

    if (availableNonAuto.includes(target)) return target;
    return availableNonAuto[0] || target;
  }

  function setQuality(player, video, targetLevel) {
    if (!player) {
      return { ok: false, reason: 'No YouTube player found' };
    }

    if (player.classList && player.classList.contains('ad-showing')) {
      return { ok: false, reason: 'Quality cannot be changed during an ad' };
    }

    if (isShortsPage()) {
      return { ok: false, reason: 'Quality selection is unavailable on YouTube Shorts' };
    }

    const available = getOrderedAvailableQualities(player);

    if (targetLevel !== 'auto' && available.length > 0 && !available.includes(targetLevel)) {
      const maxAvailable = available.find((q) => q !== 'auto');
      const maxText = maxAvailable ? ` (max: ${formatQualityLabel(maxAvailable)})` : '';
      return {
        ok: false,
        reason: `${formatQualityLabel(targetLevel)} unavailable${maxText}`
      };
    }

    let apiAttempted = false;
    if (typeof player.setPlaybackQualityRange === 'function') {
      try {
        if (targetLevel === 'auto') {
          const nonAuto = available.filter((q) => q !== 'auto');
          const highest = nonAuto[0] || 'hd2160';
          const lowest = nonAuto[nonAuto.length - 1] || 'tiny';
          player.setPlaybackQualityRange(lowest, highest);
        } else {
          player.setPlaybackQualityRange(targetLevel, targetLevel);
        }
        apiAttempted = true;
      } catch (_) {}
    }

    if (typeof player.setPlaybackQuality === 'function') {
      try {
        player.setPlaybackQuality(targetLevel);
        apiAttempted = true;
      } catch (_) {}
    }

    if (apiAttempted) {
      lastQualityUrl = location.href;
      lastSelectedQuality = targetLevel;
      let current = targetLevel;
      try {
        if (typeof player.getPlaybackQuality === 'function') {
          current = player.getPlaybackQuality() || targetLevel;
        }
      } catch (_) {}

      return {
        ok: true,
        label: 'Quality',
        value: formatQualityLabel(targetLevel),
        quality: targetLevel === 'auto' ? 'auto' : (available.includes(current) ? current : targetLevel)
      };
    }

    const menuSuccess = tryQualityViaMenu(player, targetLevel);
    if (menuSuccess) {
      lastQualityUrl = location.href;
      lastSelectedQuality = targetLevel;
      return {
        ok: true,
        label: 'Quality',
        value: formatQualityLabel(targetLevel),
        quality: targetLevel
      };
    }

    return {
      ok: false,
      reason: 'Quality switching is not supported by this player'
    };
  }

  function stepQuality(player, video, direction) {
    if (!player) {
      return { ok: false, reason: 'No YouTube player found' };
    }
    if (player.classList && player.classList.contains('ad-showing')) {
      return { ok: false, reason: 'Quality cannot be changed during an ad' };
    }
    if (isShortsPage()) {
      return { ok: false, reason: 'Quality selection is unavailable on YouTube Shorts' };
    }

    const availableNonAuto = getOrderedAvailableQualities(player).filter((q) => q !== 'auto');
    if (availableNonAuto.length === 0) {
      return { ok: false, reason: 'No selectable quality levels on this video' };
    }

    let current = '';
    if (lastQualityUrl === location.href && lastSelectedQuality && lastSelectedQuality !== 'auto') {
      current = lastSelectedQuality;
    } else if (typeof player.getPlaybackQuality === 'function') {
      try {
        current = player.getPlaybackQuality() || '';
      } catch (_) {}
    }

    let idx = availableNonAuto.indexOf(current);
    if (idx === -1) {
      const inferred = inferQualityFromVideoHeight(video, availableNonAuto);
      idx = availableNonAuto.indexOf(inferred);
      if (idx === -1) idx = 0;
    }

    if (direction > 0) {
      if (idx <= 0) {
        return {
          ok: false,
          reason: `Already at max quality (${formatQualityLabel(availableNonAuto[0])})`
        };
      }
      return setQuality(player, video, availableNonAuto[idx - 1]);
    }

    if (idx >= availableNonAuto.length - 1) {
      return {
        ok: false,
        reason: `Already at lowest quality (${formatQualityLabel(availableNonAuto[availableNonAuto.length - 1])})`
      };
    }
    return setQuality(player, video, availableNonAuto[idx + 1]);
  }

  function getPlayerState() {
    const { video, player } = findActiveVideoAndPlayer();
    if (!video) {
      return { hasVideo: false, isShorts: isShortsPage() };
    }

    let quality = '';
    let availableQualities = [];
    let muted = video.muted;
    let volume = Math.round((video.volume || 0) * 100);
    let captionsAvailable = false;
    let captionsOn = false;
    let title = '';

    if (player) {
      try {
        if (typeof player.getPlaybackQuality === 'function') quality = player.getPlaybackQuality();
        availableQualities = getOrderedAvailableQualities(player);
        if (lastQualityUrl === location.href && lastSelectedQuality) {
          quality = lastSelectedQuality;
        }
        if (typeof player.isMuted === 'function') muted = player.isMuted();
        if (typeof player.getVolume === 'function') volume = Math.round(player.getVolume());
        if (typeof player.getVideoData === 'function') {
          const data = player.getVideoData();
          if (data && data.title) title = data.title;
        }
      } catch (_) {}

      const ccBtn = player.querySelector('.ytp-subtitles-button');
      if (ccBtn && !ccBtn.disabled && ccBtn.style.display !== 'none') {
        captionsAvailable = true;
        captionsOn = ccBtn.getAttribute('aria-pressed') === 'true';
      }
    }

    if (!title) {
      const h1 = document.querySelector('ytd-watch-metadata h1 yt-formatted-string, #title h1');
      if (h1) title = (h1.textContent || '').trim();
    }

    const flexy = document.querySelector('ytd-watch-flexy');
    const viewMode = document.fullscreenElement
      ? 'fullscreen'
      : (flexy && flexy.hasAttribute('theater') ? 'theater' : 'default');

    return {
      hasVideo: true,
      isShorts: isShortsPage(),
      title: title || document.title.replace(/\s*-\s*YouTube$/, ''),
      paused: video.paused,
      speed: Math.round(video.playbackRate * 100) / 100,
      quality,
      qualityLabel: formatQualityLabel(quality),
      availableQualities,
      muted,
      volume,
      captionsAvailable,
      captionsOn,
      loop: Boolean(video.loop),
      viewMode,
      currentTime: Math.floor(video.currentTime || 0),
      duration: Math.floor(video.duration || 0)
    };
  }

  function executeCommand(command, payload) {
    if (command === 'getState') {
      return { ok: true, state: getPlayerState() };
    }

    const { video, player } = findActiveVideoAndPlayer();
    if (!video) {
      return { ok: false, reason: 'No active YouTube video found' };
    }

    switch (command) {
      case 'playPause': {
        if (video.paused) {
          if (player && typeof player.playVideo === 'function') player.playVideo();
          else video.play().catch(() => {});
          return { ok: true, label: 'Playback', value: 'Playing' };
        }
        if (player && typeof player.pauseVideo === 'function') player.pauseVideo();
        else video.pause();
        return { ok: true, label: 'Playback', value: 'Paused' };
      }

      case 'seekForward':
      case 'seekBackward': {
        const seconds = Number(payload && payload.seconds) || 10;
        const delta = command === 'seekForward' ? seconds : -seconds;
        const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
        const target = Math.min(duration, Math.max(0, (video.currentTime || 0) + delta));
        if (player && typeof player.seekTo === 'function') {
          player.seekTo(target, true);
        } else {
          video.currentTime = target;
        }
        const sign = delta > 0 ? `+${seconds}s` : `-${seconds}s`;
        return { ok: true, label: 'Seek', value: `${sign} (${formatTime(target)})` };
      }

      case 'restartVideo': {
        if (player && typeof player.seekTo === 'function') {
          player.seekTo(0, true);
        } else {
          video.currentTime = 0;
        }
        return { ok: true, label: 'Restarted', value: '0:00' };
      }

      case 'prevFrame':
      case 'nextFrame': {
        if (!video.paused) {
          if (player && typeof player.pauseVideo === 'function') player.pauseVideo();
          else video.pause();
        }
        const step = (command === 'nextFrame' ? 1 : -1) * (1 / 30);
        const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
        const target = Math.min(duration, Math.max(0, (video.currentTime || 0) + step));
        video.currentTime = target;
        return {
          ok: true,
          label: command === 'nextFrame' ? 'Next Frame' : 'Previous Frame',
          value: formatTime(target)
        };
      }

      case 'nextVideo': {
        if (isShortsPage()) {
          const downBtn = document.querySelector('#navigation-button-down button');
          if (downBtn) {
            downBtn.click();
            return { ok: true, label: 'Shorts', value: 'Next Short' };
          }
        }
        const nextBtn = player && player.querySelector('.ytp-next-button');
        if (nextBtn && isElementVisible(nextBtn) && nextBtn.getAttribute('aria-disabled') !== 'true') {
          nextBtn.click();
          return { ok: true, label: 'Playlist', value: 'Next Video' };
        }
        if (player && typeof player.nextVideo === 'function') {
          player.nextVideo();
          return { ok: true, label: 'Playlist', value: 'Next Video' };
        }
        return { ok: false, reason: 'No next video available' };
      }

      case 'prevVideo': {
        if (isShortsPage()) {
          const upBtn = document.querySelector('#navigation-button-up button');
          if (upBtn) {
            upBtn.click();
            return { ok: true, label: 'Shorts', value: 'Previous Short' };
          }
        }
        const prevBtn = player && player.querySelector('.ytp-prev-button');
        if (prevBtn && isElementVisible(prevBtn) && prevBtn.getAttribute('aria-disabled') !== 'true') {
          prevBtn.click();
          return { ok: true, label: 'Playlist', value: 'Previous Video' };
        }
        if (player && typeof player.previousVideo === 'function') {
          try {
            player.previousVideo();
            return { ok: true, label: 'Playlist', value: 'Previous Video' };
          } catch (_) {}
        }
        return { ok: false, reason: 'No previous video available' };
      }

      case 'toggleLoop': {
        video.loop = !video.loop;
        return { ok: true, label: 'Loop', value: video.loop ? 'On' : 'Off' };
      }

      case 'speedUp': {
        const step = Number(payload && payload.step) || 0.25;
        return applyPlaybackSpeed(player, video, video.playbackRate + step);
      }

      case 'speedDown': {
        const step = Number(payload && payload.step) || 0.25;
        return applyPlaybackSpeed(player, video, video.playbackRate - step);
      }

      case 'speedReset': {
        return applyPlaybackSpeed(player, video, 1.0);
      }

      case 'speedPreset1':
      case 'speedPreset2':
      case 'speedPreset3':
      case 'setSpeed': {
        const rate = Number(payload && payload.rate) || 1.0;
        return applyPlaybackSpeed(player, video, rate);
      }

      case 'toggleMute': {
        const isMuted = player && typeof player.isMuted === 'function' ? player.isMuted() : video.muted;
        if (isMuted) {
          if (player && typeof player.unMute === 'function') player.unMute();
          video.muted = false;
          const vol = player && typeof player.getVolume === 'function'
            ? Math.round(player.getVolume())
            : Math.round(video.volume * 100);
          return { ok: true, label: 'Audio', value: `Unmuted (${vol}%)` };
        }
        if (player && typeof player.mute === 'function') player.mute();
        video.muted = true;
        return { ok: true, label: 'Audio', value: 'Muted' };
      }

      case 'volumeUp':
      case 'volumeDown': {
        const step = Number(payload && payload.step) || 5;
        const delta = command === 'volumeUp' ? step : -step;
        const currentVol = player && typeof player.getVolume === 'function'
          ? player.getVolume()
          : video.volume * 100;
        const nextVol = Math.round(Math.min(100, Math.max(0, currentVol + delta)));

        if (nextVol > 0 && (video.muted || (player && typeof player.isMuted === 'function' && player.isMuted()))) {
          if (player && typeof player.unMute === 'function') player.unMute();
          video.muted = false;
        }
        if (player && typeof player.setVolume === 'function') {
          player.setVolume(nextVol);
        }
        video.volume = nextVol / 100;
        return { ok: true, label: 'Volume', value: `${nextVol}%` };
      }

      case 'toggleCaptions': {
        const ccBtn = player && player.querySelector('.ytp-subtitles-button');
        if (!ccBtn || ccBtn.disabled || ccBtn.style.display === 'none' || !isElementVisible(ccBtn)) {
          return { ok: false, reason: 'No captions available for this video' };
        }
        ccBtn.click();
        const isOn = ccBtn.getAttribute('aria-pressed') === 'true';
        return { ok: true, label: 'Captions', value: isOn ? 'On' : 'Off' };
      }

      case 'toggleFullscreen': {
        const fsBtn = player && player.querySelector('.ytp-fullscreen-button');
        if (fsBtn && isElementVisible(fsBtn)) {
          fsBtn.click();
          const entering = !document.fullscreenElement;
          return { ok: true, label: 'Fullscreen', value: entering ? 'Entered' : 'Exited' };
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
          return { ok: true, label: 'Fullscreen', value: 'Exited' };
        }
        const target = player || video;
        if (target && typeof target.requestFullscreen === 'function') {
          target.requestFullscreen().catch(() => {});
          return { ok: true, label: 'Fullscreen', value: 'Requested' };
        }
        return { ok: false, reason: 'Fullscreen unavailable on this player' };
      }

      case 'cycleViewModes': {
        const flexy = document.querySelector('ytd-watch-flexy');
        const fsBtn = player && player.querySelector('.ytp-fullscreen-button');
        const sizeBtn = player && player.querySelector('.ytp-size-button');
        const isFullscreen = Boolean(document.fullscreenElement);
        const isTheater = Boolean(flexy && flexy.hasAttribute('theater'));

        if (isShortsPage()) {
          if (isFullscreen) {
            document.exitFullscreen().catch(() => {});
            return { ok: true, label: 'View Mode', value: 'Default View', viewMode: 'default' };
          }
          if (fsBtn && isElementVisible(fsBtn)) {
            fsBtn.click();
            return { ok: true, label: 'View Mode', value: 'Fullscreen', viewMode: 'fullscreen' };
          }
          return { ok: false, reason: 'View mode toggle unavailable on Shorts' };
        }

        // 3-Mode View Cycle: Default (1/3) -> Theater (2/3) -> Fullscreen (3/3) -> Default
        if (!isFullscreen && !isTheater) {
          if (sizeBtn && isElementVisible(sizeBtn)) {
            sizeBtn.click();
            return { ok: true, label: 'View Mode (2/3)', value: 'Theater Mode', viewMode: 'theater' };
          }
          if (fsBtn && isElementVisible(fsBtn)) {
            fsBtn.click();
            return { ok: true, label: 'View Mode', value: 'Fullscreen', viewMode: 'fullscreen' };
          }
          return { ok: false, reason: 'Theater and Fullscreen controls unavailable' };
        }

        if (!isFullscreen && isTheater) {
          if (fsBtn && isElementVisible(fsBtn)) {
            fsBtn.click();
            return { ok: true, label: 'View Mode (3/3)', value: 'Fullscreen', viewMode: 'fullscreen' };
          }
          if (sizeBtn && isElementVisible(sizeBtn)) {
            sizeBtn.click();
            return { ok: true, label: 'View Mode (1/3)', value: 'Default View', viewMode: 'default' };
          }
          return { ok: false, reason: 'Fullscreen button unavailable' };
        }

        // Currently fullscreen -> return cleanly to Default View
        if (fsBtn && isElementVisible(fsBtn)) {
          fsBtn.click();
        } else if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        if (isTheater && sizeBtn) {
          setTimeout(() => {
            try {
              const f = document.querySelector('ytd-watch-flexy');
              if (f && f.hasAttribute('theater')) sizeBtn.click();
            } catch (_) {}
          }, 80);
        }
        return { ok: true, label: 'View Mode (1/3)', value: 'Default View', viewMode: 'default' };
      }

      case 'setViewMode': {
        const targetMode = (payload && payload.mode) || 'default';
        const flexy = document.querySelector('ytd-watch-flexy');
        const fsBtn = player && player.querySelector('.ytp-fullscreen-button');
        const sizeBtn = player && player.querySelector('.ytp-size-button');
        const isFullscreen = Boolean(document.fullscreenElement);
        const isTheater = Boolean(flexy && flexy.hasAttribute('theater'));

        if (targetMode === 'fullscreen') {
          if (!isFullscreen) {
            if (fsBtn && isElementVisible(fsBtn)) fsBtn.click();
            else if ((player || video).requestFullscreen) (player || video).requestFullscreen().catch(() => {});
          }
          return { ok: true, label: 'View Mode', value: 'Fullscreen', viewMode: 'fullscreen' };
        }

        if (targetMode === 'theater') {
          if (isShortsPage()) return { ok: false, reason: 'Theater mode unavailable on Shorts' };
          if (isFullscreen && document.exitFullscreen) document.exitFullscreen().catch(() => {});
          if (!isTheater && sizeBtn) {
            if (isFullscreen) setTimeout(() => { try { sizeBtn.click(); } catch (_) {} }, 80);
            else sizeBtn.click();
          }
          return { ok: true, label: 'View Mode', value: 'Theater Mode', viewMode: 'theater' };
        }

        // targetMode === 'default'
        if (isFullscreen && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        if (isTheater && sizeBtn) {
          if (isFullscreen) setTimeout(() => { try { sizeBtn.click(); } catch (_) {} }, 80);
          else sizeBtn.click();
        }
        return { ok: true, label: 'View Mode', value: 'Default View', viewMode: 'default' };
      }

      case 'toggleTheater': {
        if (isShortsPage()) {
          return { ok: false, reason: 'Theater mode unavailable on Shorts' };
        }
        if (document.fullscreenElement) {
          return { ok: false, reason: 'Exit fullscreen before toggling Theater mode' };
        }
        const sizeBtn = player && player.querySelector('.ytp-size-button');
        if (!sizeBtn || !isElementVisible(sizeBtn)) {
          return { ok: false, reason: 'Theater mode button unavailable' };
        }
        sizeBtn.click();
        const flexy = document.querySelector('ytd-watch-flexy');
        const isTheater = flexy && flexy.hasAttribute('theater');
        return { ok: true, label: 'View', value: isTheater ? 'Theater Mode' : 'Default View' };
      }

      case 'toggleMiniplayer': {
        if (isShortsPage()) {
          return { ok: false, reason: 'Miniplayer unavailable on Shorts' };
        }
        const miniBtn = player && player.querySelector('.ytp-miniplayer-button');
        if (!miniBtn || !isElementVisible(miniBtn)) {
          return { ok: false, reason: 'Miniplayer button unavailable' };
        }
        miniBtn.click();
        return { ok: true, label: 'View', value: 'Toggled Miniplayer' };
      }

      case 'togglePip': {
        if (!document.pictureInPictureEnabled || video.disablePictureInPicture) {
          return { ok: false, reason: 'Picture-in-Picture is disabled or unsupported' };
        }
        if (document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {});
          return { ok: true, label: 'Picture-in-Picture', value: 'Exited' };
        }
        video.requestPictureInPicture().catch(() => {});
        return { ok: true, label: 'Picture-in-Picture', value: 'Entered' };
      }

      case 'qualityUp':
        return stepQuality(player, video, 1);

      case 'qualityDown':
        return stepQuality(player, video, -1);

      case 'qualityAuto':
      case 'quality360':
      case 'quality720':
      case 'quality1080':
      case 'quality1440':
      case 'quality2160':
      case 'setQuality': {
        const map = {
          qualityAuto: 'auto',
          quality360: 'medium',
          quality720: 'hd720',
          quality1080: 'hd1080',
          quality1440: 'hd1440',
          quality2160: 'hd2160'
        };
        const level = (payload && payload.quality) || map[command] || 'auto';
        return setQuality(player, video, level);
      }

      case 'copyTimestampUrl': {
        const secs = Math.floor(video.currentTime || 0);
        const url = new URL(location.href);
        if (url.pathname === '/watch') {
          url.searchParams.set('t', `${secs}s`);
        }
        return {
          ok: true,
          copyText: url.toString(),
          label: 'Timestamp URL',
          value: formatTime(secs)
        };
      }

      default:
        return { ok: false, reason: `Unknown command: ${command}` };
    }
  }

  window.addEventListener(REQ_EVENT, (event) => {
    const detail = event && event.detail;
    if (!detail || !detail.id || !detail.command) return;

    const result = executeCommand(detail.command, detail.payload || {});
    window.dispatchEvent(new CustomEvent(RES_EVENT, {
      detail: { id: detail.id, result }
    }));
  });
})();
