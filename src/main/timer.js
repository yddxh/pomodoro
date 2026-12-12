const { EventEmitter } = require('events');

const EXTENSION_MS = 5 * 60 * 1000;
const MAX_POSTPONE = 2;

class TimerEngine extends EventEmitter {
  constructor(settings = {}, now = Date.now) {
    super();
    this._now = now;
    this.settings = {
      focusMin: 25,
      shortMin: 5,
      longMin: 15,
      longEvery: 4,
      autoStartNext: false,
      ...settings
    };
    this.phase = 'focus';
    this.status = 'idle';
    this.endsAt = null;
    this.phaseStartedAt = null;
    this.completedInCycle = 0;
    this.intent = '';
    this.isExtension = false;
    this.preExtensionPhase = null;
    this.postponeCount = 0;
    this.currentTotalMs = this._durationFor('focus');
    this.remainingMs = this.currentTotalMs;
  }

  _durationFor(phase) {
    if (phase === 'short') return Math.max(1, Number(this.settings.shortMin) || 5) * 60 * 1000;
    if (phase === 'long') return Math.max(1, Number(this.settings.longMin) || 15) * 60 * 1000;
    return Math.max(1, Number(this.settings.focusMin) || 25) * 60 * 1000;
  }

  getState() {
    return {
      phase: this.phase,
      status: this.status,
      remainingMs: this.remainingMs,
      totalMs: this.currentTotalMs,
      completedInCycle: this.completedInCycle,
      longEvery: Math.max(1, Number(this.settings.longEvery) || 4),
      intent: this.intent,
      isExtension: this.isExtension,
      postponeCount: this.postponeCount
    };
  }

  _emitState() {
    this.emit('state', this.getState());
  }

  start(intent) {
    if (intent !== undefined && this.phase === 'focus' && !this.isExtension) {
      this.intent = String(intent || '').trim();
    }
    if (this.status === 'running') {
      this._emitState();
      return;
    }
    const now = this._now();
    if (this.status === 'idle') {
      this.phaseStartedAt = now;
    }
    this.endsAt = now + this.remainingMs;
    this.status = 'running';
    this._emitState();
  }

  pause() {
    if (this.status !== 'running') return;
    this.remainingMs = Math.max(0, this.endsAt - this._now());
    this.endsAt = null;
    this.status = 'paused';
    this._emitState();
  }

  reset() {
    if (this.isExtension && this.preExtensionPhase) {
      this.phase = this.preExtensionPhase;
      this.isExtension = false;
      this.preExtensionPhase = null;
    }
    this.status = 'idle';
    this.endsAt = null;
    this.phaseStartedAt = null;
    this.currentTotalMs = this._durationFor(this.phase);
    this.remainingMs = this.currentTotalMs;
    this._emitState();
  }

  skip() {
    if (this.isExtension) {
      this.phase = this.preExtensionPhase || 'short';
      this.isExtension = false;
      this.preExtensionPhase = null;
    } else if (this.phase === 'focus') {
      this.intent = '';
      this.phase = 'short';
      this.postponeCount = 0;
    } else {
      if (this.phase === 'long') {
        this.completedInCycle = 0;
      }
      this.phase = 'focus';
      this.postponeCount = 0;
    }

    this.currentTotalMs = this._durationFor(this.phase);
    this.remainingMs = this.currentTotalMs;
    this._enterPhaseStatus();
    this._emitState();
  }

  postpone() {
    if (this.isExtension) return false;
    if (this.phase !== 'short' && this.phase !== 'long') return false;
    if (this.postponeCount >= MAX_POSTPONE) return false;

    this.postponeCount += 1;
    this.preExtensionPhase = this.phase;
    this.isExtension = true;
    this.phase = 'focus';
    this.currentTotalMs = EXTENSION_MS;
    this.remainingMs = EXTENSION_MS;
    const now = this._now();
    this.phaseStartedAt = now;
    this.endsAt = now + EXTENSION_MS;
    this.status = 'running';
    this._emitState();
    return true;
  }

  rewindPause(sinceMs) {
    if (this.status !== 'running' || this.phase !== 'focus' || this.isExtension) {
      return null;
    }
    const now = this._now();
    const clampedSince = Math.min(now, Number(sinceMs));
    const awayMs = Math.max(0, now - clampedSince);
    const rewound = Math.max(0, Math.min(this.currentTotalMs, this.endsAt - clampedSince));
    this.remainingMs = rewound;
    this.endsAt = null;
    this.status = 'paused';
    this._emitState();
    return awayMs;
  }

  updateSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    if (this.status === 'idle' && !this.isExtension) {
      this.currentTotalMs = this._durationFor(this.phase);
      this.remainingMs = this.currentTotalMs;
    }
    this._emitState();
  }

  tick() {
    if (this.status !== 'running') return;
    const rem = this.endsAt - this._now();
    if (rem <= 0) {
      this._complete();
    } else {
      this.remainingMs = rem;
      this._emitState();
    }
  }

  _enterPhaseStatus() {
    if (this.settings.autoStartNext) {
      const now = this._now();
      this.phaseStartedAt = now;
      this.endsAt = now + this.remainingMs;
      this.status = 'running';
    } else {
      this.phaseStartedAt = null;
      this.endsAt = null;
      this.status = 'idle';
    }
  }

  _complete() {
    const now = this._now();

    if (this.isExtension) {
      const targetBreak = this.preExtensionPhase || 'short';
      this.isExtension = false;
      this.preExtensionPhase = null;
      this.phase = targetBreak;
      this.currentTotalMs = this._durationFor(targetBreak);
      this.remainingMs = this.currentTotalMs;
      this.emit('phase-end', { from: 'extension', to: targetBreak });
      this._enterPhaseStatus();
      this._emitState();
      return;
    }

    if (this.phase === 'focus') {
      const durationMs = this.currentTotalMs;
      const startedAt = this.phaseStartedAt || (now - durationMs);
      const minutes = Math.round(durationMs / 60000);
      const intent = this.intent;

      this.completedInCycle += 1;
      this.emit('focus-complete', {
        startedAt,
        endedAt: now,
        minutes,
        intent
      });

      this.intent = '';
      const longEvery = Math.max(1, Number(this.settings.longEvery) || 4);
      const next = this.completedInCycle % longEvery === 0 ? 'long' : 'short';
      this.phase = next;
      this.postponeCount = 0;
      this.currentTotalMs = this._durationFor(next);
      this.remainingMs = this.currentTotalMs;
      this.emit('phase-end', { from: 'focus', to: next });
      this._enterPhaseStatus();
      this._emitState();
      return;
    }

    const from = this.phase;
    if (from === 'long') {
      this.completedInCycle = 0;
    }
    this.postponeCount = 0;
    this.phase = 'focus';
    this.currentTotalMs = this._durationFor('focus');
    this.remainingMs = this.currentTotalMs;
    this.emit('phase-end', { from, to: 'focus' });
    this._enterPhaseStatus();
    this._emitState();
  }
}

module.exports = { TimerEngine, EXTENSION_MS, MAX_POSTPONE };
