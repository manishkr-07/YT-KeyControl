# Privacy Policy for YT KeyControl

**Effective Date:** December 14, 2026

YT KeyControl is committed to protecting your privacy. This Privacy Policy explains how YT KeyControl handles user data.

## 1. Data Collection
YT KeyControl **does not collect, store on external servers, sell, or share any personal information, browsing history, YouTube watch history, search queries, or usage analytics**.

## 2. Local & Synced Preferences
All user settings—including custom keyboard shortcut bindings, playback speed presets, seek intervals, theme preference, and on-screen HUD settings—are stored locally in your browser using the Extension `storage` API (`chrome.storage.sync`). If you are signed into Chrome or Microsoft Edge with profile Sync enabled, your browser synchronizes these preferences across your own signed-in profiles using your browser vendor's built-in sync infrastructure.

## 3. Permissions Used
- **`storage`**: Saves your shortcut and UI preferences.
- **`activeTab`**: Accessed solely when you explicitly open the YT KeyControl popup so it can show current video status (such as playback speed and volume) on the active YouTube tab.
- **YouTube (`https://www.youtube.com/*`) content script access**: Runs locally in your browser to detect your configured keyboard shortcuts while watching YouTube and control the video player.

## 4. Network Requests & Third Parties
YT KeyControl makes **zero** external network requests, embeds **no** third-party SDKs or analytics scripts, and executes **no** remote code.

## 5. Contact
If you have questions about this Privacy Policy, please contact the developer via the support link on the YT KeyControl Chrome Web Store listing.
