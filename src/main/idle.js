function createIdleMonitor({ powerMonitor, engine, getSettings, onReturned }) {
  let autoPaused = false;
  let awayStartMs = 0;
  let timerId = null;

  function triggerAway(sinceMs) {
    const settings = getSettings();
    if (!settings.idleDetect) return;
    if (autoPaused) return;
    const away = engine.rewindPause(sinceMs);
    if (away !== null) {
      autoPaused = true;
      awayStartMs = sinceMs;
    }
  }

  function triggerReturned() {
    if (!autoPaused) return;
    autoPaused = false;
    const awayMin = Math.max(1, Math.round((Date.now() - awayStartMs) / 60000));
    if (typeof onReturned === 'function') {
      onReturned(awayMin);
    }
  }

  function poll() {
    const settings = getSettings();
    if (!settings.idleDetect) {
      autoPaused = false;
      return;
    }
    const thresholdSec = Math.max(1, Number(settings.idleMin) || 3) * 60;
    const idleSec = powerMonitor.getSystemIdleTime();
    if (!autoPaused && idleSec >= thresholdSec) {
      triggerAway(Date.now() - idleSec * 1000);
    } else if (autoPaused && idleSec < thresholdSec) {
      triggerReturned();
    }
  }

  function onLockOrSuspend() {
    triggerAway(Date.now());
  }

  function onUnlockOrResume() {
    triggerReturned();
  }

  function start() {
    if (timerId) return;
    powerMonitor.on('lock-screen', onLockOrSuspend);
    powerMonitor.on('suspend', onLockOrSuspend);
    powerMonitor.on('unlock-screen', onUnlockOrResume);
    powerMonitor.on('resume', onUnlockOrResume);
    timerId = setInterval(poll, 15000);
  }

  function stop() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    powerMonitor.removeListener('lock-screen', onLockOrSuspend);
    powerMonitor.removeListener('suspend', onLockOrSuspend);
    powerMonitor.removeListener('unlock-screen', onUnlockOrResume);
    powerMonitor.removeListener('resume', onUnlockOrResume);
  }

  function clear() {
    autoPaused = false;
  }

  return { start, stop, clear };
}

module.exports = { createIdleMonitor };
