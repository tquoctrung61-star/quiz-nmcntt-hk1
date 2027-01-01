import {priority,localQuiz} from './local.js';
import {configure} from './connect.js';
import { esc, key, mix, tidy, uid, wait } from './text.js';
import { extract, importTsv } from './extract.js';
import { addText, readDoc } from './read.js';
import { GRADES, dueCount, interval, isDue, schedule, upgrade } from './schedule.js';
import { summarize } from './stats.js';
import { pack, unpack } from './backup.js';
import { run } from './store.js';

const $ = (s) => document.getElementById(s),
  app = $('app'),
  modal = $('modal'),
  store = { ok: true };
let selections = [],
  deck,
  cache = [],
  busy = false,
  abort,
  writes = 0,
  part = 0,
  timer;
function toast(t) {
  $('tip').textContent = t;
  $('tip').className = 'open';
  clearTimeout(timer);
  timer = setTimeout(() => ($('tip').className = ''), 3800);
}
async function db(op, value, kind = 'sets') {
  if (op !== 'getAll') writes++;
  try {
    const result = await run(op, value, kind);
    if (op !== 'getAll' && kind === 'sets') otherTabs.postMessage(0);
    return result;
  } catch {
    store.ok = false;
    toast('Không thể lưu trên trình duyệt. Hãy sao lưu bộ thẻ ra file để giữ lại.');
    return [];
  }
}
// Tab khác vừa lưu thì nạp lại, nếu không lần lưu sau ở tab này sẽ ghi đè tiến độ của tab đó
const otherTabs = new BroadcastChannel('lat-the');
async function refresh() {
  if (busy || !store.ok) return;
  let seen, all;
  do {
    seen = writes;
    all = await db('getAll');
  } while (seen !== writes);
  const stamp = (list) => list.map((d) => d.id + d.time).join();
  all.sort((x, y) => y.time - x.time);
  if (busy || !store.ok || stamp(all) === stamp(cache)) return;
  cache = all;
  if (!deck) {
    if (!$('library')) return;
    $('library').innerHTML = library();
    $('today').innerHTML = today();
    $('restore').onchange = restore;
    return;
  }
  const latest = all.find((d) => d.id === deck.id);
  if (!latest) {
    home(true);
    return toast('Bộ thẻ này đã bị xóa ở tab khác.');
  }
  if (latest.time === deck.time) return;
  const moved = latest.cards.length !== deck.cards.length;
  deck = latest;
  modal.close();
  if (deck.session && app.querySelector('.progress')) render();
  else if ($('records') || app.querySelector('.progress') || moved) view(); // còn lại là trang kết quả, giữ nguyên
  toast('Bộ thẻ vừa được cập nhật ở tab khác.');
}
otherTabs.onmessage = refresh;
document.addEventListener('visibilitychange', () => document.hidden || refresh());
function status(s) {
  $('status').textContent = s;
}
function save() {
  deck.time = Date.now();
  cache = [deck, ...cache.filter((x) => x.id !== deck.id)];
  db('put', deck);
}
// Mỗi lần trả lời ghi thêm một dòng, không sửa dòng cũ. Thống kê tính lại từ đây.
function record(answers) {
  const modes = ['flash', 'quiz', 'exam'];
  db(
    'put',
    answers.map(([card, ok]) => ({
      id: uid(),
      t: Date.now(),
      deck: deck.id,
      card: card.id,
      mode: modes[deck.session.mode],
      ok,
    })),
    'logs',
  );
}
// Nút Quay lại của trình duyệt đi về màn hình trước thay vì thoát trang
function screen(name, html, top = true) {
  if (history.state !== name) history.pushState(name, '');
  app.innerHTML = html;
  if (top) window.scrollTo(0, 0);
}
const MODES = ['lật thẻ', 'làm trắc nghiệm', 'thi thử'];
const sample =
  'RAM là bộ nhớ làm việc tạm thời, mất dữ liệu khi tắt máy.\nCPU là bộ phận thực hiện lệnh và xử lý phép tính.\nDNS là hệ thống phân giải tên miền thành địa chỉ IP.\nRouter là thiết bị chuyển tiếp gói tin giữa các mạng.\nSQL là ngôn ngữ truy vấn dữ liệu có cấu trúc.\nKhóa chính: Một cột hoặc nhóm cột xác định duy nhất mỗi bản ghi.\nHọc có giám sát là phương pháp học từ các mẫu có nhãn.\nHọc không giám sát là phương pháp tìm cấu trúc trong dữ liệu chưa gán nhãn.';
