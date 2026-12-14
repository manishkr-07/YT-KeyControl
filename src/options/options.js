/**
 * YT KeyControl - Settings Dashboard Controller
 */
(function () {
  'use strict';

  const YTKC = window.YTKC;
  if (!YTKC) return;

  const els = {
    navList: document.getElementById('navList'),
    statActive: document.getElementById('statActive'),
    statDuplicates: document.getElementById('statDuplicates'),
    statOverrides: document.getElementById('statOverrides'),
    sectionTitle: document.getElementById('sectionTitle'),
    sectionSubtitle: document.getElementById('sectionSubtitle'),
    searchBox: document.getElementById('searchBox'),
    searchInput: document.getElementById('searchInput'),
    resetAllBtn: document.getElementById('resetAllBtn'),
    globalConflictAlert: document.getElementById('globalConflictAlert'),
    globalConflictSummary: document.getElementById('globalConflictSummary'),
    filterDuplicatesBtn: document.getElementById('filterDuplicatesBtn'),
    shortcutsView: document.getElementById('shortcutsView'),
    preferencesView: document.getElementById('preferencesView'),
    aboutView: document.getElementById('aboutView'),
    prefEnabled: document.getElementById('prefEnabled'),
    themeSegmented: document.getElementById('themeSegmented'),
    prefShorts: document.getElementById('prefShorts'),
    prefPlayerButton: document.getElementById('prefPlayerButton'),
    prefHudEnabled: document.getElementById('prefHudEnabled'),
    prefHudPosition: document.getElementById('prefHudPosition'),
    prefHudDuration: document.getElementById('prefHudDuration'),
    exportBtn: document.getElementById('exportBtn'),
    importBtn: document.getElementById('importBtn'),
    importFileInput: document.getElementById('importFileInput'),
    confirmModal: document.getElementById('confirmModal'),
    modalCancelBtn: document.getElementById('modalCancelBtn'),
    modalConfirmBtn: document.getElementById('modalConfirmBtn'),
    saveToast: document.getElementById('saveToast')
  };

  let settings = YTKC.getDefaultSettings();
  let activeSection = 'all'; // 'all' | categoryId | 'preferences' | 'about' | 'conflicts'
  let recordingActionId = null;
  let pendingConflict = null; // { actionId, candidateShortcut, duplicateWith }
  let toastTimer = null;

  function showToast(text) {
    els.saveToast.textContent = text;
    els.saveToast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.saveToast.classList.remove('visible');
    }, 1800);
  }

  async function persistSettings(toastMessage) {
    settings = await YTKC.saveSettings(settings);
    if (toastMessage) showToast(toastMessage);
    renderSidebar();
    renderConflictAlert();
  }

  function renderSidebar() {
    const analysis = YTKC.analyzeConflicts(settings.bindings);
    const activeCount = Object.values(settings.bindings).filter((b) => b && b.enabled && b.shortcut).length;

    els.statActive.textContent = String(activeCount);
    els.statDuplicates.textContent = String(analysis.duplicateCount);
    els.statDuplicates.className = analysis.duplicateCount > 0 ? 'has-danger' : 'is-ok';
    els.statOverrides.textContent = String(analysis.youtubeConflictCount);

    els.navList.textContent = '';

    const navItems = [
      { id: 'all', label: 'All Shortcuts', count: YTKC.ACTIONS.length },
      ...YTKC.CATEGORIES.map((cat) => ({
        id: cat.id,
        label: cat.label,
        count: YTKC.ACTIONS.filter((a) => a.category === cat.id).length
      }))
    ];

    navItems.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-item' + (activeSection === item.id ? ' active' : '');
      btn.addEventListener('click', () => switchSection(item.id));

      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.label;

      const countSpan = document.createElement('span');
      countSpan.className = 'nav-count';
      countSpan.textContent = String(item.count);

      btn.append(labelSpan, countSpan);
      els.navList.appendChild(btn);
    });

    const divider = document.createElement('div');
    divider.className = 'nav-divider';
    els.navList.appendChild(divider);

    [
      { id: 'preferences', label: 'Preferences & HUD' },
      { id: 'about', label: 'Technical Notes & Privacy' }
    ].forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-item' + (activeSection === item.id ? ' active' : '');
      btn.textContent = item.label;
      btn.addEventListener('click', () => switchSection(item.id));
      els.navList.appendChild(btn);
    });
  }

  function renderConflictAlert() {
    const analysis = YTKC.analyzeConflicts(settings.bindings);
    if (analysis.duplicateCount === 0) {
      els.globalConflictAlert.classList.add('hidden');
      return;
    }

    const summaryParts = Object.entries(analysis.duplicates).map(([shortcut, ids]) => {
      const names = ids.map((id) => (YTKC.ACTION_MAP[id] ? YTKC.ACTION_MAP[id].label : id));
      return `${YTKC.formatShortcut(shortcut)} (${names.join(' & ')})`;
    });
    els.globalConflictSummary.textContent = summaryParts.join('; ');
    els.globalConflictAlert.classList.remove('hidden');
  }

  function switchSection(sectionId) {
    activeSection = sectionId;
    recordingActionId = null;
    pendingConflict = null;
    renderAll();
  }

  function createShortcutRow(action, analysis) {
    const binding = settings.bindings[action.id];
    const isDuplicate = analysis.duplicateActionIds.has(action.id);
    const ytConflict = analysis.youtubeConflicts[action.id];
    const browserWarn = analysis.browserWarnings[action.id];
    const isDefault =
      binding.shortcut === action.defaultShortcut &&
      binding.enabled === true &&
      (!action.param || (binding.params && binding.params[action.param.key] === action.param.default));

    const row = document.createElement('div');
    row.className = 'shortcut-row' +
      (!binding.enabled ? ' is-disabled' : '') +
      (isDuplicate ? ' has-duplicate' : '');

    // Left: Info + badges
    const main = document.createElement('div');
    main.className = 'row-main';

    const titleLine = document.createElement('div');
    titleLine.className = 'row-title-line';

    const title = document.createElement('span');
    title.className = 'row-title';
    title.textContent = action.label;
    titleLine.appendChild(title);

    if (action.experimental) {
      const expBadge = document.createElement('span');
      expBadge.className = 'badge badge-exp';
      expBadge.textContent = 'Experimental';
      titleLine.appendChild(expBadge);
    }

    const desc = document.createElement('div');
    desc.className = 'row-desc';
    desc.textContent = action.description;

    main.append(titleLine, desc);

    const badges = document.createElement('div');
    badges.className = 'row-badges';

    if (isDuplicate && binding.shortcut) {
      const others = (analysis.duplicates[binding.shortcut] || [])
        .filter((id) => id !== action.id)
        .map((id) => (YTKC.ACTION_MAP[id] ? YTKC.ACTION_MAP[id].label : id));
      const dupBadge = document.createElement('span');
      dupBadge.className = 'badge badge-danger';
      dupBadge.textContent = `Duplicate with: ${others.join(', ')}`;
      badges.appendChild(dupBadge);
    }

    if (ytConflict) {
      const ytBadge = document.createElement('span');
      ytBadge.className = 'badge badge-exp';
      ytBadge.textContent = `Overrides ${ytConflict}`;
      badges.appendChild(ytBadge);
    }

    if (browserWarn) {
      const brBadge = document.createElement('span');
      brBadge.className = 'badge badge-exp';
      brBadge.textContent = `Browser shortcut: ${browserWarn}`;
      badges.appendChild(brBadge);
    }

    if (badges.childElementCount > 0) {
      main.appendChild(badges);
    }

    // Middle: Parameter input (optional)
    const paramSlot = document.createElement('div');
    if (action.param) {
      const p = action.param;
      const wrap = document.createElement('label');
      wrap.className = 'row-param';
      wrap.textContent = `${p.label}: `;

      const input = document.createElement('input');
      input.type = 'number';
      input.min = String(p.min);
      input.max = String(p.max);
      input.step = String(p.step);
      input.value = String(binding.params ? binding.params[p.key] : p.default);
      input.setAttribute('aria-label', `${action.label} ${p.label}`);
      input.addEventListener('change', async () => {
        const val = Number(input.value);
        const clamped = Number.isFinite(val)
          ? Math.round(Math.min(p.max, Math.max(p.min, val)) * 100) / 100
          : p.default;
        input.value = String(clamped);
        settings.bindings[action.id].params = { [p.key]: clamped };
        await persistSettings(`Updated ${action.label}`);
        renderShortcutsView();
      });

      const unit = document.createElement('span');
      unit.textContent = p.unit;

      wrap.append(input, unit);
      paramSlot.appendChild(wrap);
    }

    // Right: Recorder + toggle + clear + reset
    const controls = document.createElement('div');
    controls.className = 'row-controls';

    const recBtn = document.createElement('button');
    recBtn.type = 'button';
    const isRecording = recordingActionId === action.id;
    recBtn.className = 'recorder-btn' + (isRecording ? ' is-recording' : '');
    recBtn.setAttribute('data-action-id', action.id);

    if (isRecording) {
      recBtn.textContent = 'Press keys… (Esc)';
    } else {
      YTKC.renderKeycaps(recBtn, binding.shortcut);
    }

    recBtn.addEventListener('click', () => {
      pendingConflict = null;
      recordingActionId = recordingActionId === action.id ? null : action.id;
      renderShortcutsView();
    });

    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'switch';
    toggleLabel.title = binding.enabled ? 'Disable shortcut' : 'Enable shortcut';
    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.checked = binding.enabled;
    toggleInput.addEventListener('change', async () => {
      if (toggleInput.checked && binding.shortcut) {
        const check = YTKC.checkCandidateConflict(settings.bindings, action.id, binding.shortcut);
        if (check.duplicateWith.length > 0) {
          toggleInput.checked = false;
          pendingConflict = {
            actionId: action.id,
            candidateShortcut: binding.shortcut,
            duplicateWith: check.duplicateWith,
            fromToggle: true
          };
          showToast('Enable failed: shortcut already assigned');
          renderShortcutsView();
          return;
        }
      }
      settings.bindings[action.id].enabled = toggleInput.checked;
      pendingConflict = null;
      await persistSettings(`${action.label} ${toggleInput.checked ? 'enabled' : 'disabled'}`);
      renderShortcutsView();
    });
    const toggleTrack = document.createElement('span');
    toggleTrack.className = 'switch-track';
    toggleLabel.append(toggleInput, toggleTrack);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn-ghost btn-icon';
    clearBtn.title = 'Clear shortcut';
    clearBtn.setAttribute('aria-label', `Clear shortcut for ${action.label}`);
    clearBtn.textContent = '×';
    clearBtn.disabled = !binding.shortcut;
    clearBtn.addEventListener('click', async () => {
      settings.bindings[action.id].shortcut = '';
      pendingConflict = null;
      await persistSettings(`Cleared ${action.label} shortcut`);
      renderShortcutsView();
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-ghost btn-icon';
    resetBtn.title = 'Reset to default';
    resetBtn.setAttribute('aria-label', `Reset ${action.label} to default`);
    resetBtn.textContent = '↺';
    resetBtn.disabled = isDefault;
    resetBtn.addEventListener('click', async () => {
      settings = await YTKC.resetSingleBinding(action.id);
      pendingConflict = null;
      showToast(`Reset ${action.label} to default`);
      renderAll();
    });

    controls.append(recBtn, toggleLabel, clearBtn, resetBtn);
    row.append(main, paramSlot, controls);

    // Inline Strict Duplicate Rejection & Resolution Panel
    if (pendingConflict && pendingConflict.actionId === action.id) {
      const resolver = document.createElement('div');
      resolver.className = 'conflict-resolver';
      resolver.setAttribute('role', 'alert');

      const names = pendingConflict.duplicateWith.map((d) => d.label).join(', ');
      const keyLabel = YTKC.formatShortcut(pendingConflict.candidateShortcut);

      const titleDiv = document.createElement('div');
      titleDiv.className = 'conflict-resolver-title';
      titleDiv.textContent = `Assignment Failed — "${keyLabel}" Is Already Assigned`;

      const instDiv = document.createElement('div');
      instDiv.className = 'conflict-resolver-inst';
      instDiv.textContent = `"${keyLabel}" is currently active on ${names}. Duplicate shortcuts are not allowed. Either force-enable it on "${action.label}" (which disables ${names}), swap shortcuts, or pick a different key.`;

      const btnGroup = document.createElement('div');
      btnGroup.className = 'conflict-resolver-actions';

      const forceBtn = document.createElement('button');
      forceBtn.type = 'button';
      forceBtn.className = 'btn btn-sm btn-primary';
      forceBtn.textContent = `Force Enable Here & Disable ${names}`;
      forceBtn.addEventListener('click', async () => {
        pendingConflict.duplicateWith.forEach((other) => {
          settings.bindings[other.id].enabled = false;
        });
        settings.bindings[action.id].shortcut = pendingConflict.candidateShortcut;
        settings.bindings[action.id].enabled = true;
        pendingConflict = null;
        await persistSettings(`Enabled on ${action.label}; disabled ${names}`);
        renderShortcutsView();
      });
      btnGroup.appendChild(forceBtn);

      if (!pendingConflict.fromToggle && pendingConflict.duplicateWith.length === 1) {
        const otherId = pendingConflict.duplicateWith[0].id;
        const swapBtn = document.createElement('button');
        swapBtn.type = 'button';
        swapBtn.className = 'btn btn-sm';
        swapBtn.textContent = 'Swap Shortcuts';
        swapBtn.addEventListener('click', async () => {
          const prev = settings.bindings[action.id].shortcut;
          settings.bindings[action.id].shortcut = pendingConflict.candidateShortcut;
          settings.bindings[action.id].enabled = true;
          settings.bindings[otherId].shortcut = prev;
          pendingConflict = null;
          await persistSettings('Swapped shortcuts cleanly');
          renderShortcutsView();
        });
        btnGroup.appendChild(swapBtn);
      }

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-sm';
      retryBtn.textContent = 'Pick Another Key';
      retryBtn.addEventListener('click', () => {
        pendingConflict = null;
        recordingActionId = action.id;
        renderShortcutsView();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-sm btn-ghost';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        pendingConflict = null;
        renderShortcutsView();
      });

      btnGroup.append(retryBtn, cancelBtn);
      resolver.append(titleDiv, instDiv, btnGroup);
      row.appendChild(resolver);
    }

    return row;
  }

  function createSpeedModeConfigPanel() {
    const panel = document.createElement('div');
    panel.className = 'mode-config-panel';

    const head = document.createElement('div');
    head.className = 'mode-config-head';
    const title = document.createElement('strong');
    title.textContent = '3-Mode Speed Switch Configuration';
    const hint = document.createElement('span');
    hint.textContent = `Set the 3 speeds and pick which mode is currently enabled (${YTKC.formatShortcut(settings.bindings.cycleSpeedModes?.shortcut)} cycles them).`;
    head.append(title, hint);

    const grid = document.createElement('div');
    grid.className = 'mode-config-grid';

    const modes = (settings.speedModes && settings.speedModes.modes) || [1.0, 1.5, 2.0];
    const activeIdx = settings.speedModes ? settings.speedModes.activeIndex : 0;

    modes.forEach((rate, idx) => {
      const slot = document.createElement('div');
      slot.className = 'mode-slot' + (idx === activeIdx ? ' is-active' : '');

      const top = document.createElement('div');
      top.className = 'mode-slot-top';
      const name = document.createElement('span');
      name.textContent = `Mode ${idx + 1}`;
      const badge = document.createElement('span');
      badge.className = idx === activeIdx ? 'badge badge-success' : 'badge badge-neutral';
      badge.textContent = idx === activeIdx ? 'Currently Enabled' : 'Standby';
      top.append(name, badge);

      const inputs = document.createElement('div');
      inputs.className = 'mode-slot-inputs';

      const num = document.createElement('input');
      num.type = 'number';
      num.min = '0.25';
      num.max = '4';
      num.step = '0.05';
      num.value = String(rate);
      num.setAttribute('aria-label', `Speed Mode ${idx + 1} rate`);
      num.addEventListener('change', async () => {
        const val = Number(num.value);
        const clamped = Number.isFinite(val)
          ? Math.round(Math.min(4.0, Math.max(0.25, val)) * 100) / 100
          : rate;
        num.value = String(clamped);
        settings.speedModes.modes[idx] = clamped;
        await persistSettings(`Updated Mode ${idx + 1} to ${clamped}x`);
        renderShortcutsView();
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = idx === activeIdx ? 'btn btn-sm btn-primary' : 'btn btn-sm';
      selectBtn.textContent = idx === activeIdx ? 'Enabled' : 'Set Active';
      selectBtn.disabled = idx === activeIdx;
      selectBtn.addEventListener('click', async () => {
        settings.speedModes.activeIndex = idx;
        await persistSettings(`Mode ${idx + 1} (${settings.speedModes.modes[idx]}x) enabled`);
        renderShortcutsView();
      });

      inputs.append(num, selectBtn);
      slot.append(top, inputs);
      grid.appendChild(slot);
    });

    panel.append(head, grid);
    return panel;
  }

  function createQualityModeConfigPanel() {
    const panel = document.createElement('div');
    panel.className = 'mode-config-panel';

    const head = document.createElement('div');
    head.className = 'mode-config-head';
    const title = document.createElement('strong');
    title.textContent = '3-Mode Quality Switch Configuration';
    const hint = document.createElement('span');
    hint.textContent = `Set the 3 quality modes and pick which mode is currently enabled (${YTKC.formatShortcut(settings.bindings.cycleQualityModes?.shortcut)} cycles them).`;
    head.append(title, hint);

    const grid = document.createElement('div');
    grid.className = 'mode-config-grid';

    const qOptions = [
      { value: 'auto', label: 'Auto' },
      { value: 'medium', label: '360p' },
      { value: 'large', label: '480p' },
      { value: 'hd720', label: '720p' },
      { value: 'hd1080', label: '1080p' },
      { value: 'hd1440', label: '2K (1440p)' },
      { value: 'hd2160', label: '4K (2160p)' }
    ];

    const qModes = (settings.qualityModes && settings.qualityModes.modes) || ['auto', 'hd720', 'hd1080'];
    const qActiveIdx = settings.qualityModes ? settings.qualityModes.activeIndex : 0;

    qModes.forEach((level, idx) => {
      const slot = document.createElement('div');
      slot.className = 'mode-slot' + (idx === qActiveIdx ? ' is-active' : '');

      const top = document.createElement('div');
      top.className = 'mode-slot-top';
      const name = document.createElement('span');
      name.textContent = `Mode ${idx + 1}`;
      const badge = document.createElement('span');
      badge.className = idx === qActiveIdx ? 'badge badge-success' : 'badge badge-neutral';
      badge.textContent = idx === qActiveIdx ? 'Currently Enabled' : 'Standby';
      top.append(name, badge);

      const inputs = document.createElement('div');
      inputs.className = 'mode-slot-inputs';

      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `Quality Mode ${idx + 1}`);
      qOptions.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === level) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', async () => {
        settings.qualityModes.modes[idx] = sel.value;
        await persistSettings(`Updated Quality Mode ${idx + 1} to ${YTKC.QUALITY_LABELS[sel.value] || sel.value}`);
        renderShortcutsView();
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = idx === qActiveIdx ? 'btn btn-sm btn-primary' : 'btn btn-sm';
      selectBtn.textContent = idx === qActiveIdx ? 'Enabled' : 'Set Active';
      selectBtn.disabled = idx === qActiveIdx;
      selectBtn.addEventListener('click', async () => {
        settings.qualityModes.activeIndex = idx;
        await persistSettings(`Quality Mode ${idx + 1} enabled`);
        renderShortcutsView();
      });

      inputs.append(sel, selectBtn);
      slot.append(top, inputs);
      grid.appendChild(slot);
    });

    panel.append(head, grid);
    return panel;
  }

  function renderShortcutsView() {
    const query = (els.searchInput.value || '').trim().toLowerCase();
    const analysis = YTKC.analyzeConflicts(settings.bindings);
    els.shortcutsView.textContent = '';

    const categoriesToRender = activeSection === 'all' || activeSection === 'conflicts'
      ? YTKC.CATEGORIES
      : YTKC.CATEGORIES.filter((c) => c.id === activeSection);

    let totalRendered = 0;

    categoriesToRender.forEach((cat) => {
      const matchingActions = YTKC.ACTIONS.filter((action) => {
        if (action.category !== cat.id) return false;
        if (activeSection === 'conflicts' && !analysis.duplicateActionIds.has(action.id)) return false;
        if (!query) return true;
        const binding = settings.bindings[action.id];
        const keyText = YTKC.formatShortcut(binding.shortcut).toLowerCase();
        return (
          action.label.toLowerCase().includes(query) ||
          action.description.toLowerCase().includes(query) ||
          keyText.includes(query)
        );
      });

      if (matchingActions.length === 0) return;
      totalRendered += matchingActions.length;

      const card = document.createElement('section');
      card.className = 'card';

      const header = document.createElement('div');
      header.className = 'card-header';

      const headerCopy = document.createElement('div');
      const h2 = document.createElement('h2');
      h2.textContent = cat.label;
      if (cat.experimental) {
        const b = document.createElement('span');
        b.className = 'badge badge-exp';
        b.textContent = 'Experimental';
        h2.appendChild(b);
      }
      const p = document.createElement('p');
      p.textContent = cat.description;
      headerCopy.append(h2, p);

      const countBadge = document.createElement('span');
      countBadge.className = 'badge badge-neutral';
      countBadge.textContent = `${matchingActions.length} action${matchingActions.length === 1 ? '' : 's'}`;

      header.append(headerCopy, countBadge);
      card.appendChild(header);

      if (cat.id === 'speed' && !query && activeSection !== 'conflicts') {
        card.appendChild(createSpeedModeConfigPanel());
      }
      if (cat.id === 'quality' && !query && activeSection !== 'conflicts') {
        card.appendChild(createQualityModeConfigPanel());
      }

      const rowsWrap = document.createElement('div');
      rowsWrap.className = 'shortcut-rows';
      matchingActions.forEach((action) => {
        rowsWrap.appendChild(createShortcutRow(action, analysis));
      });
      card.appendChild(rowsWrap);
      els.shortcutsView.appendChild(card);
    });

    if (totalRendered === 0) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'card empty-state';
      emptyCard.textContent = activeSection === 'conflicts'
        ? 'No duplicate shortcut conflicts found!'
        : 'No shortcuts match your search.';
      els.shortcutsView.appendChild(emptyCard);
    }
  }

  function renderPreferencesView() {
    els.prefEnabled.checked = settings.enabled;
    els.prefShorts.checked = settings.enableOnShorts;
    els.prefPlayerButton.checked = settings.showPlayerButton !== false;
    els.prefHudEnabled.checked = settings.hud.enabled;
    els.prefHudPosition.value = settings.hud.position;
    els.prefHudDuration.value = String(settings.hud.durationMs);

    const buttons = els.themeSegmented.querySelectorAll('.seg-btn');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-opt') === settings.theme);
    });
  }

  function renderAll() {
    renderSidebar();
    renderConflictAlert();

    const isPrefs = activeSection === 'preferences';
    const isAbout = activeSection === 'about';
    const isShortcutMode = !isPrefs && !isAbout;

    els.shortcutsView.classList.toggle('hidden', !isShortcutMode);
    els.preferencesView.classList.toggle('hidden', !isPrefs);
    els.aboutView.classList.toggle('hidden', !isAbout);
    els.searchBox.classList.toggle('hidden', !isShortcutMode);

    if (isPrefs) {
      els.sectionTitle.textContent = 'Preferences & On-Screen HUD';
      els.sectionSubtitle.textContent = 'Customize appearance, Shorts behavior, HUD overlay, and configuration backups.';
      renderPreferencesView();
    } else if (isAbout) {
      els.sectionTitle.textContent = 'Technical Notes & Privacy';
      els.sectionSubtitle.textContent = 'How YT KeyControl controls YouTube reliably while protecting your privacy.';
    } else if (activeSection === 'conflicts') {
      els.sectionTitle.textContent = 'Duplicate Shortcut Conflicts';
      els.sectionSubtitle.textContent = 'Resolve shortcuts assigned to multiple actions.';
      renderShortcutsView();
    } else if (activeSection === 'all') {
      els.sectionTitle.textContent = 'All Shortcuts';
      els.sectionSubtitle.textContent = 'Click any shortcut keycap to record a new key combination. Changes save automatically.';
      renderShortcutsView();
    } else {
      const cat = YTKC.CATEGORIES.find((c) => c.id === activeSection);
      els.sectionTitle.textContent = cat ? cat.label : 'Shortcuts';
      els.sectionSubtitle.textContent = cat ? cat.description : '';
      renderShortcutsView();
    }
  }

  // Global keydown listener for recording shortcuts
  window.addEventListener('keydown', async (event) => {
    if (!recordingActionId) return;

    event.preventDefault();
    event.stopPropagation();

    if (event.code === 'Escape') {
      recordingActionId = null;
      renderShortcutsView();
      return;
    }

    if (YTKC.isModifierOnlyEvent(event)) {
      return;
    }

    const candidate = YTKC.eventToShortcut(event);
    if (!candidate) return;

    const actionId = recordingActionId;
    recordingActionId = null;

    const check = YTKC.checkCandidateConflict(settings.bindings, actionId, candidate);
    if (check.duplicateWith.length > 0) {
      pendingConflict = {
        actionId,
        candidateShortcut: candidate,
        duplicateWith: check.duplicateWith,
        fromToggle: false
      };
      showToast(`Failed: ${YTKC.formatShortcut(candidate)} is already assigned`);
      renderShortcutsView();
      return;
    }

    settings.bindings[actionId].shortcut = candidate;
    settings.bindings[actionId].enabled = true;
    await persistSettings(`Saved ${YTKC.ACTION_MAP[actionId].label}: ${YTKC.formatShortcut(candidate)}`);
    renderShortcutsView();
  }, { capture: true });

  // Search & topbar controls
  els.searchInput.addEventListener('input', () => {
    if (activeSection === 'preferences' || activeSection === 'about') {
      activeSection = 'all';
    }
    renderShortcutsView();
  });

  els.filterDuplicatesBtn.addEventListener('click', () => switchSection('conflicts'));

  els.resetAllBtn.addEventListener('click', () => {
    els.confirmModal.classList.remove('hidden');
  });

  els.modalCancelBtn.addEventListener('click', () => {
    els.confirmModal.classList.add('hidden');
  });

  els.confirmModal.addEventListener('click', (e) => {
    if (e.target === els.confirmModal) {
      els.confirmModal.classList.add('hidden');
    }
  });

  els.modalConfirmBtn.addEventListener('click', async () => {
    els.confirmModal.classList.add('hidden');
    recordingActionId = null;
    pendingConflict = null;
    settings = await YTKC.resetAllSettings();
    YTKC.applyTheme(settings.theme);
    showToast('Restored all settings to defaults');
    renderAll();
  });

  // Preferences controls
  els.prefEnabled.addEventListener('change', async () => {
    settings.enabled = els.prefEnabled.checked;
    await persistSettings(settings.enabled ? 'YT KeyControl enabled' : 'YT KeyControl paused');
  });

  els.prefShorts.addEventListener('change', async () => {
    settings.enableOnShorts = els.prefShorts.checked;
    await persistSettings('Updated Shorts preference');
  });

  els.prefPlayerButton.addEventListener('change', async () => {
    settings.showPlayerButton = els.prefPlayerButton.checked;
    await persistSettings('Updated on-video button preference');
  });

  els.prefHudEnabled.addEventListener('change', async () => {
    settings.hud.enabled = els.prefHudEnabled.checked;
    await persistSettings('Updated HUD setting');
  });

  els.prefHudPosition.addEventListener('change', async () => {
    settings.hud.position = els.prefHudPosition.value;
    await persistSettings('Updated HUD position');
  });

  els.prefHudDuration.addEventListener('change', async () => {
    const val = Math.min(5000, Math.max(500, Number(els.prefHudDuration.value) || 1400));
    els.prefHudDuration.value = String(val);
    settings.hud.durationMs = val;
    await persistSettings('Updated HUD duration');
  });

  els.themeSegmented.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-theme-opt]');
    if (!btn) return;
    settings.theme = btn.getAttribute('data-theme-opt');
    YTKC.applyTheme(settings.theme);
    renderPreferencesView();
    await persistSettings(`Theme set to ${settings.theme}`);
  });

  // Export & Import JSON
  els.exportBtn.addEventListener('click', () => {
    const json = YTKC.exportSettingsJson(settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yt-keycontrol-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported settings JSON');
  });

  els.importBtn.addEventListener('click', () => {
    els.importFileInput.value = '';
    els.importFileInput.click();
  });

  els.importFileInput.addEventListener('change', async () => {
    const file = els.importFileInput.files && els.importFileInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      settings = YTKC.parseImportedSettingsJson(text);
      YTKC.applyTheme(settings.theme);
      await persistSettings('Imported settings successfully');
      renderAll();
    } catch (err) {
      showToast(err.message || 'Failed to import settings');
    }
  });

  async function init() {
    settings = await YTKC.loadSettings();
    YTKC.applyTheme(settings.theme);
    renderAll();

    YTKC.watchSystemTheme(() => settings.theme);
    YTKC.onSettingsChanged((updated) => {
      settings = updated;
      YTKC.applyTheme(settings.theme);
      renderAll();
    });
  }

  init();
})();
