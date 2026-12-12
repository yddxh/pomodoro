(function () {
  const S = window.PomoStrings;
  const { THEMES } = window.PomoThemes;

  const RING_RADIUS = 86;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  const els = {
    body: document.body,
    phaseBadge: document.getElementById('phaseBadge'),
    statusText: document.getElementById('statusText'),
    pinBtn: document.getElementById('pinBtn'),
    miniBtn: document.getElementById('miniBtn'),
    minBtn: document.getElementById('minBtn'),
    closeBtn: document.getElementById('closeBtn'),
    idleBanner: document.getElementById('idleBanner'),
    idleBannerText: document.getElementById('idleBannerText'),
    idleContinueBtn: document.getElementById('idleContinueBtn'),
    idleRestartBtn: document.getElementById('idleRestartBtn'),
    intentInput: document.getElementById('intentInput'),
    ringWrap: document.getElementById('ringWrap'),
    ring: document.getElementById('ring'),
    time: document.getElementById('time'),
    cycleLabel: document.getElementById('cycleLabel'),
    cycleDots: document.getElementById('cycleDots'),
    tipBox: document.getElementById('tipBox'),
    tipText: document.getElementById('tipText'),
    postponeBtn: document.getElementById('postponeBtn'),
    startBtn: document.getElementById('startBtn'),
    resetBtn: document.getElementById('resetBtn'),
    skipBtn: document.getElementById('skipBtn'),
    todaySummary: document.getElementById('todaySummary'),
    streakBadge: document.getElementById('streakBadge'),
    weekChart: document.getElementById('weekChart'),
    heatmapGrid: document.getElementById('heatmapGrid'),
    intentList: document.getElementById('intentList'),
    testSoundBtn: document.getElementById('testSoundBtn')
  };

  els.ring.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;

  let currentState = null;
  let currentSettings = null;
  let currentTheme = THEMES.dark;
  let currentTip = '';
  let audioCtx = null;

  function formatMMSS(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function applyTheme(theme) {
    currentTheme = theme || THEMES.dark;
    const root = document.documentElement.style;
    root.setProperty('--bg', currentTheme.bg);
    root.setProperty('--surface', currentTheme.surface);
    root.setProperty('--surface-hover', currentTheme.surfaceHover);
    root.setProperty('--text', currentTheme.text);
    root.setProperty('--muted', currentTheme.muted);
    root.setProperty('--border', currentTheme.border);
    root.setProperty('--ring-track', currentTheme.ringTrack);
    els.body.dataset.theme = currentTheme.id;
    applyAccent();
  }

  function applyAccent() {
    if (!currentState) return;
    const key = currentState.isExtension ? 'focus' : currentState.phase;
    const accent = currentTheme.phases[key] || currentTheme.phases.focus;
    document.documentElement.style.setProperty('--accent', accent);
    els.body.dataset.phase = key;
  }

  function renderState(state) {
    currentState = state;
    applyAccent();

    els.time.textContent = formatMMSS(state.remainingMs);
    const phaseName = state.isExtension ? S.phases.extension : (S.phases[state.phase] || S.phases.focus);
    els.phaseBadge.textContent = phaseName;
    els.statusText.textContent = S.status[state.status] || '';

    const ratio = state.totalMs > 0 ? Math.max(0, Math.min(1, state.remainingMs / state.totalMs)) : 1;
    els.ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));

    const curInCycle = state.phase === 'focus' && !state.isExtension
      ? Math.min(state.longEvery, state.completedInCycle + 1)
      : Math.max(1, state.completedInCycle);
    els.cycleLabel.textContent = S.cycleText(curInCycle, state.longEvery);

    els.cycleDots.innerHTML = '';
    for (let i = 0; i < state.longEvery; i++) {
      const dot = document.createElement('span');
      dot.className = 'cycle-dot' + (i < state.completedInCycle ? ' done' : '');
      els.cycleDots.appendChild(dot);
    }

    if (state.status === 'running') {
      els.startBtn.textContent = S.buttons.pause;
    } else if (state.status === 'paused') {
      els.startBtn.textContent = S.buttons.resume;
    } else {
      els.startBtn.textContent = S.buttons.start;
    }

    const isFocusIdle = state.phase === 'focus' && !state.isExtension && state.status === 'idle';
    els.intentInput.disabled = state.phase !== 'focus' || state.isExtension;
    if (isFocusIdle && state.intent === '' && document.activeElement !== els.intentInput) {
      els.intentInput.value = '';
    } else if (state.intent && document.activeElement !== els.intentInput) {
      els.intentInput.value = state.intent;
    }

    const isBreak = (state.phase === 'short' || state.phase === 'long') && !state.isExtension;
    els.tipBox.classList.toggle('hidden', !isBreak);
    if (isBreak) {
      els.tipText.textContent = currentTip;
      const left = Math.max(0, 2 - (state.postponeCount || 0));
      els.postponeBtn.disabled = left <= 0;
      els.postponeBtn.textContent = left > 0 ? `推迟 5 分钟 (${left})` : '已达上限';
    }

    if (state.status === 'running') {
      els.idleBanner.classList.add('hidden');
    }
  }

  function renderStats(stats) {
    if (!stats) return;
    els.todaySummary.textContent = S.stats.todaySummary(stats.todayCount, stats.todayMinutes);
    els.streakBadge.textContent = S.stats.streakText(stats.streak);

    // 7-day bar chart
    els.weekChart.innerHTML = '';
    const maxCount = Math.max(1, ...stats.last7Days.map((d) => d.count));
    stats.last7Days.forEach((day, idx) => {
      const col = document.createElement('div');
      col.className = 'bar-col';

      const cnt = document.createElement('div');
      cnt.className = 'bar-count';
      cnt.textContent = day.count > 0 ? String(day.count) : '';

      const fill = document.createElement('div');
      const isToday = idx === stats.last7Days.length - 1;
      fill.className = 'bar-fill' + (day.count > 0 ? ' has' : '') + (isToday ? ' today' : '');
      const heightPx = day.count > 0 ? Math.max(8, Math.round((day.count / maxCount) * 44)) : 3;
      fill.style.height = `${heightPx}px`;
      fill.title = `${day.dateKey}: ${day.count} 个`;

      const lbl = document.createElement('div');
      lbl.className = 'bar-label';
      lbl.textContent = isToday ? '今' : day.label.replace('周', '');

      col.appendChild(cnt);
      col.appendChild(fill);
      col.appendChild(lbl);
      els.weekChart.appendChild(col);
    });

    // 12-week heatmap
    els.heatmapGrid.innerHTML = '';
    for (const cell of stats.heatmap) {
      const div = document.createElement('div');
      if (!cell) {
        div.className = 'heat-cell future';
      } else {
        div.className = 'heat-cell';
        div.dataset.level = String(cell.level);
        div.title = `${cell.dateKey}: ${cell.count} 个番茄`;
      }
      els.heatmapGrid.appendChild(div);
    }

    // Today's intents
    els.intentList.innerHTML = '';
    if (!stats.todayIntents || stats.todayIntents.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'intent-empty';
      empty.textContent = S.stats.noIntents;
      els.intentList.appendChild(empty);
    } else {
      for (const item of stats.todayIntents.slice(0, 12)) {
        const row = document.createElement('div');
        row.className = 'intent-item';
        const name = document.createElement('span');
        name.textContent = item.intent || S.stats.defaultIntent;
        const meta = document.createElement('span');
        const dt = new Date(item.endedAt);
        const hm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        meta.textContent = `${item.minutes}m · ${hm}`;
        meta.style.color = 'var(--muted)';
        row.appendChild(name);
        row.appendChild(meta);
        els.intentList.appendChild(row);
      }
    }
  }

  function bindSettingsUI(s) {
    currentSettings = s;
    els.pinBtn.classList.toggle('active', Boolean(s.alwaysOnTop));
    els.body.classList.toggle('mini', Boolean(s.mini));

    const numKeys = ['focusMin', 'shortMin', 'longMin', 'longEvery', 'idleMin'];
    for (const k of numKeys) {
      const input = document.getElementById(`set-${k}`);
      if (input) input.value = String(s[k]);
    }
    const boolKeys = ['autoStartNext', 'notify', 'sound', 'bringToFront', 'alwaysOnTop', 'idleDetect', 'followSystem'];
    for (const k of boolKeys) {
      const input = document.getElementById(`set-${k}`);
      if (input) input.checked = Boolean(s[k]);
    }
    document.getElementById('set-volume').value = String(s.volume ?? 0.6);
    document.getElementById('set-breakOverlay').value = s.breakOverlay || 'long';
    document.getElementById('set-theme').value = s.theme || 'dark';
  }

  function setupSettingsListeners() {
    const numKeys = [
      ['focusMin', 1, 180],
      ['shortMin', 1, 180],
      ['longMin', 1, 180],
      ['longEvery', 1, 12],
      ['idleMin', 1, 60]
    ];
    for (const [k, min, max] of numKeys) {
      const input = document.getElementById(`set-${k}`);
      input.addEventListener('change', async () => {
        const val = Math.max(min, Math.min(max, Math.round(Number(input.value) || min)));
        input.value = String(val);
        currentSettings = await window.pomo.setSettings({ [k]: val });
      });
    }

    const boolKeys = ['autoStartNext', 'notify', 'sound', 'bringToFront', 'alwaysOnTop', 'idleDetect', 'followSystem'];
    for (const k of boolKeys) {
      const input = document.getElementById(`set-${k}`);
      input.addEventListener('change', async () => {
        currentSettings = await window.pomo.setSettings({ [k]: input.checked });
        els.pinBtn.classList.toggle('active', Boolean(currentSettings.alwaysOnTop));
      });
    }

    const volInput = document.getElementById('set-volume');
    volInput.addEventListener('change', async () => {
      currentSettings = await window.pomo.setSettings({ volume: Number(volInput.value) });
    });

    const overlaySel = document.getElementById('set-breakOverlay');
    overlaySel.addEventListener('change', async () => {
      currentSettings = await window.pomo.setSettings({ breakOverlay: overlaySel.value });
    });

    const themeSel = document.getElementById('set-theme');
    themeSel.addEventListener('change', async () => {
      currentSettings = await window.pomo.setSettings({ theme: themeSel.value });
    });

    els.testSoundBtn.addEventListener('click', () => {
      playDing(Number(volInput.value));
    });
  }

  function playDing(volume = 0.6) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const vol = Math.max(0, Math.min(1, Number(volume) || 0.6));
      const now = audioCtx.currentTime;

      const notes = [
        { freq: 880, start: 0, dur: 0.6 },
        { freq: 1320, start: 0.18, dur: 0.65 }
      ];

      for (const n of notes) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.01, vol * 0.35), now + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur);
      }
    } catch {
      // Ignore Web Audio failures in headless environments
    }
  }

  // Event bindings
  els.startBtn.addEventListener('click', async () => {
    if (!currentState) return;
    if (currentState.status === 'running') {
      await window.pomo.pause();
    } else {
      await window.pomo.start(els.intentInput.value);
    }
  });

  els.resetBtn.addEventListener('click', () => window.pomo.reset());
  els.skipBtn.addEventListener('click', () => window.pomo.skip());
  els.postponeBtn.addEventListener('click', () => window.pomo.postpone());

  els.pinBtn.addEventListener('click', async () => {
    const pinned = await window.pomo.togglePin();
    els.pinBtn.classList.toggle('active', Boolean(pinned));
    const cb = document.getElementById('set-alwaysOnTop');
    if (cb) cb.checked = Boolean(pinned);
  });

  els.miniBtn.addEventListener('click', () => window.pomo.toggleMini());
  els.minBtn.addEventListener('click', () => window.pomo.hide());
  els.closeBtn.addEventListener('click', () => window.pomo.hide());

  els.ringWrap.addEventListener('dblclick', () => window.pomo.toggleMini());
  els.time.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    window.pomo.toggleMini();
  });

  els.idleContinueBtn.addEventListener('click', async () => {
    els.idleBanner.classList.add('hidden');
    await window.pomo.start(els.intentInput.value);
  });

  els.idleRestartBtn.addEventListener('click', async () => {
    els.idleBanner.classList.add('hidden');
    await window.pomo.restartFromIdle();
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
      if (target === 'stats') {
        renderStats(await window.pomo.getStats());
      }
    });
  });

  // IPC subscriptions
  window.pomo.onState(renderState);
  window.pomo.onDing(playDing);
  window.pomo.onTip((tip) => {
    currentTip = tip || '';
    els.tipText.textContent = currentTip;
  });
  window.pomo.onStats(renderStats);
  window.pomo.onTheme(applyTheme);
  window.pomo.onMiniChanged((isMini) => {
    els.body.classList.toggle('mini', Boolean(isMini));
  });
  window.pomo.onIdleReturned(({ awayMin }) => {
    els.idleBannerText.textContent = S.idleAwayText(awayMin);
    els.idleBanner.classList.remove('hidden');
  });

  // Initial load
  async function init() {
    setupSettingsListeners();
    const [theme, settings, state, stats, tip] = await Promise.all([
      window.pomo.getTheme(),
      window.pomo.getSettings(),
      window.pomo.getState(),
      window.pomo.getStats(),
      window.pomo.getTip()
    ]);
    currentTip = tip || '';
    bindSettingsUI(settings);
    applyTheme(theme);
    renderState(state);
    renderStats(stats);
  }

  init();
})();