const maker = `<section class="box" id="maker"><h2>Tạo bộ thẻ mới</h2><div class="split"><div>
  <div class="tabs"><button id="ft" class="on" data-act="tab" data-arg="0">Tải tài liệu</button><button id="pt" data-act="tab" data-arg="1">Dán văn bản</button></div>
  <div id="fileBox">
    <input type="file" multiple id="files" hidden accept=".pdf,.docx,.pptx,.txt,.md,.zip,.tsv,.jpg,.jpeg,.png,.webp">
    <button id="drop" class="drop" data-act="browse"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="22" fill="#d5f0df"/><path d="M22 27V11m-7 7 7-7 7 7M11 26v6h22v-6" fill="none" stroke="#08675c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><strong>Chọn file hoặc kéo thả vào đây</strong><span class="small dim">PDF, DOCX, PPTX, TXT, MD, TSV, ZIP, JPG, PNG hoặc WebP, tối đa 250 MB</span></button>
    <div id="chosen" class="filelist"></div>
  </div>
  <div id="textBox" hidden>
    <textarea id="paste" aria-label="Nội dung cần ôn" maxlength="2000000" placeholder="Dán ghi chú, hoặc mỗi dòng một cặp thuật ngữ và định nghĩa. Ví dụ: DNS là hệ thống phân giải tên miền thành địa chỉ IP."></textarea>
  </div></div>
  <div class="form">
    <label class="field">Tên bộ thẻ<input type="text" maxlength="90" id="title" placeholder="Để trống thì lấy tên tài liệu"></label>
    <label class="field">Số thẻ tối đa<select id="limit"><option>10</option><option selected>20</option><option>50</option><option>100</option><option>200</option></select></label>
    <label class="check"><input type="checkbox" id="ocr"> Đọc ảnh và PDF scan (OCR)</label>
    <label class="check"><input type="checkbox" id="ai"> Tạo câu hỏi bằng AI trên máy</label>
    <p class="small dim">OCR tải dữ liệu ngôn ngữ lần đầu. AI cần trình duyệt hỗ trợ ngôn ngữ tài liệu, xử lý tối đa 12 đoạn, 60 thẻ. Nếu không khả dụng, web dùng từ khóa.</p>
    <button class="primary wide" id="build" data-act="generate">Tạo bộ thẻ</button>
    <button class="wide" id="cancel" data-act="cancel" hidden>Hủy</button>
    <div class="warn" id="status" role="status"></div>
  </div></div></section>`;
function home(scroll = false) {
  if (busy) return;
  deck = null;
  modal.close();
  selections = [];
  const list = `<div id="library">${library()}</div>`;
  // đã có bộ thẻ thì danh sách đứng trước ô tạo mới
  screen(null, `<div id="today">${today()}</div>` + (cache.length ? list + maker : maker + list));
  $('files').onchange = (e) => {
    chooseFiles(e.target.files);
    e.target.value = '';
  };
  $('restore').onchange = restore;
  let drop = $('drop');
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('over');
  };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    chooseFiles(e.dataTransfer.files);
  };
  if (scroll) $('library').scrollIntoView();
}
// Thẻ hai mặt. Mặt đang úp được ẩn với trình đọc màn hình.
function twoSided(id, act, front, back) {
  return `<button id="${id}" class="flash" data-act="${act}"><span class="face front">${front}<span class="small">Bấm để lật</span></span><span class="face back" aria-hidden="true">${back}<span class="small">Bấm để lật lại</span></span></button>`;
}
function turn(el) {
  const back = el.classList.toggle('turned');
  el.children[0].setAttribute('aria-hidden', back);
  el.children[1].setAttribute('aria-hidden', !back);
  return back;
}
function today() {
  const cards = cache.flatMap((d) => d.cards),
    count = (f) => cards.filter(f).length,
    due = cache.reduce((n, d) => n + dueCount(d), 0),
    known = count((c) => c.know),
    open = cache.findIndex((d) => d.session);
  return `<section class="hero"><div><div class="over">Góc tự học</div><h1>Biến tài liệu thành bài ôn</h1><p>${due ? `Hôm nay có ${due} thẻ đến hạn trong ${cache.filter((d) => dueCount(d)).length} bộ.` : 'Tải bài giảng hoặc dán ghi chú để có thẻ nhớ, trắc nghiệm và đề thi thử.'}</p><div class="row">${due ? `<button class="lime" data-act="review">Ôn ${due} thẻ đến hạn →</button>` : ''}<button class="${due ? 'darkbtn' : 'lime'}" data-act="toMaker">Tạo bộ thẻ mới</button>${cache.length ? '' : '<button class="darkbtn" data-act="demo">Thử với ghi chú mẫu</button>'}</div></div><div class="dial" style="--pc:${cards.length ? (100 * known) / cards.length : 0}%"><div><b>${known}</b><span>thẻ đã nhớ</span></div></div></section>
<div class="stats"><div><span>Tổng số thẻ</span><b>${cards.length}</b></div><div class="due"><span>Đến hạn hôm nay</span><b>${due}</b></div><div class="wrong"><span>Làm sai</span><b>${count((c) => c.wrong)}</b></div><div class="star"><span>★ Đã đánh dấu</span><b>${count((c) => c.star)}</b></div></div>
${open < 0 ? '' : `<div class="box resume"><div><b>${esc(cache[open].title)}</b><br><span class="small dim">Đang ${MODES[cache[open].session.mode]}, ${cache[open].session.pos + 1}/${cache[open].session.order.length}</span></div><button class="primary" data-act="openResume" data-arg="${open}">Tiếp tục →</button></div>`}`;
}
function library() {
  return `<div class="bar tools"><h2>Bộ thẻ của bạn</h2><div class="row">${cache.length ? '<button class="small" data-act="backup">Sao lưu</button>' : ''}<button class="small" data-act="drive">Google Drive</button><button class="small" data-act="pickBackup">Khôi phục</button><input type="file" id="restore" accept=".json" hidden></div></div>
${store.ok ? '' : '<p class="warn">Trình duyệt đang chặn lưu dữ liệu. Bộ thẻ sẽ mất khi đóng trang, hãy sao lưu ra file.</p>'}
${cache.length ? '<div class="grid">' + cache.map(tile).join('') + '</div>' : '<p class="empty">Chưa có bộ thẻ nào. Bộ đầu tiên sẽ nằm ở đây sau khi bạn tạo.</p>'}`;
}
function tile(d, i) {
  const due = dueCount(d),
    known = d.cards.filter((c) => c.know).length,
    wrong = d.cards.filter((c) => c.wrong).length;
  return `<button class="card deck" data-act="openSet" data-arg="${i}"><span class="bar"><strong>${esc(d.title)}</strong><span class="badge ${due ? 'flag' : ''}">${due ? due + ' đến hạn' : d.cards.length + ' thẻ'}</span></span><span><span class="bar small dim"><span>${known || wrong ? `${known} đã nhớ${wrong ? ` · ${wrong} sai` : ''}` : 'Chưa học'}</span><span class="arrow" aria-hidden="true">→</span></span>${progress(d)}</span></button>`;
}
function progress(d) {
  return `<span class="rail"><i style="width:${(100 * d.cards.filter((c) => c.know).length) / d.cards.length}%"></i></span>`;
}
function tab(n) {
  if (busy) return;
  $('fileBox').hidden = !!n;
  $('textBox').hidden = !n;
  $('ft').className = n ? '' : 'on';
  $('pt').className = n ? 'on' : '';
  $('status').textContent = '';
}
function chooseFiles(a) {
  if (busy) return;
  selections.push(...Array.from(a));
  $('chosen').innerHTML = selections
    .map(
      (f, i) =>
        '<div><span>' +
        esc(f.name) +
        '</span><button aria-label="Bỏ tệp" data-act="dropFile" data-arg="' +
        i +
        '">×</button></div>',
    )
    .join('');
}
function demo() {
  if (busy) return;
  tab(1);
  $('paste').value = sample;
  $('title').value = 'Nhập môn CNTT (bộ mẫu)';
  generate();
}

