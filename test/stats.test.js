const test = require('node:test');
const assert = require('node:assert/strict');
const {
  toLocalDateKey,
  todayCount,
  last7Days,
  streak,
  heatmap
} = require('../src/main/stats');

function localMs(year, month, day, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

test('midnight entries belong to their exact local calendar date', () => {
  const beforeMidnight = localMs(2026, 12, 11, 23, 59);
  const afterMidnight = localMs(2026, 12, 12, 0, 1);
  const history = [
    { startedAt: beforeMidnight - 1500000, endedAt: beforeMidnight, minutes: 25, intent: '' },
    { startedAt: afterMidnight - 1500000, endedAt: afterMidnight, minutes: 25, intent: '' }
  ];

  assert.equal(toLocalDateKey(beforeMidnight), '2026-12-11');
  assert.equal(toLocalDateKey(afterMidnight), '2026-12-12');
  assert.equal(todayCount(history, afterMidnight), 1);
  assert.equal(todayCount(history, beforeMidnight), 1);
});

test('last7Days returns 7 items ending on today and zeros for empty history', () => {
  const now = localMs(2026, 12, 12, 14, 0);
  const empty = last7Days([], now);
  assert.equal(empty.length, 7);
  assert.equal(empty[6].dateKey, '2026-12-12');
  assert.ok(empty.every((d) => d.count === 0));
});

test('streak counts consecutive days including today or yesterday', () => {
  const now = localMs(2026, 12, 12, 10, 0);
  const history = [
    { endedAt: localMs(2026, 12, 11, 15, 0), minutes: 25 },
    { endedAt: localMs(2026, 12, 10, 15, 0), minutes: 25 },
    { endedAt: localMs(2026, 12, 8, 15, 0), minutes: 25 }
  ];
  assert.equal(streak(history, now), 2);

  history.push({ endedAt: localMs(2026, 12, 12, 9, 0), minutes: 25 });
  assert.equal(streak(history, now), 3);
});

test('heatmap returns 84 cells starting Monday with null for future dates', () => {
  // 2026-12-12 is Saturday (Mon=0..Sat=5 -> 1 future day: Sunday 2026-12-13)
  const saturday = localMs(2026, 12, 12, 14, 0);
  const grid = heatmap([{ endedAt: saturday, minutes: 25 }], saturday);

  assert.equal(grid.length, 84);
  // First cell must be a Monday
  const [y, m, d] = grid[0].dateKey.split('-').map(Number);
  assert.equal(new Date(y, m - 1, d).getDay(), 1);
  // Saturday (index 82) is today with count 1; Sunday (index 83) is future => null
  assert.equal(grid[82].dateKey, '2026-12-12');
  assert.equal(grid[82].count, 1);
  assert.equal(grid[83], null);
});
