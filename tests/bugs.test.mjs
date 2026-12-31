// Mỗi lỗi đã gặp có một bài thử để không tái phát.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decks, file, launch, open, paste, pick, upload } from './helpers.mjs';

let env;
before(async () => (env = await launch()));
after(() => env.close());

const notes = [
  'RAM là bộ nhớ làm việc tạm thời của máy tính.',
  'CPU là bộ phận thực hiện lệnh và xử lý phép tính.',
  'DNS là hệ thống phân giải tên miền thành địa chỉ IP.',
  'SQL là ngôn ngữ truy vấn dữ liệu có cấu trúc.',
].join('\n');
const status = (page) => page.innerText('#status');

test('TSV: xuất rồi nhập lại đủ thẻ và đúng từng chữ', async () => {
  const rows = Array.from({ length: 50 }, (_, i) => [`Câu số ${i + 1}?`, `Đáp án ${i + 1}`]);
  rows.push(
    ['2 trừ 7 bằng mấy?', '-5'],
    ['Ô bắt đầu bằng dấu nháy?', "'=A1"],
    ['1. Câu có đáp án dài?', 'dài '.repeat(70).trim()],
  );
  const page = await open(env);
  await upload(page, [
    file('goc.tsv', rows.map((r) => r.map((s) => s.replace(/^(?='*[=+\-@])/, "'")).join('\t')).join('\n')),
  ]);
  const pairs = async () => (await decks(page))[0].cards.map((c) => [c.q, c.a]);
  assert.deepEqual(await pairs(), rows);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('text=Xuất TSV')]);
  const saved = await readFile(await download.path());
  await page.click('.logo');
  await upload(page, [file('lai.tsv', saved)]);
  assert.deepEqual(await pairs(), rows);
});

test('TSV: dòng thiếu cột hoặc trùng được báo', async () => {
  const page = await open(env);
  await upload(page, [file('a.tsv', 'Câu một?\tMột\nchỉ có một cột\nCâu một?\tLặp lại')]);
  const [deck] = await decks(page);
  assert.equal(deck.cards.length, 1);
  assert.match(deck.notes.join(), /Bỏ 2 dòng/);
});

test('hai tab cùng một bộ không ghi đè tiến độ', async () => {
  const a = await open(env);
  await paste(a, notes);
  const b = await a.context().newPage();
  await b.goto(env.url + 'study.html');
  await b.click('.deck');
  await a.click('#flash');
  await a.click('#begin');
  for (let i = 0; i < 4; i++) {
    await a.click('#flip');
    await a.click('text=Đã nhớ');
  }
  await b.waitForSelector('text=4 đã nhớ');
  await b.locator('text=☆ Lưu').first().click();
  const [deck] = await decks(b);
  assert.equal(deck.cards.filter((c) => c.know).length, 4);
  assert.equal(deck.cards.filter((c) => c.star).length, 1);
  await a.click('text=Về bộ học');
  await a.click('text=Xóa bộ');
  await a.click('text=Xác nhận xóa bộ');
  await b.waitForSelector('.empty');
});

test('phím cách bấm đúng nút đang chọn', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#flash');
  await page.click('#begin');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Đã nhớ');
  await page.keyboard.press('Space');
  await page.waitForSelector('text=Flashcard · 2 / 4');
  assert.equal((await decks(page))[0].cards.filter((c) => c.know).length, 1);
});

test('TXT mã UTF-16 và Windows-1258 đọc đúng dấu', async () => {
  const text = 'DNS là hệ thống phân giải tên miền thành địa chỉ IP.';
  const page = await open(env);
  await upload(page, [file('utf16.txt', Buffer.from('\ufeff' + text, 'utf16le'))]);
  assert.match((await decks(page))[0].cards[0].q, /hệ thống phân giải tên miền/);
  await page.click('.logo');
  // "RAM là bộ nhớ tạm thời của máy tính." theo Windows-1258
  const old = Buffer.from(
    '52414d206ce02062f4f2206e68f5ec207461f26d207468f5cc69206375d261206de1792074ed6e682e',
    'hex',
  );
  await upload(page, [file('cu.txt', old)]);
  assert.match((await decks(page))[0].cards[0].q, /bộ nhớ tạm thời của máy tính/);
  assert.match((await decks(page))[0].notes.join(), /không phải UTF-8/);
});

test('đọc PDF trên trình duyệt chưa có API mới', async () => {
  const kill =
    'delete Promise.try;delete Promise.withResolvers;delete URL.parse;delete Uint8Array.prototype.toHex;' +
    'delete Uint8Array.fromBase64;delete Uint8Array.prototype.toBase64;delete Math.sumPrecise;' +
    'delete Map.prototype.getOrInsertComputed;delete WeakMap.prototype.getOrInsertComputed;';
  const maker = await env.browser.newPage();
  await maker.setContent(`<meta charset="utf-8"><p style="font:20px sans-serif">${notes.split('\n')[2]}</p>`);
  const pdf = await maker.pdf();
  const page = await open(env);
  for (const name of ['pdf.min.js', 'pdf.worker.min.js'])
    await page.context().route('**/' + name, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: kill + (await response.text()) });
    });
  await upload(page, [file('a.pdf', pdf)]);
  assert.equal((await decks(page))[0]?.cards[0].a, 'DNS', await page.innerText('#app'));
});

test('hủy được khi đang đọc file', async () => {
  const page = await open(env);
  await page.context().route('**/pdf.min.js*', () => {}); // không bao giờ tải xong
  await page.setInputFiles('#files', [file('a.pdf', '%PDF-1.4')]);
  await page.waitForSelector('#chosen div');
  await page.click('#build');
  await page.click('text=Hủy');
  assert.match(await status(page), /Đã hủy/);
  await paste(page, notes);
  assert.equal((await decks(page))[0].cards.length, 4);
});

test('sửa thẻ giữ "Đã nhớ" và lượt đang làm', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#flash');
  await page.click('#begin');
  await page.click('#flip');
  await page.click('text=Đã nhớ');
  await page.click('text=Về bộ học');
  await page.locator('.rec', { hasText: 'Đã nhớ' }).locator('text=Sửa').click();
  await page.fill('#answer', '-5 độ');
  await page.click('text=Lưu thẻ');
  const [deck] = await decks(page);
  assert.equal(deck.cards.find((c) => c.know)?.a, '-5 độ');
  assert.equal(deck.session.pos, 1);
  await page.click('text=Tiếp tục flashcard · 2/4');
  await page.click('text=Về bộ học');
  await page.click('#quiz');
  await page.click('#begin');
  await pick(page);
  assert.deepEqual(page.errors, []);
});
