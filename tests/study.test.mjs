import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueCount, isDue, schedule, upgrade } from '../study/schedule.js';
import { summarize } from '../study/stats.js';
import { pack, unpack } from '../study/backup.js';

const day = (n, hour = 9) => new Date(2027, 0, n, hour).getTime();

test('lịch ôn: nhớ thì giãn ra, quên thì về gần', () => {
  const card = {};
  card.sched = schedule(card, 3, day(1));
  assert.equal(isDue(card, day(1)), false);
  assert.equal(isDue(card, day(3)), false);
  assert.equal(isDue(card, day(4, 1)), true, 'đến hạn từ đầu ngày, không đợi đúng giờ');
  const again = schedule(card, 3, day(4));
  assert.ok(again.scheduled_days > 3);
  assert.ok(schedule({ sched: again }, 1, day(20)).scheduled_days <= 2);
});

test('bộ thẻ cũ được thêm ID và lịch, chỉ một lần', () => {
  const deck = { time: day(1), cards: [{ q: 'a', know: true }, { q: 'b' }] };
  assert.equal(upgrade(deck), true);
  assert.equal(upgrade(deck), false);
  assert.ok(deck.cards[0].id && deck.cards[1].id && deck.cards[0].id !== deck.cards[1].id);
  assert.equal(deck.cards[1].sched, undefined);
  assert.equal(dueCount(deck, day(30)), 1);
});

test('thống kê khớp khi đếm tay', () => {
  const log = (n, card, ok, deck = 'd') => ({ id: n + card + Math.random(), t: day(n), deck, card, ok });
  const logs = [
    log(10, 'x', false),
    log(9, 'x', false),
    log(9, 'y', true),
    log(8, 'y', true),
    log(6, 'y', true),
  ];
  const card = { id: 'x', q: 'Câu X', a: 'X', sched: { due: new Date(day(12)) } };
  const s = summarize(logs, [{ id: 'd', title: 'Bộ', cards: [card] }], day(10, 20));
  assert.equal(s.today, 1);
  assert.equal(s.streak, 3);
  assert.equal(s.right, 3);
  assert.deepEqual(s.perDay.slice(-5), [1, 0, 1, 2, 1]);
  assert.deepEqual(s.ahead, [0, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(s.hard, [{ q: 'Câu X', a: 'X', n: 2 }]);
  assert.deepEqual(s.decks, [{ title: 'Bộ', n: 5, ok: 3 }]);
  assert.equal(summarize(logs, [], day(11)).streak, 3, 'chưa học hôm nay thì chưa mất chuỗi');
  assert.equal(summarize(logs, [], day(12)).streak, 0);
});

test('sao lưu đi một vòng giữ nguyên, file lạ bị từ chối', () => {
  const card = { id: 'c', q: 'Hỏi', a: 'Đáp', text: 't', src: 's', kind: 'pair', star: true, know: true };
  card.sched = schedule(card, 3, day(1));
  const sets = [{ id: 'd', title: 'Bộ', time: day(1), notes: ['n'], cards: [card] }];
  const logs = [{ id: 'l', t: day(1), deck: 'd', card: 'c', mode: 'flash', ok: true }];
  const back = unpack(pack(sets, logs));
  assert.deepEqual(back.logs, logs);
  assert.deepEqual(back.sets, sets);
  for (const bad of ['', '{}', '[]', '{"app":"lat-the"}'])
    assert.throws(() => unpack(bad), /không phải file sao lưu/);
  const odd = unpack(
    '{"app":"lat-the","sets":[null,{"id":"d","cards":[{"q":{},"a":1},{"q":"a","a":"b","sched":{"due":"x"}}]}],"logs":[{}]}',
  );
  assert.equal(odd.sets[0].cards.length, 1);
  assert.equal(odd.sets[0].cards[0].sched, undefined);
  assert.equal(odd.logs.length, 0);
});
