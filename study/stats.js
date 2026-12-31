import { endOfDay } from './schedule.js';

const DAY = 864e5;
// Số ngày từ hôm nay (0) lùi về trước, tính theo ngày lịch
export const daysAgo = (t, now) => Math.round((endOfDay(now) - endOfDay(t)) / DAY);

export function summarize(logs, decks, now = Date.now()) {
  const perDay = Array(14).fill(0),
    active = new Set(),
    byDeck = new Map(),
    misses = new Map();
  for (const l of logs) {
    const ago = daysAgo(l.t, now);
    active.add(ago);
    if (ago >= 0 && ago < 14) perDay[13 - ago]++;
    const d = byDeck.get(l.deck) ?? { n: 0, ok: 0 };
    d.n++;
    if (l.ok) d.ok++;
    byDeck.set(l.deck, d);
    if (!l.ok) misses.set(l.card, (misses.get(l.card) ?? 0) + 1);
  }
  let streak = 0;
  // chưa học hôm nay thì chuỗi vẫn còn, tính từ hôm qua
  for (let i = active.has(0) ? 0 : 1; active.has(i); i++) streak++;
  const ahead = Array(7).fill(0),
    hard = [];
  for (const d of decks)
    for (const c of d.cards) {
      if (c.sched) {
        const day = Math.max(0, -daysAgo(+new Date(c.sched.due), now));
        if (day < 7) ahead[day]++;
      }
      if (misses.get(c.id) > 1) hard.push({ q: c.q, a: c.a, n: misses.get(c.id) });
    }
  hard.sort((a, b) => b.n - a.n);
  return {
    today: perDay[13],
    streak,
    total: logs.length,
    right: logs.filter((l) => l.ok).length,
    perDay,
    ahead,
    hard: hard.slice(0, 5),
    decks: decks
      .map((d) => ({ title: d.title, ...(byDeck.get(d.id) ?? { n: 0, ok: 0 }) }))
      .filter((d) => d.n),
  };
}