async function generate() {
  if (busy) return;
  let pasted = !$('textBox').hidden,
    txt = $('paste').value.trim(),
    title = $('title').value.trim(),
    limit = Number($('limit').value);
  if (pasted ? !txt : !selections.length)
    return status(pasted ? 'Hãy dán nội dung cần ôn.' : 'Hãy chọn tài liệu trước.');
  if (!pasted && selections.reduce((n, f) => n + f.size, 0) > 250 * 1024 * 1024)
    return status('Tổng dung lượng vượt 250 MB. Hãy chia thành nhiều lượt.');
  busy = true;
  $('build').disabled = true;
  $('cancel').hidden = false;
  status('Đang đọc tài liệu…');
  abort = new AbortController();
  const { signal } = abort,
    stopped = new Promise((_, fail) => (signal.onabort = () => fail(Error('Đã hủy.'))));
  const ctx = {
      docs: [],
      notes: [],
      extent: 0, ocr:$('ocr').checked, ai:$('ai').checked,
      bytes: 0,
      signal,
      status: (s) => signal.aborted || status(s),
    },
    { docs, notes } = ctx;
  try {
    if (pasted) addText(ctx, 'Văn bản đã dán', txt);
    else
      for (let f of selections) {
        try {
          if (ctx.extent >= 2e6) break;
          await Promise.race([readDoc(ctx, f.name, new Uint8Array(await f.arrayBuffer())), stopped]);
        } catch (e) {
          signal.throwIfAborted();
          notes.push(
            f.name +
              ' · ' +
              (e.name === 'PasswordException' ? 'PDF có mật khẩu. Hãy mở khóa trước khi dùng.' : e.message),
          );
        }
      }
    if (ctx.extent >= 2e6) notes.push('Đã đạt giới hạn 2 triệu ký tự. Hãy chia tài liệu thành từng phần.');
    status('Đang tìm ý chính và tạo câu hỏi…');
    await wait();
    const isTsv = (d) => /\.tsv$/i.test(d.src),
      cards = importTsv(docs.filter(isTsv), notes),
      have = new Set(cards.map((c) => key(c.q)));
    if(ctx.ai && docs.some(d=>!isTsv(d))){
      try{
        const generated=await Promise.race([localQuiz(docs.filter(d=>!isTsv(d)),limit,ctx),stopped]);
        cards.push(...generated.filter(c=>!have.has(key(c.q))));
        notes.unshift('AI trên máy · Hãy kiểm tra giải thích với trích dẫn nguồn.');
      }catch(error){
        signal.throwIfAborted();
        notes.unshift('AI chưa khả dụng. Đã dùng từ khóa. '+error.message);
      }
    }
    if(!cards.some(c=>c.kind==='ai'))cards.push(
      ...extract(
        docs.filter((d) => !isTsv(d)),
        limit,
      ).filter((c) => !have.has(key(c.q))),
    );
    if (!cards.length)
      return status(
        notes.slice(0, 3).join(' ') +
          ' Chưa tách được thẻ. Thử dán ghi chú theo mẫu “Thuật ngữ: định nghĩa”, mỗi dòng một ý.',
      );
    deck = {
      id: uid(),
      title:
        title ||
        (pasted
          ? 'Ghi chú của tôi'
          : selections[0].name.replace(/\.[^.]+$/, '').slice(0, 82) +
            (selections.length > 1 ? ' và ' + (selections.length - 1) + ' tệp khác' : '')),
      cards,
      notes: notes.slice(0, 8),
      time: Date.now(),
    };
    upgrade(deck);
    save();
    navigator.storage?.persist?.(); // xin trình duyệt đừng tự xóa bộ thẻ
    selections = [];
    view();
  } catch (e) {
    status(signal.aborted ? 'Đã hủy.' : 'Chưa thể tạo bộ thẻ. ' + e.message);
  } finally {
    ctx.engine?.terminate();
    busy = false;
    if ($('build')) {
      $('build').disabled = false;
      $('cancel').hidden = true;
    }
  }
}

