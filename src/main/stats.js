const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toLocalDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function makeLocalDate(year, month, day) {
  return new Date(year, month, day, 12, 0, 0, 0);
}

function countByDate(history) {
  const map = new Map();
  for (const item of history || []) {
    if (!item || typeof item.endedAt !== 'number') continue;
    const key = toLocalDateKey(item.endedAt);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

function todayCount(history, now = Date.now()) {
  const key = toLocalDateKey(now);
  let count = 0;
  for (const item of history || []) {
    if (item && typeof item.endedAt === 'number' && toLocalDateKey(item.endedAt) === key) {
      count += 1;
    }
  }
  return count;
}

function todayMinutes(history, now = Date.now()) {
  const key = toLocalDateKey(now);
  let total = 0;
  for (const item of history || []) {
    if (item && typeof item.endedAt === 'number' && toLocalDateKey(item.endedAt) === key) {
      total += Number(item.minutes) || 0;
    }
  }
  return total;
}

function todayIntents(history, now = Date.now()) {
  const key = toLocalDateKey(now);
  const list = [];
  for (const item of history || []) {
    if (item && typeof item.endedAt === 'number' && toLocalDateKey(item.endedAt) === key) {
      list.push({
        startedAt: item.startedAt,
        endedAt: item.endedAt,
        minutes: Number(item.minutes) || 0,
        intent: item.intent || ''
      });
    }
  }
  return list.reverse();
}

function last7Days(history, now = Date.now()) {
  const counts = countByDate(history);
  const base = new Date(now);
  const y = base.getFullYear();
  const m = base.getMonth();
  const d = base.getDate();

  const out = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dt = makeLocalDate(y, m, d + offset);
    const key = toLocalDateKey(dt.getTime());
    out.push({
      dateKey: key,
      date: `${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`,
      label: WEEKDAY_LABELS[dt.getDay()],
      count: counts.get(key) || 0
    });
  }
  return out;
}

function streak(history, now = Date.now()) {
  const counts = countByDate(history);
  const base = new Date(now);
  const y = base.getFullYear();
  const m = base.getMonth();
  const d = base.getDate();

  const todayKey = toLocalDateKey(makeLocalDate(y, m, d).getTime());
  const yesterdayKey = toLocalDateKey(makeLocalDate(y, m, d - 1).getTime());

  let offset = 0;
  if ((counts.get(todayKey) || 0) > 0) {
    offset = 0;
  } else if ((counts.get(yesterdayKey) || 0) > 0) {
    offset = -1;
  } else {
    return 0;
  }

  let days = 0;
  while (true) {
    const dt = makeLocalDate(y, m, d + offset);
    const key = toLocalDateKey(dt.getTime());
    if ((counts.get(key) || 0) > 0) {
      days += 1;
      offset -= 1;
    } else {
      break;
    }
  }
  return days;
}

function heatmap(history, now = Date.now()) {
  const counts = countByDate(history);
  const base = new Date(now);
  const y = base.getFullYear();
  const m = base.getMonth();
  const d = base.getDate();
  const todayMid = makeLocalDate(y, m, d);
  const todayKey = toLocalDateKey(todayMid.getTime());

  // Monday = 0 .. Sunday = 6
  const dayIdx = (todayMid.getDay() + 6) % 7;
  // Grid starts on Monday 11 weeks prior to current week's Monday
  const startOffset = -dayIdx - 11 * 7;

  const cells = [];
  for (let i = 0; i < 84; i++) {
    const dt = makeLocalDate(y, m, d + startOffset + i);
    const key = toLocalDateKey(dt.getTime());
    if (key > todayKey) {
      cells.push(null);
    } else {
      const count = counts.get(key) || 0;
      let level = 0;
      if (count >= 7) level = 4;
      else if (count >= 5) level = 3;
      else if (count >= 3) level = 2;
      else if (count >= 1) level = 1;
      cells.push({ dateKey: key, count, level });
    }
  }
  return cells;
}

function getStatsSummary(history, now = Date.now()) {
  return {
    todayCount: todayCount(history, now),
    todayMinutes: todayMinutes(history, now),
    streak: streak(history, now),
    last7Days: last7Days(history, now),
    heatmap: heatmap(history, now),
    todayIntents: todayIntents(history, now)
  };
}

module.exports = {
  toLocalDateKey,
  todayCount,
  todayMinutes,
  todayIntents,
  last7Days,
  streak,
  heatmap,
  getStatsSummary
};
