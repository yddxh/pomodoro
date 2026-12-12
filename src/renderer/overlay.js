(function () {
  const S = window.PomoStrings;
  const params = new URLSearchParams(window.location.search);
  const isPrimaryQuery = params.get('primary') === '1';

  const card = document.getElementById('card');
  const phaseLabel = document.getElementById('phaseLabel');
  const timeLabel = document.getElementById('timeLabel');
  const tipLabel = document.getElementById('tipLabel');
  const postponeBtn = document.getElementById('postponeBtn');
  const endBtn = document.getElementById('endBtn');
  const escHint = document.getElementById('escHint');

  let currentTheme = null;

  function formatMMSS(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function applyTheme(theme, state) {
    if (theme) currentTheme = theme;
    if (!currentTheme) return;
    const phase = state ? state.phase : 'long';
    const accent = currentTheme.phases[phase] || currentTheme.phases.long;
    document.documentElement.style.setProperty('--accent', accent);
  }

  function renderState(state) {
    if (!state) return;
    applyTheme(null, state);
    phaseLabel.textContent = S.phases[state.phase] || S.phases.long;
    timeLabel.textContent = formatMMSS(state.remainingMs);
    const left = Math.max(0, 2 - (state.postponeCount || 0));
    postponeBtn.disabled = left <= 0;
    postponeBtn.textContent = left > 0 ? S.overlay.postponeLeft(left) : S.overlay.postponeNone;
  }

  if (isPrimaryQuery) {
    card.classList.remove('hidden');
  }

  window.pomo.onOverlayInit(({ isPrimary, state, tip, theme }) => {
    card.classList.toggle('hidden', !isPrimary);
    tipLabel.textContent = tip || '';
    escHint.textContent = S.overlay.hintEsc;
    applyTheme(theme, state);
    renderState(state);
  });

  window.pomo.onState(renderState);
  window.pomo.onTheme((theme) => applyTheme(theme, null));

  postponeBtn.addEventListener('click', () => window.pomo.postpone());
  endBtn.addEventListener('click', () => window.pomo.endBreak());

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.pomo.closeOverlay();
    }
  });
})();
