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
    ...(c?.why ? {why: text(c.why, 1000)} : {}),
    src: text(c?.src, 300),
    kind: text(c?.kind, 10),
  };
  for (const k of ['star', 'know', 'wrong']) if (c?.[k]) out[k] = true;
  const s = sched(c?.sched);
  if (s) out.sched = s;
  return out;
}

export const pack = (sets, logs) => JSON.stringify({ app: 'lat-the', version: 1, sets, logs });

// Chỉ khôi phục tham chiếu hợp lệ. Không chuyển lựa chọn sang thẻ khác nếu có thẻ bị lọc.
function session(s, cards) {
  const index = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
  if (!s || !index(s.mode, 3) || !Array.isArray(s.order) ||
      !index(s.pos, s.order.length) || s.order.length > cards.length ||
      !s.order.every(i => index(i, cards.length)) || new Set(s.order).size !== s.order.length) return;
  const out = { mode: s.mode, order: s.order, pos: s.pos, miss: [], answers: {} };
  const choice = (v, i) => {
    if (!s.mode || !v || !Array.isArray(v.a)) return;
    if (s.mode === 1 && v.claim) return { a: [], k: 0, claim: true };
    if (v.a.length < 2 || v.a.length > 4 || !index(v.k, v.a.length) ||
        !v.a.every(a => typeof a === 'string' && a.length <= 2000) ||
        v.a[v.k] !== cards[i].a) return;
    return { a: v.a, k: v.k };
  };
  if (s.mode === 2) {
    if (!Number.isFinite(s.ends) || !time(s.ends)) return;
    out.ends = s.ends;
    out.choices = {};
    for (const i of s.order) {
      const v = choice(s.choices?.[i], i);
      if (!v) return;
      out.choices[i] = v;
      const pick = s.answers?.[i]?.pick;
      if (index(pick, v.a.length)) out.answers[i] = { pick };
    }
  } else {
    const current = s.order[s.pos];
    const seen = new Set(s.order.slice(0, s.pos + Number(s.mode === 1)));
    out.miss = [...new Set(Array.isArray(s.miss) ? s.miss.filter(i => seen.has(i)) : [])];
    if (s.mode === 1) {
      out.choice = choice(s.choice, current);
      if (!out.choice) return;
      const pick = s.answers?.[current]?.pick;
      if (index(pick, out.choice.claim ? 2 : out.choice.a.length))
        out.answers[current] = { pick, ok: pick === out.choice.k };
    }
  }
  return out;
}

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
    .map((d) => {
      const cards = d.cards.map(card).filter(c => c.q && c.a);
      return {
      id: text(d.id, 60),
      title: text(d.title, 200) || 'Bộ không tên',
      time: time(d.time) || Date.now(),
      notes: Array.isArray(d.notes) ? d.notes.map((n) => text(n, 500)).slice(0, 8) : [],
      cards,
      ...(d.session && cards.length === d.cards.length ? {session:session(d.session,cards)} : {}),
    }; })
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
