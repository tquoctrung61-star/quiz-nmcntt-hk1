import { esc, key, mix, tidy, uid, wait } from './text.js';
import { extract, importTsv } from './extract.js';
import { addText, readDoc } from './read.js';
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
async function db(op, value) {
  if (op !== 'getAll') writes++;
  try {
    const result = await run(op, value);
    if (op !== 'getAll') otherTabs.postMessage(0);
    return result;
  } catch {
    store.ok = false;
    toast('Không thể lưu trên trình duyệt. Hãy xuất bộ thẻ để giữ lại.');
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
  if (!deck) return $('library') && ($('library').innerHTML = library());
  const latest = all.find((d) => d.id === deck.id);
  if (!latest) {
    home(true);
    return toast('Bộ học này đã bị xóa ở tab khác.');
  }
  if (latest.time === deck.time) return;
  const moved = latest.cards.length !== deck.cards.length;
  deck = latest;
  modal.close();
  if (deck.session && app.querySelector('.progress')) render();
  else if ($('records') || app.querySelector('.progress') || moved) view(); // còn lại là trang kết quả, giữ nguyên
  toast('Bộ học vừa được cập nhật ở tab khác.');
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
const sample =
  'RAM là bộ nhớ làm việc tạm thời, mất dữ liệu khi tắt máy.\nCPU là bộ phận thực hiện lệnh và xử lý phép tính.\nDNS là hệ thống phân giải tên miền thành địa chỉ IP.\nRouter là thiết bị chuyển tiếp gói tin giữa các mạng.\nSQL là ngôn ngữ truy vấn dữ liệu có cấu trúc.\nKhóa chính: Một cột hoặc nhóm cột xác định duy nhất mỗi bản ghi.\nHọc có giám sát là phương pháp học từ các mẫu có nhãn.\nHọc không giám sát là phương pháp tìm cấu trúc trong dữ liệu chưa gán nhãn.';
function home(scroll = false) {
  if (busy) return;
  deck = null;
  modal.close();
  selections = [];
  app.innerHTML = `<section class="hero"><div><div class="label">Góc tự học</div><h1>Biến tài liệu thành bài ôn</h1><p>Tải bài giảng hoặc dán ghi chú để tạo thẻ ghi nhớ và câu hỏi trắc nghiệm. Mở lại từng đoạn gốc khi cần kiểm tra đáp án.</p></div><svg viewBox="0 0 250 146" aria-hidden="true"><g transform="rotate(-13 110 78)"><rect x="29" y="14" width="151" height="109" rx="14" fill="#59978c"/><rect x="47" y="21" width="152" height="109" rx="14" fill="#cef79f" stroke="#113c44" stroke-width="3"/></g><g transform="rotate(9 135 72)"><rect x="68" y="18" width="151" height="109" rx="14" fill="#fcfffa" stroke="#113c44" stroke-width="3"/><path d="M86 43h46M86 65h82M86 81h70M86 97h47" stroke="#9fc7b9" stroke-width="7" stroke-linecap="round"/><path d="M86 43h42" stroke="#13685c" stroke-width="7" stroke-linecap="round"/><circle cx="200" cy="100" r="26" fill="#09685c"/><path d="M188 100l9 8 15-19" fill="none" stroke="#cbf596" stroke-width="5" stroke-linecap="round"/></g><path d="M28 4v20M18 14h20M229 19v14M222 26h14" stroke="#caf490" stroke-width="3"/></svg></section>
<div class="split"><section class="panel"><div class="tabs"><button id="ft" class="on" data-act="tab" data-arg="0">Tải tài liệu</button><button id="pt" data-act="tab" data-arg="1">Dán văn bản</button></div><div id="fileBox"><input type="file" multiple id="files" hidden accept=".pdf,.docx,.pptx,.txt,.md,.zip,.tsv" ><button id="drop" class="drop" data-act="browse"><svg width="42" height="42" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="22" fill="#d5f0df"/><path d="M22 27V11m-7 7 7-7 7 7M11 26v6h22v-6" fill="none" stroke="#09685c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><strong>Chọn file hoặc kéo thả vào đây</strong><small>PDF · DOCX · PPTX · TXT · MD · TSV · ZIP</small></button><div id="chosen" class="filelist"></div><small>Tối đa 250 MB tổng cộng. PDF cần có lớp văn bản.</small></div><div id="textBox" hidden><textarea id="paste" maxlength="2000000" placeholder="Dán ghi chú hoặc các cặp thuật ngữ và định nghĩa, mỗi cặp một dòng…"></textarea><small>Gợi ý &nbsp; DNS là hệ thống phân giải tên miền thành địa chỉ IP.</small></div><div class="block"><button class="flat" data-act="demo">Thử với ghi chú mẫu về CNTT</button></div></section>
<section class="panel"><h2>Tạo bộ học</h2><label class="field">Tên bộ học<input type="text" maxlength="90" id="title" placeholder="Tự đặt theo tên tài liệu"></label><label class="field">Số thẻ tối đa<select id="limit"><option>10</option><option selected>20</option><option>50</option><option>100</option><option>200</option></select></label><button class="primary wide block" id="build" data-act="generate">Phân tích và tạo bộ học</button><p class="muted small block">Web nhận diện thuật ngữ và ẩn từ khóa trong câu. Số thẻ tùy nội dung, file TSV được nhập đủ mọi thẻ. Bạn có thể sửa từng thẻ trước khi luyện.</p><div class="warn" id="status" role="status"></div><button class="wide" id="cancel" data-act="cancel" hidden>Hủy</button></section></div>
<div id="library">${library()}</div>`;
  $('files').onchange = (e) => {
    chooseFiles(e.target.files);
    e.target.value = '';
  };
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
  else window.scrollTo(0, 0);
}
function library() {
  return `<div class="spread sp"><h2>Bộ đã lưu <span class="tag">${cache.length}</span></h2><span class="small muted">${store.ok ? 'Trên trình duyệt này' : 'Tạm thời trong phiên này'}</span></div>
${cache.length ? '<div class="decks">' + cache.map((d, i) => '<button class="deck" data-act="openSet" data-arg="' + i + '"><div class="spread"><span class="tag">' + d.cards.length + ' thẻ</span><small>' + new Date(d.time).toLocaleDateString('vi-VN') + '</small></div><h3>' + esc(d.title) + '</h3><div>' + progress(d) + '<small>' + d.cards.filter((c) => c.know).length + ' đã nhớ · ' + d.cards.filter((c) => c.wrong).length + ' câu sai</small></div></button>').join('') + '</div>' : '<div class="empty muted">Bộ học đầu tiên sẽ xuất hiện ở đây. Khi đổi thiết bị, bạn có thể xuất thẻ và nhập lại bằng file TSV.</div>'}`;
}
function progress(d) {
  return (
    '<div class="rail"><i style="width:' +
    (100 * d.cards.filter((c) => c.know).length) / d.cards.length +
    '%"></i></div>'
  );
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
  $('title').value = 'Nhập môn CNTT · Bộ mẫu';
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
      extent: 0,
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
    cards.push(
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
    save();
    selections = [];
    view();
  } catch (e) {
    status(signal.aborted ? 'Đã hủy.' : 'Chưa thể tạo bộ học. ' + e.message);
  } finally {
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
function source(c) {
  return (
    '<details><summary>' + esc(c.src) + '</summary><div class="source">' + esc(c.text) + '</div></details>'
  );
}
function view() {
  part = 0;
  window.scrollTo(0, 0);
  let list = deck.cards,
    known = list.filter((c) => c.know).length,
    wrong = list.filter((c) => c.wrong).length;
  app.innerHTML =
    '<div class="center"><div class="spread"><button class="flat" data-act="home">Trang chính</button><div class="row"><button data-act="downloadSet">Xuất TSV</button><button class="red" data-act="removeSet">Xóa bộ</button></div></div><div class="cover block"><div class="label">Bộ học · ' +
    list.length +
    ' thẻ</div><h1 class="block">' +
    esc(deck.title) +
    '</h1><p>' +
    known +
    ' đã nhớ · ' +
    wrong +
    ' câu sai · <span id="starCount">' +
    list.filter((c) => c.star).length +
    '</span> đã đánh dấu</p><div class="row"><button class="lime" id="flash" data-act="start" data-arg="0">Học flashcard</button><button id="quiz" data-act="start" data-arg="1">Làm trắc nghiệm</button></div></div>' +
    (deck.session
      ? '<button class="wide block" data-act="resume">Tiếp tục ' +
        (deck.session.mode ? 'trắc nghiệm' : 'flashcard') +
        ' · ' +
        (deck.session.pos + 1) +
        '/' +
        deck.session.order.length +
        '</button>'
      : '') +
    (deck.notes.length ? '<div class="warn">' + deck.notes.map(esc).join('<br>') + '</div>' : '') +
    '<div class="stats small">Hãy đối chiếu các thẻ tự tạo với đoạn gốc bên dưới. Phương án nhiễu được lấy từ cùng bộ học. Khi không có phương án nhiễu, hãy tự nhập đáp án.</div>' +
    '<div class="spread sp"><h2>Xem và chỉnh thẻ</h2><button data-act="edit" data-arg="-1">+ Thêm thẻ</button></div><input type="text" id="search" placeholder="Tìm câu hỏi hoặc đáp án" ><div id="records"></div></div>';
  $('search').oninput = () => {
    part = 0;
    renderList();
  };
  renderList();
}
function renderList() {
  let filter = key($('search').value),
    list = deck.cards.map((c, i) => [c, i]).filter(([c]) => key(c.q + ' ' + c.a).includes(filter));
  $('records').innerHTML =
    list
      .slice(0, part + 15)
      .map(
        ([c, i]) =>
          '<div class="rec"><div class="spread"><span class="tag">Thẻ ' +
          (i + 1) +
          (c.know ? ' · Đã nhớ' : '') +
          (c.wrong ? ' · Sai' : '') +
          '</span><div class="row"><button class="flat" data-act="star" data-arg="' +
          i +
          '">' +
          (c.star ? '★ Đã lưu' : '☆ Lưu') +
          '</button><button data-act="edit" data-arg="' +
          i +
          '">Sửa</button></div></div><p><b>' +
          esc(c.q) +
          '</b></p><p class="flat" style="padding:0">' +
          esc(c.a) +
          '</p>' +
          source(c) +
          '</div>',
      )
      .join('') +
    (list.length > part + 15
      ? '<button class="block wide" data-act="more">Xem thêm</button>'
      : list.length
        ? ''
        : '<p class="block">Không tìm thấy thẻ.</p>');
}
function dialog(title, body) {
  modal.innerHTML =
    '<div class="spread"><h2>' +
    title +
    '</h2><button class="flat" data-act="closeModal" aria-label="Đóng">✕</button></div>' +
    body;
  if (!modal.open) modal.showModal();
}
function star(i, el) {
  let c = deck.cards[i];
  c.star = !c.star;
  save();
  el.textContent = c.star ? '★ Đã lưu' : '☆ Lưu';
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
      (c ? '' : endsSession('Thêm thẻ')) +
      '<div class="spread block">' +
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
      deck.cards.unshift({ q, a, src: 'Thẻ tự soạn', text: q + ' ' + a, kind: 'pair' });
      return resetEdit();
    }
    Object.assign(c, { q, a, kind: 'pair' });
    const s = deck.session;
    if (s && s.order[s.pos] === i && !s.answers[i]) delete s.choice;
    save();
    modal.close();
    view();
  };
}
function delCard(i) {
  dialog(
    'Xóa thẻ này?',
    '<p class="block">' +
      esc(deck.cards[i].q) +
      '</p>' +
      endsSession('Xóa thẻ') +
      '<button class="red block" data-act="dropCard" data-arg="' +
      i +
      '">Xác nhận xóa</button>',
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
    'Xóa bộ học?',
    '<p class="block">Xóa ' +
      esc(deck.title) +
      ' và tiến độ của bộ này khỏi trình duyệt. Không thể hoàn tác.</p><button class="red wide block" id="delete">Xác nhận xóa bộ</button>',
  );
  $('delete').onclick = async () => {
    await db('delete', deck.id);
    cache = cache.filter((x) => x.id !== deck.id);
    home(true);
  };
}
function downloadSet() {
  let safe = (s) => s.replace(/[\t\r\n]/g, ' ').replace(/^(?='*[=+\-@])/, "'");
  let str = deck.cards.map((c) => safe(c.q) + '\t' + safe(c.a)).join('\n');
  let link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(['\uFEFF' + str], { type: 'text/tab-separated-values;charset=utf-8' }),
  );
  link.download = deck.title.replace(/[^\p{L}0-9 -]/gu, '_') + '.tsv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function start(mode) {
  let choices = [
    ['all', 'Toàn bộ thẻ', () => true],
    ['hard', 'Chưa nhớ', (c) => !c.know],
    ['wrong', 'Trắc nghiệm sai', (c) => c.wrong],
    ['stars', 'Đã đánh dấu', (c) => c.star],
  ].map(([id, name, fn]) => ({
    id,
    name,
    items: deck.cards.map((c, i) => (fn(c) ? i : -1)).filter((i) => i >= 0),
  }));
  dialog(
    mode ? 'Làm trắc nghiệm' : 'Học flashcard',
    '<label class="field">Phạm vi<select id="scope">' +
      choices
        .filter((o) => o.items.length)
        .map((o) => '<option value="' + o.id + '">' + o.name + ' (' + o.items.length + ')</option>')
        .join('') +
      '</select></label><div class="block"><label><input type="checkbox" id="random" checked> Trộn thứ tự thẻ</label></div>' +
      (deck.session
        ? '<p class="warn">Bắt đầu lượt mới sẽ thay lượt đang làm của bộ này.</p><button class="wide" data-act="continueOld">Tiếp tục lượt cũ</button>'
        : '') +
      '<button class="primary block wide" id="begin">Bắt đầu</button>',
  );
  $('begin').onclick = () => {
    let ids = choices.find((x) => x.id === $('scope').value).items;
    modal.close();
    launch(mode, $('random').checked ? mix(ids) : ids);
  };
}
function launch(mode, order) {
  deck.session = { mode, order, pos: 0, miss: [], answers: {} };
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
let flipped = false;
function resume() {
  flipped = false;
  render(true);
}
function render(scroll = false) {
  let s = deck.session,
    i = s.order[s.pos],
    c = deck.cards[i],
    len = s.order.length,
    done = s.answers[i],
    last = s.pos === len - 1;
  let html =
    '<div class="center"><div class="spread"><button class="flat" data-act="view">Về bộ học</button><span class="tag">' +
    (s.mode ? 'Trắc nghiệm' : 'Flashcard') +
    ' · ' +
    (s.pos + 1) +
    ' / ' +
    len +
    '</span><button data-act="star" data-arg="' +
    i +
    '">' +
    (c.star ? '★ Đã lưu' : '☆ Lưu') +
    '</button></div><div class="progress rail"><i style="width:' +
    (100 * (s.pos + (done ? 1 : 0))) / len +
    '%"></i></div>';
  if (s.mode) {
    if (!s.choice) {
      s.choice = options(c);
      save();
    }
    let opt = s.choice;
    html +=
      '<section class="panel"><div class="label">Câu ' +
      (s.pos + 1) +
      '</div><h2 class="studyq">' +
      esc(c.q) +
      (opt.claim && !done
        ? '<br><input id="fill" type="text" placeholder="Nhập câu trả lời"><button id="checkFill" class="primary wide block">Kiểm tra</button>'
        : '') +
      '</h2><div class="choices">' +
      opt.a
        .map(
          (x, j) =>
            '<button class="ans ' +
            (done ? (j === opt.k ? 'yes' : done.pick === j ? 'no' : '') : '') +
            '" ' +
            (done ? 'disabled' : '') +
            ' data-act="answer" data-arg="' +
            j +
            '"><b>' +
            'ABCD'[j] +
            '</b><span>' +
            esc(x) +
            '</span></button>',
        )
        .join('') +
      '</div>';
    if (done)
      html +=
        '<div role="status" class="expl ' +
        (done.ok ? 'yes' : 'no') +
        '"><b>' +
        (done.ok ? 'Chính xác!' : 'Đáp án đúng · ' + esc(c.a)) +
        '</b><p>' +
        esc(c.text) +
        '</p><small>' +
        esc(c.src) +
        '</small></div><button class="primary wide block" id="next" data-act="next">' +
        (last ? 'Xem kết quả' : 'Câu tiếp theo') +
        '</button>';
    html += '</section>';
  } else {
    html +=
      '<button id="flip" class="flash ' +
      (flipped ? 'back' : '') +
      '" data-act="flip"><div class="label">' +
      (flipped ? 'Mặt sau · Đáp án' : 'Mặt trước · Câu hỏi') +
      '</div><strong>' +
      esc(flipped ? c.a : c.q) +
      '</strong><small>Chạm để lật thẻ</small></button>' +
      (flipped
        ? '<div class="two block"><button class="no" data-act="rate" data-arg="0">Cần ôn lại</button><button class="primary" data-act="rate" data-arg="1">Đã nhớ</button></div><div class="rec">' +
          source(c) +
          '</div>'
        : '<p class="muted small block">Tự trả lời trước khi lật. Nhấn phím cách để xem mặt sau.</p>');
  }
  app.innerHTML = html + '</div>';
  if ($('checkFill')) {
    $('checkFill').onclick = () => {
      if ($('fill').value.trim()) answer(key($('fill').value) === key(c.a) ? 0 : 1);
    };
    $('fill').onkeydown = (e) => {
      if (e.key === 'Enter') $('checkFill').click();
    };
  }
  if (scroll) window.scrollTo(0, 0);
}
function flip() {
  flipped = !flipped;
  render();
  $('flip').classList.add('flip');
  $('flip').focus({ preventScroll: true });
}
function answer(j) {
  let s = deck.session,
    i = s.order[s.pos];
  if (s.answers[i] || (!s.choice.claim && j >= s.choice.a.length)) return;
  let ok = s.choice.k === j;
  deck.cards[i].wrong = !ok;
  s.answers[i] = { ok, pick: j };
  if (!ok) s.miss.push(i);
  save();
  render();
  $('next').scrollIntoView({ block: 'nearest' });
}
function rate(ok) {
  let s = deck.session,
    i = s.order[s.pos];
  deck.cards[i].know = ok;
  if (!ok) s.miss.push(i);
  next();
}
function next() {
  let s = deck.session;
  delete s.choice;
  if (++s.pos < s.order.length) {
    save();
    resume();
    return;
  }
  delete deck.session;
  save();
  let n = s.order.length,
    b = s.miss.length;
  window.scrollTo(0, 0);
  app.innerHTML =
    '<div class="center"><div class="cover"><div class="label">Hoàn thành lượt học</div><h1 class="block">' +
    (n - b) +
    ' / ' +
    n +
    (s.mode ? ' câu đúng' : ' thẻ đã nhớ') +
    '</h1><p>' +
    esc(deck.title) +
    '</p><div class="row">' +
    (b ? '<button class="lime" id="redo">Ôn lại ' + b + ' câu</button>' : '') +
    '<button data-act="view">Về bộ học</button><button data-act="start" data-arg="' +
    (s.mode ? 0 : 1) +
    '">' +
    (s.mode ? 'Học flashcard' : 'Làm quiz') +
    '</button></div></div>' +
    s.miss
      .map(
        (i) =>
          '<div class="rec"><b>' +
          esc(deck.cards[i].q) +
          '</b><p class="flat">' +
          esc(deck.cards[i].a) +
          '</p>' +
          source(deck.cards[i]) +
          '</div>',
      )
      .join('') +
    '</div>';
  if (b) $('redo').onclick = () => launch(s.mode, mix(s.miss));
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
  rate: (ok) => rate(!!ok),
  answer,
  next,
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act](Number(el.dataset.arg), el);
});
document.addEventListener('keydown', (e) => {
  if (modal.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if ($('flip') && e.key === ' ') {
    if (e.target.closest('button:not(#flip), a, summary')) return;
    e.preventDefault();
    flip();
  } else if (document.querySelector('.ans')) {
    let i = 'abcd1234'.indexOf(e.key.toLowerCase());
    if (i >= 0 && e.key.length === 1) answer(i % 4);
    if (e.key === 'ArrowRight' && $('next')) next();
  }
});
db('getAll').then((a) => {
  cache = a.sort((x, y) => y.time - x.time);
  home();
});
