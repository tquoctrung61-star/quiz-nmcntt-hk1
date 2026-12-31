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
// Trang mục tiêu bài học chỉ nói sẽ học gì
const goals = /sau khi học xong|mục tiêu (?:bài|học)/i;
const accented = /[\u00C0-\u024F\u1E00-\u1EFF]/;
const programming = /\b(?:print|input|range|printf|cout|console)\s*[(<.]|\bdef \w+\(|#include/;
// Dòng code: bỏ chuỗi và chú thích ra thì không còn chữ có dấu, và có cú pháp lập trình
function isCode(line) {
  const bare = line.replace(/(["'“”‘’]).*?["'“”‘’]/g, '""').replace(/#.*$/, '');
  return (
    !accented.test(bare) &&
    /^[a-z_][\w.[\]]*\s*[-+*/%]?=|\w\(|[{}[\]]|;$|^(?:for|while|if|elif|def|class|else|try|except)\b.*:|^(?:import|from)\s\w|[<>=!]=|<class|""/.test(
      bare,
    )
  );
}
const exercise =
  /viết (?:một |1 )?(?:chương trình|hàm|đoạn)|^(?:bài tập|bài|đề bài|yêu cầu)\s*\d*\s*[:.]|^(?:hãy|nhập|in ra|xuất ra|tính (?:tổng|trung bình|tích|số|diện tích|tiền)|kiểm tra (?:xem|số))\s/i;
const outline = /(?:^|[^\s\d.,/-])0\d\s+\p{Lu}|^(?:sau khi học|sinh viên |phân biệt được|nắm |vận dụng )/iu;
const admin =
  /trường đại học|học kỳ|năm học|mã (?:nhóm|học phần|lớp|sinh viên|đề)|họ (?:và )?tên|giảng viên|thời gian làm bài/i;
// Mục lục, tiêu đề, đề bài, thông tin lớp: có chữ nhưng không phải kiến thức để hỏi
const isNoise = (s) =>
  outline.test(s) ||
  exercise.test(s) ||
  (admin.test(s) && s.length < 90 && !/\slà\s/.test(s)) ||
  (s === s.toUpperCase() && s.split(' ').length > 2 && !/[:=]/.test(s));
const label =
  /^(?:yêu cầu|cú pháp|ứng dụng|kết quả|kiểu dữ liệu|nguyên nhân|hậu quả|gợi ý|quy tắc|ưu điểm|nhược điểm|đặc điểm|mục đích|công dụng|ý nghĩa|cách|bước|trình bày|một|các|những|thông qua|phân biệt|theo dõi|dùng|sử dụng|chuẩn bị|dữ liệu vào|đầu vào|đầu ra|input|output|nếu|vui lòng|vấn đề|in ra|trong|để|từ|do|vì|có)(?:\s|$)/i;
const dangling =
  /\s(?:về|gồm|được|vừa|của|là|sau|để|và|hoặc|khi|với|bởi|từ|tại|trong|các|những|không quá|được gọi|phải|thì|một|như|bằng)$/i;
const balanced = (s) =>
  (s.match(/[([]/g) || []).length === (s.match(/[)\]]/g) || []).length &&
  (s.match(/["“”]/g) || []).length % 2 === 0;
const syllable = /^(?:ngh?|nh|gh|gi|kh|ph|th|tr|ch|qu|[bcdghklmnprstvx])?[aeiouy]{1,3}(?:ch|ng|nh|[cmnpt])?$/;
// Từ mượn như "enumerate", "Word": không theo cấu tạo âm tiết tiếng Việt
const foreign = (w) =>
  !syllable.test(w.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()) &&
  !accented.test(w);
export function extract(docs, limit) {
  const coded = programming.test(docs.map((d) => d.text).join('\n'));
  const all = [],
    pending = [],
    freq = new Map(),
    seen = new Set(),
    usedAns = new Set(),
    usedLines = new Set(),
    pairs = new Map();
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
    if (/ · (?:Trang|Slide) /.test(src) && goals.test(text) && text.length < 1500) continue;
    let lines = text
      .normalize('NFC')
      .split(/\r?\n/)
      .map((s) =>
        s
          .trim()
          .replace(/^#{1,6}\s+/, '')
          .replace(/^\d{1,3}[.)]\s+/, ''),
      )
      .filter((s) => s && !(coded && isCode(clean(s))));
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
          /\bhttps?:/.test(sentence) ||
          isNoise(sentence)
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
            /^(?:\p{L}|\d+\p{L})/u.test(term) &&
            !bad.test(term) &&
            !label.test(term) &&
            !dangling.test(term) &&
            balanced(term) &&
            !/["“”]/.test(term) &&
            !dangling.test(def) &&
            balanced(def) &&
            (/\p{L}/u.test(def) || def.replace(/\D/g, '').length > 2) &&
            /^[\p{L}\d(“"'<≥≤]/u.test(def) &&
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
          for (let [i, w] of words.entries())
            if (words[i + 1]?.index === w.index + w[0].length + 1) {
              let t = key(w[0] + ' ' + words[i + 1][0]);
              pairs.set(t, (pairs.get(t) || 0) + 1);
            }
          if (!dangling.test(sentence) && !sentence.endsWith(':') && balanced(sentence))
            pending.push([sentence, src, words]);
        }
      }
    }
  }
  // Độ gắn kết của hai tiếng đứng cạnh nhau: "chương trình" cao, "trình biên" thấp
  const bond = (a, b) => {
    if (!a || !b || b.index !== a.index + a[0].length + 1) return 0;
    const n = pairs.get(key(a[0] + ' ' + b[0])) || 0;
    return n < 3 ? 0 : n ** 2 / (freq.get(key(a[0])) * freq.get(key(b[0])));
  };
  // Các đoạn che được mà không cắt đôi từ ghép: [vị trí đầu, vị trí cuối, điểm]
  function blanks(sentence, words) {
    const found = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i],
        text = w[0],
        common = Math.min(4, Math.log2(freq.get(key(text)) || 1)),
        near = (o) => o && /^\p{Lu}/u.test(o[0]);
      if (/^[A-ZĐ]{2,}[\w+#]*$/.test(text)) found.push([w.index, w.index + text.length, 8 + common]);
      else if (/^\d{2,}$/.test(text) && !/[.,]$/.test(sentence.slice(0, w.index)))
        found.push([w.index, w.index + text.length, 5]);
      else if (w.index > 0 && near(w) && !near(words[i - 1])) {
        let j = i; // tên riêng nhiều tiếng: Điện Biên Phủ, Microsoft Word
        while (near(words[j + 1]) && words[j + 1].index === words[j].index + words[j][0].length + 1) j++;
        if (j > i || foreign(text)) found.push([w.index, words[j].index + words[j][0].length, 6 + common]);
      } else if (foreign(text) && text.length > 2) found.push([w.index, w.index + text.length, 4 + common]);
      const here = bond(w, words[i + 1]);
      if (here >= 0.25 && here > bond(words[i - 1], w) && here > bond(words[i + 1], words[i + 2]))
        found.push([w.index, words[i + 1].index + words[i + 1][0].length, 3 + 2 * here]);
    }
    return found;
  }
  function gap([sentence, src, words], strict) {
    let [pos, end, rank] = [0, 0, -1];
    if (strict) {
      for (let b of blanks(sentence, words)) if (b[2] > rank) [pos, end, rank] = b;
      if (
        rank < 0 ||
        sentence.split(' ').length < 6 ||
        (coded && /[=➔→%{}]/.test(sentence)) ||
        /^\p{Ll}/u.test(sentence)
      )
        return;
    } else {
      let w = words.reduce((a, b) => (b[0].length > a[0].length ? b : a));
      [pos, end, rank] = [w.index, w.index + w[0].length, 0];
    }
    let ans = sentence.slice(pos, end),
      rest = sentence.slice(0, pos) + '____' + sentence.slice(end);
    if (rest.length > 14 && !(' ' + key(rest) + ' ').includes(' ' + key(ans) + ' '))
      push(
        'Điền từ còn thiếu theo tài liệu. ' + rest,
        ans,
        sentence,
        src,
        53 + rank + (sentence.length > 45 ? 3 : 0),
        'gap',
      );
  }
  for (let p of pending) gap(p, true);
  // Ghi chú quá ngắn để đếm từ ghép: thà có thẻ để sửa còn hơn không có
  if (all.length < 5) for (let p of pending) gap(p, false);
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