function openSet(i) {
  deck = cache[i];
  view();
}
// Ôn thẻ đến hạn của bộ có nhiều thẻ đến hạn nhất
function review() {
  deck = cache.reduce((a, b) => (dueCount(b) > dueCount(a) ? b : a));
  const due = deck.cards.map((c, i) => (isDue(c) ? i : -1)).filter((i) => i >= 0);
  if (deck.session) { view(); return start(0); }
  if (due.length) launch(0, mix(due));
}
function source(c) {
  return `${c.why?'<p class="dim"><b>AI giải thích</b> · '+esc(c.why)+'</p>':''}<details><summary>${esc(c.src)}</summary><div class="source">${esc(c.text)}</div></details>`;
}
function view() {
  part = 0;
  const list = deck.cards,
    count = (f) => list.filter(f).length,
    due = dueCount(deck),
    s = deck.session;
  screen(
    'set',
    `<div class="center"><div class="bar"><button class="link" data-act="home">Trang chính</button><div class="row"><button data-act="downloadSet">Xuất TSV</button><button class="red" data-act="removeSet">Xóa bộ</button></div></div>
<section class="hero"><div><h1>${esc(deck.title)}</h1><p>${list.length} thẻ, ${count((c) => c.know)} đã nhớ, ${count((c) => c.wrong)} câu sai, <span id="starCount">${count((c) => c.star)}</span> đã đánh dấu</p>
<div class="row"><button class="lime" id="flash" data-act="start" data-arg="0">Lật thẻ${due ? ' (' + due + ' đến hạn)' : ''}</button><button class="darkbtn" id="quiz" data-act="start" data-arg="1">Trắc nghiệm</button><button class="darkbtn" id="exam" data-act="start" data-arg="2">Thi thử</button></div></div></section>
${s ? `<button class="wide resume" data-act="resume">Tiếp tục ${MODES[s.mode]} (${s.pos + 1}/${s.order.length})</button>` : ''}
${!s && list.some(c=>c.wrong||c.sched?.lapses||isDue(c))?`<aside class="focusPlan"><div><b>Gợi ý hôm nay</b><p>Ưu tiên câu sai, thẻ đến hạn và những thẻ bạn hay quên.</p></div><button class="primary" data-act="focusStudy">Ôn ${priority(list).length} thẻ</button></aside>`:''}
${deck.notes.length ? '<div class="warn">' + deck.notes.map(esc).join('<br>') + '</div>' : ''}
<div class="bar"><h2>Các thẻ</h2><button data-act="edit" data-arg="-1">Thêm thẻ</button></div>
<p class="dim">Thẻ được tạo tự động nên có thể sai. Mở nguồn dưới mỗi thẻ để đối chiếu.</p>
<input type="search" id="search" aria-label="Tìm thẻ" placeholder="Tìm câu hỏi hoặc đáp án"><div id="records"></div></div>`,
  );
  $('search').oninput = () => {
    part = 0;
    renderList();
  };
  renderList();
}
function starButton(i) {
  const on = !!deck.cards[i].star;
  return `<button class="star" data-act="star" data-arg="${i}" aria-pressed="${on}">${on ? '★ Đã đánh dấu' : '☆ Đánh dấu'}</button>`;
}
function renderList() {
  const filter = key($('search').value),
    list = deck.cards.map((c, i) => [c, i]).filter(([c]) => key(c.q + ' ' + c.a).includes(filter));
  $('records').innerHTML =
    list
      .slice(0, part + 15)
      .map(
        ([c, i]) =>
          `<article class="rec"><p class="q">${esc(c.q)}</p><p class="a">${esc(c.a)}</p>${source(c)}<div class="bar"><span class="state">${[c.know && 'Đã nhớ', c.wrong && 'Làm sai', isDue(c) && 'Đến hạn'].filter(Boolean).join(', ')}</span><div class="row">${starButton(i)}<button data-act="edit" data-arg="${i}">Sửa</button></div></div></article>`,
      )
      .join('') +
    (list.length > part + 15
      ? '<button class="wide" data-act="more">Xem thêm</button>'
      : list.length
        ? ''
        : '<p class="empty">Không có thẻ nào khớp. Thử từ khóa ngắn hơn.</p>');
}
function dialog(title, body) {
  modal.innerHTML = `<div class="bar"><h2 id="dialogTitle">${title}</h2><button class="link" data-act="closeModal">Đóng</button></div>${body}`;
  if (!modal.open) modal.showModal();
}
function star(i, el) {
  const c = deck.cards[i];
  c.star = !c.star;
  save();
  el.outerHTML = starButton(i);
  document.querySelector(`.star[data-arg="${i}"]`)?.focus();
  if ($('starCount')) $('starCount').textContent = deck.cards.filter((c) => c.star).length;
}
// Lượt đang làm nhớ thẻ theo vị trí, nên thêm hoặc xóa thẻ sẽ kết thúc lượt đó
function endsSession(action) {
  return deck.session
    ? '<p class="warn">' + action + ' sẽ kết thúc lượt đang làm. Kết quả các thẻ vẫn được giữ.</p>'
    : '';
}
function edit(i) {
  let c = deck.cards[i];
  dialog(
    c ? 'Chỉnh thẻ' : 'Thêm thẻ',
    '<form id="editor"><label class="field">Câu hỏi<textarea id="question" required maxlength="500">' +
      esc(c?.q) +
      '</textarea></label><label class="field">Đáp án<textarea id="answer" required maxlength="300">' +
      esc(c?.a) +
      '</textarea></label>' +
      (c && deck.session?.mode !== 2 ? '' : endsSession(c ? 'Sửa thẻ' : 'Thêm thẻ')) +
      '<div class="bar">' +
      (c && deck.cards.length > 1
        ? '<button type="button" class="red" data-act="delCard" data-arg="' + i + '">Xóa thẻ</button>'
        : '') +
      '<button class="primary">Lưu thẻ</button></div></form>',
  );
  $('editor').onsubmit = (e) => {
    e.preventDefault();
    let q = tidy($('question').value),
      a = tidy($('answer').value);
    if (!key(q) || !key(a) || deck.cards.some((v, j) => i !== j && key(v.q) === key(q))) {
      $('question').setCustomValidity('Kiểm tra nội dung hoặc câu bị trùng.');
      $('question').reportValidity();
      $('editor').oninput = () => $('question').setCustomValidity('');
      return;
    }
    if (!c) {
      deck.cards.unshift({ id: uid(), q, a, src: 'Thẻ tự soạn', text: q + ' ' + a, kind: 'pair' });
      return resetEdit();
    }
    Object.assign(c, { q, a, kind: 'pair', why:'' });
    const s = deck.session;
    if (s?.mode === 2) delete deck.session;
    else if (s && s.order[s.pos] === i && !s.answers[i]) delete s.choice;
    save();
    modal.close();
    view();
  };
}
function delCard(i) {
  dialog(
    'Xóa thẻ này?',
    `<p>${esc(deck.cards[i].q)}</p>${endsSession('Xóa thẻ')}<button class="danger wide" data-act="dropCard" data-arg="${i}">Xác nhận xóa</button>`,
  );
}
function resetEdit() {
  delete deck.session;
  save();
  modal.close();
  view();
}
function removeSet() {
  dialog(
    'Xóa bộ thẻ?',
    `<p>Bộ “${esc(deck.title)}” và tiến độ của nó sẽ bị xóa khỏi trình duyệt này. Không thể hoàn tác.</p><button class="danger wide" id="delete">Xác nhận xóa bộ</button>`,
  );
  $('delete').onclick = async () => {
    await db('delete', deck.id);
    cache = cache.filter((x) => x.id !== deck.id);
    home(true);
  };
}
function download(name, body, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function downloadSet() {
  const safe = (s) => s.replace(/[\t\r\n]/g, ' ').replace(/^(?='*[=+\-@])/, "'"),
    rows = deck.cards.map((c) => safe(c.q) + '\t' + safe(c.a)).join('\n');
  download(
    deck.title.replace(/[^\p{L}0-9 -]/gu, '_') + '.tsv',
    '\uFEFF' + rows,
    'text/tab-separated-values;charset=utf-8',
  );
}
async function backup() {
  const logs = await db('getAll', undefined, 'logs');
  download(`lat-the-${new Date().toISOString().slice(0, 10)}.json`, pack(cache, logs), 'application/json');
}
async function restore(e) {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = unpack(await file.text());
  } catch (error) {
    return toast(error.message);
  }
  // bộ nào trên máy mới hơn thì giữ bản trên máy
  const newer = data.sets.filter((d) => !(cache.find((x) => x.id === d.id)?.time >= d.time));
  if (newer.length) await db('put', newer);
  if (data.logs.length) await db('put', data.logs, 'logs');
  cache = [...newer, ...cache.filter((x) => !newer.some((d) => d.id === x.id))].sort(
    (x, y) => y.time - x.time,
  );
  home(true);
  toast(
    `Đã khôi phục ${newer.length} bộ thẻ. ${data.sets.length - newer.length} bộ trên máy mới hơn nên giữ nguyên.`,
  );
}
function start(mode) {
  const choices = [
    ['due', 'Đến hạn hôm nay', (c) => !mode && isDue(c)],
    ['all', 'Toàn bộ thẻ', () => true],
    ['hard', 'Chưa nhớ', (c) => !c.know],
    ['wrong', 'Làm sai', (c) => c.wrong],
    ['stars', 'Đã đánh dấu', (c) => c.star],
  ]
    .map(([id, name, fn]) => ({
      id,
      name,
      items: deck.cards.map((c, i) => (fn(c) ? i : -1)).filter((i) => i >= 0),
    }))
    .filter((o) => o.items.length);
  const most = deck.cards.length;
  if (mode === 2 && most < 4) return toast('Thi thử cần bộ có ít nhất 4 thẻ.');
  dialog(
    ['Lật thẻ', 'Trắc nghiệm', 'Thi thử'][mode],
    `<label class="field">Phạm vi<select id="scope">${choices.map((o) => `<option value="${o.id}">${o.name} (${o.items.length})</option>`).join('')}</select></label>
${
  mode === 2
    ? `<div class="fields"><label class="field">Số câu<input type="number" id="count" min="1" max="${most}" value="${Math.min(20, most)}"></label><label class="field">Số phút<input type="number" id="minutes" min="1" max="180" value="${Math.min(20, most)}"></label></div><p class="dim">Được đổi đáp án tới khi nộp. Hết giờ bài tự nộp.</p>`
    : '<label class="check"><input type="checkbox" id="random" checked> Trộn thứ tự thẻ</label>'
}
${deck.session ? '<p class="warn">Bắt đầu lượt mới sẽ thay lượt đang làm của bộ này.</p><button class="wide" data-act="continueOld">Tiếp tục lượt cũ</button>' : ''}<button class="primary wide" id="begin">Bắt đầu</button>`,
  );
  $('begin').onclick = () => {
    const ids = choices.find((x) => x.id === $('scope').value).items;
    if (mode < 2) {
      modal.close();
      return launch(mode, $('random').checked ? mix(ids) : ids);
    }
    if (!$('count').reportValidity() || !$('minutes').reportValidity()) return;
    modal.close();
    launch(2, mix(ids).slice(0, Number($('count').value) || 1), Number($('minutes').value) || 1);
  };
}
function launch(mode, order, minutes) {
  const s = (deck.session = { mode, order, pos: 0, miss: [], answers: {} });
  if (mode === 2) {
    s.choices = {};
    for (const i of order) s.choices[i] = options(deck.cards[i]);
    s.order = order.filter((i) => s.choices[i].a.length);
    if (!s.order.length) {
      delete deck.session;
      return toast('Các đáp án trong phạm vi này trùng nhau, chưa ra đề được.');
    }
    s.ends = Date.now() + minutes * 60000; // lưu mốc giờ kết thúc, nên tải lại trang không được thêm giờ
  }
  save();
  resume();
}
function options(c) {
  let alternatives = mix(
    deck.cards.filter((d) => key(c.a) !== key(d.a) && !(' ' + key(c.q) + ' ').includes(' ' + key(d.a) + ' ')),
  );
  let dist = (d) =>
    (d.kind !== c.kind ? 15 : 0) +
    Math.abs(d.a.length - c.a.length) / Math.max(5, c.a.length) +
    (!!d.a.match(/^\d/) === !!c.a.match(/^\d/) ? 0 : 6);
  alternatives.sort((a, b) => dist(a) - dist(b));
  let others = [...new Set(alternatives.map((x) => x.a))].slice(0, 3);
  if (others.length >= 1) {
    let a = mix([c.a, ...others]);
    return { a, k: a.indexOf(c.a) };
  }
  return { a: [], k: 0, claim: true };
}
function resume() {
  render(true);
}
function choiceButtons({ a, k }, picked, graded) {
  return `<div class="choices">${a
    .map(
      (x, j) =>
        `<button class="ans ${graded ? (j === k ? 'yes' : picked === j ? 'no' : '') : picked === j ? 'picked' : ''}" ${graded ? 'disabled' : `aria-pressed="${picked === j}"`} data-act="answer" data-arg="${j}"><b class="letter">${'ABCD'[j]}</b><span>${esc(x)}</span></button>`,
    )
    .join('')}</div>`;
}
function render(top = false) {
  const s = deck.session,
    i = s.order[s.pos],
    c = deck.cards[i],
    len = s.order.length,
    done = s.answers[i],
    last = s.pos === len - 1;
  if (s.mode === 2 && Date.now() >= s.ends) return submit();
  const filled = s.mode === 2 ? Object.keys(s.answers).length : s.pos + (done ? 1 : 0);
  let body;
  if (s.mode === 2)
    body = `<section class="box"><h1 class="studyq">${esc(c.q)}</h1>${choiceButtons(s.choices[i], done?.pick)}</section>
<div class="bar"><button data-act="go" data-arg="${s.pos - 1}" ${s.pos ? '' : 'disabled'}>Câu trước</button><button class="primary" data-act="handIn">Nộp bài</button><button data-act="go" data-arg="${s.pos + 1}" ${last ? 'disabled' : ''}>Câu sau</button></div>
<nav class="map" aria-label="Các câu trong đề">${s.order.map((id, n) => `<button class="${s.answers[id] ? 'filled' : ''}" data-act="go" data-arg="${n}" ${n === s.pos ? 'aria-current="true"' : ''} aria-label="Câu ${n + 1}${s.answers[id] ? ', đã chọn' : ''}">${n + 1}</button>`).join('')}</nav>`;
  else if (s.mode) {
    if (!s.choice) {
      s.choice = options(c);
      save();
    }
    body = `<section class="box"><h1 class="studyq">${esc(c.q)}</h1>${s.choice.claim && !done ? '<label class="field">Câu trả lời<input id="fill" type="text" autocomplete="off"></label><button id="checkFill" class="primary wide">Kiểm tra</button>' : ''}${choiceButtons(s.choice, done?.pick, !!done)}
${done ? `<div role="status" class="expl ${done.ok ? 'yes' : 'no'}"><b>${done.ok ? 'Chính xác!' : 'Đáp án đúng: ' + esc(c.a)}</b><p>${esc(c.why||c.text)}</p>${c.why?'<blockquote>'+esc(c.text)+'</blockquote>':''}<small>${esc(c.src)}</small></div><button class="primary wide" id="next" data-act="next">${last ? 'Xem kết quả' : 'Câu tiếp theo'}</button>` : ''}</section>`;
  } else
    body = `${twoSided('flip', 'flip', `<strong>${esc(c.q)}</strong>`, `<strong>${esc(c.a)}</strong>`)}<div id="under">${hint}</div>`;
  screen(
    'study',
    `<div class="center"><div class="bar"><button class="link" data-act="view">Về bộ thẻ</button><span class="tag">${s.mode === 2 ? `<span id="clock" role="timer">${clock()}</span>` : `${s.pos + 1} / ${len}`}</span>${starButton(i)}</div><div class="progress rail" role="progressbar" aria-label="Tiến độ" aria-valuemin="0" aria-valuemax="${len}" aria-valuenow="${filled}"><i style="width:${(100 * filled) / len}%"></i></div>${body}</div>`,
    top,
  );
  if ($('checkFill')) {
    $('checkFill').onclick = () => {
      if ($('fill').value.trim()) answer(key($('fill').value) === key(c.a) ? 0 : 1);
    };
    $('fill').onkeydown = (e) => {
      if (e.key === 'Enter') $('checkFill').click();
    };
  }
}
const hint = '<p class="dim hint">Tự trả lời trước khi lật. Trên máy tính, bấm phím cách để lật.</p>';
function flip() {
  const c = deck.cards[deck.session.order[deck.session.pos]],
    back = turn($('flip'));
  $('flip').focus({ preventScroll: true }); // để phím Tab đi tiếp tới các nút đánh giá
  $('under').innerHTML = back
    ? `<p class="dim hint" id="ask">Bạn nhớ thẻ này tới đâu?</p><div class="grades" role="group" aria-labelledby="ask">${GRADES.map((g, n) => `<button class="g${n + 1}" data-act="rate" data-arg="${n + 1}"><b>${g}</b><small>${interval(schedule(c, n + 1).scheduled_days)}</small></button>`).join('')}</div><div class="rec">${source(c)}</div>`
    : hint;
}
function answer(j) {
  const s = deck.session,
    i = s.order[s.pos],
    c = deck.cards[i];
  if (s.mode === 2) {
    if (j >= s.choices[i].a.length) return;
    s.answers[i] = { pick: j };
    save();
    render();
    return document.querySelectorAll('.ans')[j]?.focus({ preventScroll: true });
  }
  if (s.answers[i] || (!s.choice.claim && j >= s.choice.a.length)) return;
  const ok = s.choice.k === j;
  mark(c, ok);
  s.answers[i] = { ok, pick: j };
  if (!ok) s.miss.push(i);
  record([[c, ok]]);
  save();
  render();
  $('next').focus({ preventScroll: true });
  $('next').scrollIntoView({ block: 'nearest' });
}
function mark(c, ok) {
  c.wrong = !ok;
  if (!ok && c.sched) c.sched.due = new Date(); // làm sai thì ôn lại ngay hôm nay
}
function rate(grade) {
  const s = deck.session,
    i = s.order[s.pos],
    c = deck.cards[i];
  c.sched = schedule(c, grade);
  c.know = grade > 1;
  if (!c.know) s.miss.push(i);
  record([[c, c.know]]);
  next();
}
function next() {
  const s = deck.session;
  delete s.choice;
  if (++s.pos < s.order.length) {
    save();
    return resume();
  }
  finish(s.order.length - s.miss.length);
}
const clock = () => {
  const left = Math.max(0, Math.ceil((deck.session.ends - Date.now()) / 1000));
  return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
};
setInterval(() => {
  if (!$('clock')) return;
  if (Date.now() >= deck.session.ends) return submit();
  $('clock').textContent = clock();
}, 500);
function go(pos) {
  const s = deck.session;
  if (pos < 0 || pos >= s.order.length) return;
  s.pos = pos;
  save();
  render();
}
function handIn() {
  const s = deck.session,
    blank = s.order.length - Object.keys(s.answers).length;
  dialog(
    'Nộp bài?',
    `<p>${blank ? `Còn ${blank} câu chưa chọn, các câu này tính là sai.` : 'Bạn đã chọn đủ các câu.'}</p><button class="primary wide" data-act="submit">Xác nhận nộp</button>`,
  );
}
function submit() {
  modal.close();
  const s = deck.session,
    results = s.order.map((i) => [deck.cards[i], s.answers[i]?.pick === s.choices[i].k, i]);
  for (const [c, ok, i] of results) {
    mark(c, ok);
    if (!ok) s.miss.push(i);
  }
  record(results);
  finish(results.filter(([, ok]) => ok).length);
}
function finish(right) {
  const s = deck.session,
    n = s.order.length,
    b = s.miss.length;
  delete deck.session;
  save();
  const other = !s.mode && cache.some((d) => dueCount(d));
  screen(
    'done',
    `<div class="center"><section class="hero score"><div><p>${esc(deck.title)}</p><b class="big">${s.mode === 2 ? ((10 * right) / n).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : right + '/' + n}</b><p>${s.mode === 2 ? `điểm, đúng ${right} trên ${n} câu` : s.mode ? 'câu đúng' : 'thẻ đã nhớ'}</p>
<div class="row">${b ? `<button class="lime" id="redo">Ôn lại ${b} câu</button>` : ''}${other ? '<button class="darkbtn" data-act="review">Ôn tiếp thẻ đến hạn</button>' : ''}<button class="darkbtn" data-act="view">Về bộ thẻ</button></div></div></section>
${s.miss
  .map((i) => {
    const c = deck.cards[i],
      picked = s.choices?.[i].a[s.answers[i]?.pick];
    return `<article class="rec"><p class="q">${esc(c.q)}</p>${s.mode === 2 ? `<p class="mine">${picked === undefined ? 'Bỏ trống' : 'Bạn chọn: ' + esc(picked)}</p>` : ''}<p class="a">${esc(c.a)}</p>${source(c)}</article>`;
  })
  .join('')}</div>`,
  );
  if (b) $('redo').onclick = () => launch(s.mode === 2 ? 1 : s.mode, mix(s.miss));
}
const WEEK = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
function bars(values, first, unit) {
  const top = Math.max(1, ...values);
  return `<ol class="bars">${values
    .map((n, i) => {
      const d = new Date();
      d.setDate(d.getDate() + first + i);
      const day = first + i ? WEEK[d.getDay()] : 'Nay';
      return `<li aria-label="${d.toLocaleDateString('vi-VN')}: ${n} ${unit}"><span>${n || ''}</span><i style="height:${(100 * n) / top}%"></i><small>${day}</small></li>`;
    })
    .join('')}</ol>`;
}
async function stats() {
  if (busy) return;
  deck = null;
  modal.close();
  const s = summarize(await db('getAll', undefined, 'logs'), cache);
  const rate = (d) => Math.round((100 * d.ok) / d.n);
  screen(
    'stats',
    `<div class="center"><div class="bar"><h1>Thống kê học tập</h1><button class="link" data-act="home">Trang chính</button></div>
${
  s.total
    ? `<dl class="stats facts"><div><dt>Lượt trả lời hôm nay</dt><dd>${s.today}</dd></div><div><dt>Số ngày học liên tiếp</dt><dd>${s.streak}</dd></div><div><dt>Tỉ lệ đúng</dt><dd>${Math.round((100 * s.right) / s.total)}%</dd></div></dl>
<section class="box"><h2>Lượt trả lời trong 14 ngày qua</h2>${bars(s.perDay, -13, 'lượt trả lời')}</section>
<section class="box"><h2>Thẻ đến hạn trong 7 ngày tới</h2>${bars(s.ahead, 0, 'thẻ đến hạn')}</section>
${s.decks.length ? `<section class="box"><h2>Từng bộ thẻ</h2><table><thead><tr><th scope="col">Bộ thẻ</th><th scope="col">Lượt</th><th scope="col">Đúng</th></tr></thead><tbody>${s.decks.map((d) => `<tr><th scope="row">${esc(d.title)}</th><td>${d.n}</td><td>${rate(d)}%</td></tr>`).join('')}</tbody></table></section>` : ''}
${s.hard.length ? `<section class="box"><h2>Thẻ hay sai nhất</h2>${s.hard.map((c) => `<div class="rec"><p class="q">${esc(c.q)}</p><p class="a">${esc(c.a)}</p><p class="mine">Sai ${c.n} lần</p></div>`).join('')}</section>` : ''}`
    : '<p class="empty">Chưa có dữ liệu. Lật vài thẻ hoặc làm một lượt trắc nghiệm, kết quả sẽ hiện ở đây.</p>'
}</div>`,
  );
}
const actions = {
  home: () => home(),
  library: () => home(true),
  tab,
  browse: () => $('files').click(),
  dropFile(i) {
    if (busy) return;
    selections.splice(i, 1);
    chooseFiles([]);
  },
  demo,
  generate,
  cancel: () => abort.abort(),
  toMaker: () => $('maker').scrollIntoView(),
  openResume(i) {
    deck = cache[i];
    resume();
  },
  review,
  stats,
  backup,
  focusStudy(){if(!deck.session)launch(0,priority(deck.cards))},
  drive(){
    if(busy)return;
    configure(dialog,async()=>{
      const sets=await run('getAll'),logs=await run('getAll',undefined,'logs');
      return {sets,logs};
    },async data=>{
      const fresh=await run('getAll');
      const newer=data.sets.filter(d=>!fresh.some(x=>x.id===d.id&&x.time>=d.time));
      if(newer.length)await run('put',newer);
      if(data.logs.length)await run('put',data.logs,'logs');
      otherTabs.postMessage(0);
      cache=(await run('getAll')).sort((a,b)=>b.time-a.time);
      home(true);
      toast('Đã đồng bộ '+data.sets.length+' bộ với Drive.');
    })
  },
  pickBackup: () => $('restore').click(),
  openSet,
  view,
  downloadSet,
  removeSet,
  start,
  resume,
  continueOld() {
    modal.close();
    resume();
  },
  closeModal: () => modal.close(),
  more() {
    part += 15;
    renderList();
  },
  star,
  edit,
  delCard,
  dropCard(i) {
    deck.cards.splice(i, 1);
    resetEdit();
  },
  flip,
  rate,
  answer,
  next,
  go,
  handIn,
  submit,
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act](Number(el.dataset.arg), el);
});
document.addEventListener('keydown', (e) => {
  if (modal.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const digit = '1234'.indexOf(e.key);
  if ($('flip')) {
    if (e.key === ' ' && !e.target.closest('button:not(#flip), a, summary')) {
      e.preventDefault();
      flip();
    } else if (digit >= 0 && document.querySelector('.grades')) rate(digit + 1);
  } else if (document.querySelector('.ans')) {
    const i = 'abcd1234'.indexOf(e.key.toLowerCase());
    if (i >= 0 && e.key.length === 1) answer(i % 4);
    if (e.key === 'ArrowRight') $('clock') ? go(deck.session.pos + 1) : $('next') && next();
    if (e.key === 'ArrowLeft' && $('clock')) go(deck.session.pos - 1);
  }
});
window.addEventListener('popstate', ({ state }) => {
  modal.close();
  if (state === 'stats') stats();
  else if (state === 'study' && deck?.session) render();
  else if (state && deck) view();
  else home();
});
history.replaceState(null, '');
db('getAll').then((all) => {
  cache = all.sort((x, y) => y.time - x.time);
  const old = cache.filter(upgrade);
  if (old.length) db('put', old);
  home();
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js', { scope: './study' }).catch(() => {});
