import { createEmptyCard, fsrs } from './fsrs.js';

const scheduler = fsrs({ enable_short_term: false, maximum_interval: 365 });
export const GRADES = ['Quên', 'Khó', 'Được', 'Dễ'];

// rating 1 đến 4, theo thứ tự trong GRADES
export const schedule = (card, rating, now = Date.now()) =>
  scheduler.next(card.sched ?? createEmptyCard(now), now, rating).card;

export function endOfDay(time = Date.now()) {
  return new Date(time).setHours(24, 0, 0, 0);
}
export const isDue = (card, now) => !!card.sched && +new Date(card.sched.due) < endOfDay(now);
export const dueCount = (deck, now) => deck.cards.filter((c) => isDue(c, now)).length;

export function interval(days) {
  if (days < 31) return days + ' ngày';
  return days < 365 ? Math.round(days / 30.4) + ' tháng' : '1 năm';
}

// Bộ thẻ lưu từ bản trước chưa có ID và lịch ôn. Trả về true nếu có gì được thêm.
export function upgrade(deck) {
  let changed = false;
  for (const card of deck.cards) {
    if (!card.id) changed = !!(card.id = crypto.randomUUID());
    if (card.know && !card.sched) changed = !!(card.sched = schedule(card, 3, deck.time));
  }
  return changed;
}
