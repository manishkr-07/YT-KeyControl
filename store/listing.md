# Chrome Web Store & Microsoft Edge Listing — YT KeyControl – YouTube Shortcuts

## Store Metadata
- **Name:** YT KeyControl – YouTube Shortcuts
- **Short Name:** YT KeyControl
- **Short Description (119 / 132 chars):**
  Control YouTube playback, custom speeds, volume, captions, views, and quality presets with customizable keyboard shortcuts.
- **Category:** Productivity
- **Language:** English

---

## Full Store Description

Take full command of YouTube without reaching for your mouse or clicking through player menus. **YT KeyControl** is a lightweight, privacy-first Manifest V3 extension that lets you customize keyboard shortcuts for nearly every YouTube control.

### Key Features

- **Playback & Navigation:** Play/Pause, customizable Seek Forward/Backward intervals (1–300s), Restart Video, Frame-by-Frame stepping, Next/Previous Video, and Loop toggle.
- **Speed & Custom Presets:** Increase or decrease playback speed by custom increments, reset to 1.0x, or jump straight to three customizable speed presets (e.g. `1.25x`, `1.5x`, `2.0x`, up to `4.0x`).
- **Audio & Volume:** Mute/unmute and adjust volume up or down in custom percentage steps.
- **View & Player Modes:** Toggle Captions/Subtitles, Fullscreen, Theater Mode, Miniplayer, and Picture-in-Picture (PiP).
- **Video Quality Controls:** Use 1-key shortcuts to cycle your **3-Mode Quality Switch** (`H`), step quality one rung up/down (`E` / `D`), or switch to Auto (`A`), 360p, 720p, 1080p, 2K (1440p), and 4K (2160p).
- **Timestamp Sharing:** Copy a direct YouTube URL at the current playback second with one shortcut.
- **On-Screen HUD Feedback:** Crisp, non-intrusive overlay inside the video player (even in fullscreen) confirming every shortcut action.

### Smart Shortcut Customization

- **Interactive Key Recorder:** Click any shortcut in the dashboard and press your preferred key combination.
- **Conflict & Duplicate Detection:** Automatically detects duplicate assignments (with one-click Swap or Replace), warns when a binding overrides a built-in YouTube shortcut, and flags browser-reserved keys.
- **Zero-Conflict Defaults:** Out-of-the-box shortcuts use safe `Alt+...` combinations designed to avoid colliding with YouTube's native keys or browser shortcuts.
- **Input-Safe:** Automatically pauses shortcut interception whenever you type in YouTube search, comments, or live chat.
- **Light & Dark Themes:** Matches your system theme or lets you pick Light or Dark manually.
- **Auto-Save, Backup & Reset:** Preferences sync automatically via Chrome Storage, with JSON export/import and one-click reset to defaults.

### Honest Quality & Playback Behavior

YT KeyControl checks each video's available resolution ladder before applying quality changes. If a requested tier (such as 2K or 4K) is not offered by the current video—or during ads or Shorts—YT KeyControl notifies you honestly instead of faking a switch.

### Privacy First

- Zero analytics, zero tracking, zero ads, and zero external network requests.
- Minimal permissions (`storage` and `activeTab`), scoped strictly to `https://www.youtube.com/*`.

### Disclaimer

YT KeyControl is an independent browser extension and is not affiliated with, endorsed by, or sponsored by YouTube or Google LLC.

---

## Chrome Web Store & Microsoft Edge Add-ons Submission Notes

- **Edge Store Logo:** `store/edge-logo-300x300.png` (300x300 px)
- **Screenshots:** `store/screenshots/01-dashboard-dark.png` through `04-preferences-light.png` (1280x800 px)
- **Small Promotional Tile:** `store/screenshots/promo-small-440x280.png` (440x280 px)
- **Privacy Policy URL (Required on Partner Center):** Host `store/privacy-policy.md` (e.g. via GitHub Pages or your website) and paste the HTTPS URL into the Privacy Policy field.
- **Certification Testing Notes (For Edge / Chrome Reviewers):**
  1. Install the extension and open any public video on `https://www.youtube.com/watch`.
  2. Click the **YT KeyControl** button directly in the YouTube player control bar (or press `Q`) to open the on-video quick shortcuts & 3-mode switch panel.
  3. Press `S` to cycle the 3-Mode Speed Switch, `V` to cycle the 3-Mode View Switch, `Z` / `X` to seek ±10s, `[` / `]` to adjust speed, or `Shift + K` to play/pause.
  4. Click the toolbar icon to open the popup or **Customize Shortcuts & Settings** to configure custom keys, test strict duplicate rejection, and switch Light/Dark themes.

- **Single Purpose Description:**
  Allow users to control YouTube video playback, speed, audio, player views, and video quality using customizable keyboard shortcuts and an on-video quick menu.

- **`storage` permission justification:**
  Used exclusively to save and sync the user's custom keyboard shortcut bindings, speed/seek parameters, theme, and HUD overlay preferences across browser sessions via `chrome.storage.sync`.

- **`activeTab` permission justification:**
  Used only when the user clicks the extension toolbar icon to open the popup, allowing the popup to display the active YouTube video's current speed, volume, captions, and quality status and execute quick-control clicks on that active tab.

- **Host access (`https://www.youtube.com/*` in `content_scripts`):**
  Required to listen for user-configured keyboard shortcuts on YouTube Watch and Shorts pages, interact with the YouTube HTML5 video player, and display the on-screen HUD overlay.

- **Remote code usage:**
  No. YT KeyControl does not load or execute any remote JavaScript, WebAssembly, or external configuration files.
