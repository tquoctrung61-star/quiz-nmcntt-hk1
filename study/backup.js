const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const number = (v) => (Number.isFinite(v) ? v : 0);
const time = (v) => {
  const t = +new Date(v);
  return Number.isFinite(t) ? t : 0;
};

function sched(s) {
  if (!s || !time(s.due) || !(s.stability > 0) || !(s.difficulty > 0)) return;
  const out = { due: new Date(s.due), last_review: new Date(time(s.last_review) || time(s.due)) };
  for (const k of [
    'stability',
    'difficulty',
    'elapsed_days',
    'scheduled_days',
    'reps',
    'lapses',
    'learning_steps',
    'state',
  ])
    out[k] = number(s[k]);
  return out;
}
function card(c) {
  const out = {
    id: text(c?.id, 60) || crypto.randomUUID(),
    q: text(c?.q, 2000),
    a: text(c?.a, 2000),
    text: text(c?.text, 5000),
    src: text(c?.src, 300),
    kind: text(c?.kind, 10),
  };
  for (const k of ['star', 'know', 'wrong']) if (c?.[k]) out[k] = true;
  const s = sched(c?.sched);
  if (s) out.sched = s;
  return out;
}

export const pack = (sets, logs) => JSON.stringify({ app: 'lat-the', version: 1, sets, logs });

// File sao lưu là dữ liệu từ ngoài vào: chỉ nhận đúng những trường đã biết
export function unpack(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {}
  if (data?.app !== 'lat-the' || !Array.isArray(data.sets) || !Array.isArray(data.logs))
    throw Error('Đây không phải file sao lưu của Lật Thẻ.');
  const sets = data.sets
    .filter((d) => typeof d?.id === 'string' && Array.isArray(d.cards))
    .map((d) => ({
      id: text(d.id, 60),
      title: text(d.title, 200) || 'Bộ không tên',
      time: time(d.time) || Date.now(),
      notes: Array.isArray(d.notes) ? d.notes.map((n) => text(n, 500)).slice(0, 8) : [],
      cards: d.cards.map(card).filter((c) => c.q && c.a),
    }))
    .filter((d) => d.cards.length);
  const logs = data.logs
    .filter((l) => typeof l?.id === 'string' && time(l.t))
    .map((l) => ({
      id: text(l.id, 60),
      t: time(l.t),
      deck: text(l.deck, 60),
      card: text(l.card, 60),
      mode: text(l.mode, 10),
      ok: !!l.ok,
    }));
  return { sets, logs };
}
