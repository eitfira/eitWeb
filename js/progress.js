// Use calendar keys for comparisons. Never parse a date-only string as local midnight.
export function localDateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return [date.getFullYear(), month, day].join("-");
}

export function shiftDay(key, delta) {
  const [year, month, day] = key.split("-").map(Number);
  return localDateKey(new Date(year, month - 1, day + delta, 12));
}

// Only fully elapsed days decide a round. A tie carries both totals forward.
// Replay also handles approved corrections and days when neither person opened the app.
export function milestoneProgress(records, today, uids) {
  const days = new Map(uids.map(uid => [uid, new Set()]));
  const counts = new Map(uids.map(uid => [uid, 0]));
  const dates = new Set();
  for (const { uid, date, done } of records) {
    if (!done || !days.has(uid) || !date || date > today) continue;
    days.get(uid).add(date);
    dates.add(date);
  }
  let target = 15;
  let result = null;
  const yesterday = shiftDay(today, -1);
  for (const date of [...dates].sort()) {
    for (const uid of uids) {
      if (days.get(uid).has(date)) counts.set(uid, counts.get(uid) + 1);
    }
    if (date === today) break;
    const leaders = uids.filter(uid => counts.get(uid) === target);
    if (leaders.length === 2) {
      target += 15;
    } else if (leaders.length === 1) {
      if (date === yesterday) result = { uid: leaders[0], target };
      for (const uid of uids) counts.set(uid, 0);
      target = 15;
    }
  }
  return { days, counts, target, result };
}
