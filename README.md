# YT KeyControl – YouTube Shortcuts

A modern, lightweight **Chrome Extension (Manifest V3)** for controlling YouTube using customizable keyboard shortcuts.

## Features

- **Playback & Navigation:** Play/Pause, customizable Seek Forward/Backward (`1–300s`), Restart Video (`0:00`), Previous/Next Frame, Previous/Next Video, and Loop toggle.
- **Speed & Custom Presets:** Increase/decrease playback speed by custom increments, reset to `1.0x`, and trigger 3 customizable speed presets (defaults: `1.25x`, `1.5x`, `2.0x`; range `0.25x–4.0x`).
- **Audio & Volume:** Mute/Unmute and Volume Up/Down by customizable percentage steps.
- **View & Player:** Captions toggle, Fullscreen, Theater Mode, Miniplayer, and Picture-in-Picture.
- **Video Quality:** 1-key shortcuts for **3-Mode Quality Switch** (`H`), **Step Up / Down** (`E` / `D`), and **Auto** (`A`), plus 360p, 720p, 1080p, 2K (1440p), and 4K (2160p) with honest unavailability reporting.
- **Utilities:** Copy shareable YouTube URL at the current timestamp.
- **Conflict & Duplicate Detection:** Real-time detection of duplicate shortcuts (with Swap / Replace resolution), YouTube native shortcut override warnings, and browser-reserved shortcut warnings.
- **On-Screen HUD:** Isolated Shadow DOM toast inside the video player (works in Fullscreen).
- **Light & Dark Themes:** System auto-detection plus manual Light/Dark switching.
- **SPA-Ready:** Handles YouTube single-page navigation (`yt-navigate-finish`, `yt-page-data-updated`, `popstate`) and ignores keyboard input while typing in search, comments, or live chat.

## Project Structure

```text
manifest.json
assets/icons/            # Extension icons (SVG source + 16/32/48/128 PNGs)
src/
  background/            # MV3 service worker (install/update initialization)
  shared/                # Actions schema, shortcut normalizer, Chrome Storage, theme & UI helpers
  content/               # MAIN-world YouTube player bridge, Shadow DOM HUD, ISOLATED content script
  popup/                 # Modern toolbar popup UI
  options/               # Dedicated shortcut management & settings dashboard
scripts/                 # Packaging script for Chrome Web Store ZIP
store/                   # CWS listing copy, privacy policy, and store screenshots
tests/                   # Automated unit tests & Chrome integration checks
```

## Load Unpacked in Chrome (Testing)

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this project root folder (`YT KeyController`).
- **3-Mode Speed & View Switches:** Press `S` to cycle through 3 customizable speed modes (with live active-mode highlight in the player menu, popup, and settings) and `V` to cycle Default / Theater / Fullscreen view modes.
- **On-Video Quick Shortcuts Button:** Adds one clean control button inside every YouTube video player (and Shorts) that opens an interactive quick shortcuts & 3-mode switch panel (`Q`).
- **Strict Duplicate Prevention:** Attempting to assign an already-used shortcut fails immediately with clear instructions and options to **Force Enable & Disable Other**, **Swap Shortcuts**, or **Pick Another Key**.
- **Load unpacked testing:** Open `https://www.youtube.com/` and try `S` (3-Mode Speed), `Q` (On-Video Menu), `Z`/`X` (Seek ±10s), `[`/`]`/`\` (Speed Step/Reset), `Shift+K` (Play/Pause), or click the extension icon to open the popup and Settings dashboard.

## Run Tests & Package

```powershell
# Run unit tests (Node 24+)
node --test tests/unit.test.js

# Build Chrome Web Store upload ZIP
powershell -ExecutionPolicy Bypass -File scripts/build-zip.ps1
```
