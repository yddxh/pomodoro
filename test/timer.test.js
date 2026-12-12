const test = require('node:test');
const assert = require('node:assert/strict');
const { TimerEngine } = require('../src/main/timer');

function makeClock(start = 1_700_000_000_000) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => { t += ms; };
  return now;
}

test('initial state is focus, idle, 25 minutes', () => {
  const clock = makeClock();
  const engine = new TimerEngine({}, clock);
  const s = engine.getState();
  assert.equal(s.phase, 'focus');
  assert.equal(s.status, 'idle');
  assert.equal(s.remainingMs, 25 * 60 * 1000);
  assert.equal(s.totalMs, 25 * 60 * 1000);
  assert.equal(s.completedInCycle, 0);
});

test('completing 25m focus emits focus-complete and transitions to short break', () => {
  const clock = makeClock();
  const engine = new TimerEngine({ autoStartNext: false }, clock);
  const completed = [];
  const ended = [];
  engine.on('focus-complete', (e) => completed.push(e));
  engine.on('phase-end', (e) => ended.push(e));

  engine.start('写单元测试');
  clock.advance(25 * 60 * 1000);
  engine.tick();

  assert.equal(completed.length, 1);
  assert.equal(completed[0].minutes, 25);
  assert.equal(completed[0].intent, '写单元测试');
  assert.deepEqual(ended, [{ from: 'focus', to: 'short' }]);

  const s = engine.getState();
  assert.equal(s.phase, 'short');
  assert.equal(s.status, 'idle');
  assert.equal(s.completedInCycle, 1);
  assert.equal(s.intent, '');
});

test('4 focus sessions lead to long break and completing long break resets cycle', () => {
  const clock = makeClock();
  const engine = new TimerEngine({ focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4 }, clock);

  for (let i = 0; i < 3; i++) {
    engine.start();
    clock.advance(25 * 60 * 1000);
    engine.tick();
    assert.equal(engine.getState().phase, 'short');
    engine.start();
    clock.advance(5 * 60 * 1000);
    engine.tick();
    assert.equal(engine.getState().phase, 'focus');
  }

  engine.start();
  clock.advance(25 * 60 * 1000);
  engine.tick();
  assert.equal(engine.getState().phase, 'long');
  assert.equal(engine.getState().completedInCycle, 4);

  engine.start();
  clock.advance(15 * 60 * 1000);
  engine.tick();
  assert.equal(engine.getState().phase, 'focus');
  assert.equal(engine.getState().completedInCycle, 0);
});

test('pause freezes remaining time and resume continues from frozen point', () => {
  const clock = makeClock();
  const engine = new TimerEngine({}, clock);
  engine.start();
  clock.advance(10 * 60 * 1000);
  engine.pause();
  assert.equal(engine.getState().status, 'paused');
  assert.equal(engine.getState().remainingMs, 15 * 60 * 1000);

  clock.advance(60 * 60 * 1000);
  assert.equal(engine.getState().remainingMs, 15 * 60 * 1000);

  engine.start();
  clock.advance(5 * 60 * 1000);
  engine.tick();
  assert.equal(engine.getState().remainingMs, 10 * 60 * 1000);
});

test('skip does not trigger focus-complete', () => {
  const clock = makeClock();
  const engine = new TimerEngine({}, clock);
  let called = 0;
  engine.on('focus-complete', () => { called += 1; });

  engine.start('被跳过');
  engine.skip();
  assert.equal(called, 0);
  assert.equal(engine.getState().phase, 'short');
  assert.equal(engine.getState().completedInCycle, 0);
});

test('autoStartNext controls whether next phase starts running or idle', () => {
  const clock = makeClock();
  const engineAuto = new TimerEngine({ autoStartNext: true }, clock);
  engineAuto.start();
  clock.advance(25 * 60 * 1000);
  engineAuto.tick();
  assert.equal(engineAuto.getState().status, 'running');
  assert.equal(engineAuto.getState().phase, 'short');

  const engineManual = new TimerEngine({ autoStartNext: false }, clock);
  engineManual.start();
  clock.advance(25 * 60 * 1000);
  engineManual.tick();
  assert.equal(engineManual.getState().status, 'idle');
  assert.equal(engineManual.getState().phase, 'short');
});

test('updateSettings applies immediately when idle, next phase when running or paused', () => {
  const clock = makeClock();
  const engine = new TimerEngine({ focusMin: 25, shortMin: 5 }, clock);
  engine.updateSettings({ focusMin: 30 });
  assert.equal(engine.getState().remainingMs, 30 * 60 * 1000);

  engine.start();
  clock.advance(5 * 60 * 1000);
  engine.tick();
  engine.updateSettings({ focusMin: 40, shortMin: 8 });
  // Still running current 30m focus
  assert.equal(engine.getState().totalMs, 30 * 60 * 1000);
  clock.advance(25 * 60 * 1000);
  engine.tick();
  // Next phase uses updated shortMin = 8
  assert.equal(engine.getState().phase, 'short');
  assert.equal(engine.getState().remainingMs, 8 * 60 * 1000);
});

test('postpone works up to 2 times per break, does not count focus, returns to full break', () => {
  const clock = makeClock();
  const engine = new TimerEngine({ focusMin: 1, shortMin: 5, autoStartNext: true }, clock);
  let focusCount = 0;
  engine.on('focus-complete', () => { focusCount += 1; });

  engine.start();
  clock.advance(60 * 1000);
  engine.tick();
  assert.equal(engine.getState().phase, 'short');
  assert.equal(focusCount, 1);

  assert.equal(engine.postpone(), true);
  assert.equal(engine.getState().isExtension, true);
  assert.equal(engine.getState().postponeCount, 1);
  assert.equal(engine.getState().remainingMs, 5 * 60 * 1000);

  clock.advance(5 * 60 * 1000);
  engine.tick();
  assert.equal(focusCount, 1);
  assert.equal(engine.getState().isExtension, false);
  assert.equal(engine.getState().phase, 'short');
  assert.equal(engine.getState().remainingMs, 5 * 60 * 1000);

  assert.equal(engine.postpone(), true);
  assert.equal(engine.getState().postponeCount, 2);
  clock.advance(5 * 60 * 1000);
  engine.tick();
  assert.equal(engine.getState().phase, 'short');

  // 3rd postpone in same break is rejected
  assert.equal(engine.postpone(), false);
});

test('rewindPause only affects running non-extension focus and rewinds remainingMs', () => {
  const clock = makeClock(100_000);
  const engine = new TimerEngine({ focusMin: 25 }, clock);

  // Idle -> ignored
  assert.equal(engine.rewindPause(90_000), null);

  engine.start();
  // User became idle 180s after start, detected at 240s after start
  clock.advance(240_000);
  const away = engine.rewindPause(100_000 + 60_000);
  assert.equal(away, 180_000);
  assert.equal(engine.getState().status, 'paused');
  assert.equal(engine.getState().remainingMs, 24 * 60 * 1000);

  // Break -> ignored
  engine.skip();
  engine.start();
  clock.advance(10_000);
  assert.equal(engine.rewindPause(clock() - 5_000), null);
});
