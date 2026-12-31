import { clean, key, tidy } from './text.js';

const stop = new Set(
  'là của và trong để từ cho các một với những này khi có thể được về không người chúng theo làm như đó đã sẽ đang cũng vào trên ra tại dưới hay cùng mỗi chỉ dùng giúp bằng qua đến sau hoặc được thì việc tính dụng liệu cho vậy thành phải nếu cái hai cả phần cách rất khác bạn ví dụ giữa nhiều lại hơn bài sẽ thường theo đó nó mà như the an and of from into with are has have that using for you your this these by which they such can also will was when is its about not who where how what why use this those more some each them been'.split(
    ' ',
  ),
);
function tokens(s) {
  return [...s.matchAll(/[\p{L}\d][\p{L}\p{M}\d+#_-]*/gu)].filter(
    (m) => m[0].length > 1 && !stop.has(key(m[0])),
  );
}
const bad =
  /^(?:bài giảng|mục tiêu|mục lục|trang \d+|slide \d+|tài liệu tham khảo|nguồn|ví dụ|ghi chú|đáp án|câu hỏi|trả lời|tóm tắt|correct answer|lưu ý|kết luận|thảo luận|phần \d+|nhóm gv|nội dung chính|bài tập)(?:\s|:|$)/i;
export function extract(docs, limit) {
  const all = [],
    pending = [],
    freq = new Map(),
    seen = new Set(),
    usedAns = new Set(),
    usedLines = new Set();
  function push(q, a, text, src, score, kind) {
    q = clean(q);
    a = clean(a)
      .replace(/[.;,]+$/, '')
      .trim();
    let sig = key(q);
    if (
      !sig ||
      !a ||
      q.length > 480 ||
      a.length > 190 ||
      key(a) === sig ||
      seen.has(sig) ||
      a.includes('http') ||
      !key(a)
    )
      return;
    seen.add(sig);
    all.push({ q, a, text: text.slice(0, 720), src, score, kind });
  }
  for (let { src, text } of docs) {
    let lines = text
      .normalize('NFC')
      .split(/\r?\n/)
      .map((s) =>
        s
          .trim()
          .replace(/^#{1,6}\s+/, '')
          .replace(/^\d{1,3}[.)]\s+/, ''),
      )
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      let raw = lines[i],
        s = clean(raw);
      if (s.length < 2 || usedLines.has(key(s)) || /^(https?:|www\.)/i.test(s)) continue;
      usedLines.add(key(s));
      if (raw.includes('\t')) {
        let fields = raw.split(/\t+/).map(clean).filter(Boolean);
        if (
          fields.length === 2 &&
          fields[0].length <= 470 &&
          fields[1].length <= 190 &&
          !/^(khái niệm|thuật ngữ|câu hỏi|từ khóa|term)$/i.test(fields[0])
        ) {
          let [u, v] = fields;
          let direct = u.endsWith('?') || u.includes('____');
          push(
            direct ? u : 'Khái niệm nào phù hợp với mô tả sau?\n' + v,
            direct ? v : u,
            s,
            src,
            115,
            'pair',
          );
          continue;
        }
      }
      if (bad.test(s)) continue;
      if (
        /^(?:câu\s*\d+[:.]\s*)?.+\?$/i.test(s) &&
        lines[i + 1] &&
        /^(?:đáp án|trả lời|answer)\s*:/i.test(lines[i + 1])
      ) {
        let a = lines[i + 1].replace(/^[^:]+:/, '');
        push(s, a, s + ' ' + a, src, 125, 'pair');
        i++;
        continue;
      }
      if (
        s.endsWith(':') &&
        s.length < 65 &&
        lines[i + 1] &&
        !bad.test(clean(lines[i + 1])) &&
        lines[i + 1].length >= 12
      )
        s += ' ' + clean(lines[++i]);
      if (src.includes(' · Trang ')) {
        while (
          i + 1 < lines.length &&
          s.length < 215 &&
          !/[.!?:;]$/.test(s) &&
          !lines[i + 1].includes('\t') &&
          /^[a-zà-ỹ]/u.test(lines[i + 1]) &&
          !/^\p{Lu}/u.test(lines[i + 1])
        )
          s += ' ' + clean(lines[++i]);
      }
      for (let part of s.split(/(?<=[.!?;])\s+(?=[\p{Lu}\d])/u)) {
        let sentence = clean(part).replace(/^\*{1,2}|\*{1,2}$/g, '');
        if (
          sentence.length < 8 ||
          sentence.length > 465 ||
          bad.test(sentence) ||
          sentence.endsWith('?') ||
          /^[A-D][.)]\s+/.test(sentence) ||
          /\bhttps?:/.test(sentence)
        )
          continue;
        let match = sentence.match(
          /^(.{1,72}?)(?:\s+(?:được định nghĩa là|được hiểu là|là|có nghĩa là|là viết tắt của|viết tắt của|is defined as|refers to|means|is|are)\s+|\s*[:：=]\s*|\s+[–—-]\s+)(.{2,330})$/iu,
        );
        if (match) {
          let term = match[1].replace(/\*+/g, '').trim(),
            def = match[2].replace(/^\*+\s*/, '').trim();
          if (
            term.split(/\s+/).length <= 10 &&
            /\p{L}/u.test(term) &&
            !bad.test(term) &&
            !/^(đây|đó|nó|ví dụ|ta|chúng ta|một số|vì sao|tại sao|đáp án|there|it|this|slide|hình|bảng|vậy|khi|với|cho|và|hoặc|ví dụ sau|như|câu \d+)(?:\s|$)/i.test(
              term,
            ) &&
            !/[?;,]/.test(term) &&
            !/^là\s/i.test(def)
          ) {
            let front = 'Khái niệm nào phù hợp với mô tả sau? ' + def;
            if (def.length < 14 || /^\d+/.test(def))
              front = 'Hoàn thành cặp thông tin “' + term + ' — ____”.';
            if (!key(def).includes(key(term)) && key(term).length >= 2) {
              let short = def.length < 14 || /^\d+/.test(def);
              push(
                front,
                short ? def : term,
                sentence,
                src,
                short ? 82 : 110 - Math.min(14, term.split(' ').length),
                short ? 'short' : 'def',
              );
              continue;
            }
          }
        }
        if (sentence.length >= 17 && sentence.split(/\s+/).length >= 4 && pending.length < 12000) {
          let words = tokens(sentence);
          if (!words.length) continue;
          for (let w of words) {
            let t = key(w[0]);
            freq.set(t, (freq.get(t) || 0) + 1);
          }
          pending.push([sentence, src, words]);
        }
      }
    }
  }
  for (let [sentence, src, words] of pending) {
    let rank = (w) =>
      Math.min(4, Math.log2(freq.get(key(w[0])) || 1)) +
      (w[0].length >= 5 ? 1 : 0) +
      (/^[A-ZĐ]{2,}[\w+#]*$/.test(w[0])
        ? 7
        : /^\d{2,}$/.test(w[0])
          ? 4
          : /^\p{Lu}/u.test(w[0]) && w.index > 0
            ? 2
            : 0);
    let best = words.reduce((a, b) => (rank(b) > rank(a) ? b : a)),
      pos = best.index,
      end = pos + best[0].length,
      idx = words.indexOf(best);
    if (!/^[A-ZĐ0-9]{2,}/.test(best[0])) {
      let nxt = words[idx + 1],
        prev = words[idx - 1];
      if (nxt && nxt.index === end + 1 && end - pos + nxt[0].length < 27) end += nxt[0].length + 1;
      else if (prev && prev.index + prev[0].length + 1 === pos) pos = prev.index;
    }
    let ans = sentence.slice(pos, end),
      rest = sentence.slice(0, pos) + '____' + sentence.slice(end);
    if (rest.length > 14 && !(' ' + key(rest) + ' ').includes(' ' + key(ans) + ' '))
      push(
        'Điền từ còn thiếu theo tài liệu. ' + rest,
        ans,
        sentence,
        src,
        53 + rank(best) + (sentence.length > 45 ? 3 : 0),
        'gap',
      );
  }
  let chosen = [];
  for (let c of all.sort((a, b) => b.score - a.score)) {
    let a = key(c.a);
    if (usedAns.has(a) && c.kind !== 'pair') continue;
    usedAns.add(a);
    chosen.push(c);
    if (chosen.length >= limit) break;
  }
  return chosen;
}

// File TSV đã là bộ thẻ: nhập đủ và giữ nguyên chữ, không qua bộ tạo câu hỏi
export function importTsv(docs, notes) {
  const cards = [],
    seen = new Set();
  let skipped = 0;
  for (const { src, text } of docs)
    for (const [i, line] of text.split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const [q = '', a = ''] = line.split('\t').map((s) => tidy(s).replace(/^'(?='*[=+\-@])/, ''));
      if (!i && /^(khái niệm|thuật ngữ|câu hỏi|từ khóa|term|question|front)$/i.test(q)) continue;
      if (!key(q) || !key(a) || seen.has(key(q))) {
        skipped++;
        continue;
      }
      seen.add(key(q));
      cards.push({ q, a, text: q + ' ' + a, src, score: 115, kind: 'pair' });
    }
  if (skipped) notes.push('Bỏ ' + skipped + ' dòng TSV thiếu cột hoặc trùng câu hỏi.');
  return cards;
}
