// Lịch ôn, thi thử, thống kê, sao lưu, offline
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decks, file, launch, open, paste, upload } from './helpers.mjs';

let env;
before(async () => (env = await launch()));
after(() => env.close());

const notes = Array.from(
  { length: 12 },
  (_, i) => `Thuật ngữ ${'ABCDEFGHIJKL'[i]}: phần giải thích riêng cho mục số ${i + 1}`,
).join('\n');
const days = (n) => n * 864e5;

test('lịch ôn: thẻ đến hạn hiện ở trang chính và ôn được ngay', async () => {
  const page = await open(env);
  await page.clock.install();
  await paste(page, notes);
  await page.click('#flash');
  await page.click('#begin');
  for (const g of [1, 3, 4]) {
    await page.click('#flip');
    await page.click('.g' + g);
  }
  await page.click('.logo');
  assert.equal(await page.innerText('.due b'), '0');
  await page.clock.fastForward(days(3));
  await page.reload();
  await page.waitForSelector('#today .lime');
  assert.match(await page.innerText('#today'), /2 thẻ đến hạn trong 1 bộ/);
  await page.click('#today .lime');
  await page.waitForSelector('[data-act="continueOld"]');
  assert.equal((await decks(page))[0].session.pos,3);
  await page.click('#begin');
  assert.match(await page.innerText('.tag'), /1 \/ 2/);
  assert.deepEqual(page.errors, []);
});

test('thi thử: đổi đáp án, tải lại không thêm giờ, nộp và chấm điểm', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#exam');
  await page.fill('#count', '10');
  await page.fill('#minutes', '5');
  await page.click('#begin');
  const right = async (n) => {
    const { session } = (await decks(page))[0];
    return session.choices[session.order[n]].k;
  };
  const ends = (await decks(page))[0].session.ends;
  await page
    .locator('.ans')
    .nth(((await right(0)) + 1) % 4)
    .click();
  assert.equal(await page.locator('.yes, .no, .expl').count(), 0, 'chưa nộp thì không lộ đáp án');
  for (let n = 0; n < 9; n++) {
    await page
      .locator('.ans')
      .nth(await right(n))
      .click();
    await page.click('text=Câu sau');
  }
  while ((await decks(page))[0].session.pos !== 9);
  await page.reload();
  await page.click('.deck');
  await page.click('text=Tiếp tục thi thử (10/10)');
  assert.equal((await decks(page))[0].session.ends, ends);
  assert.equal(await page.locator('.map .filled').count(), 9);
  await page.click('text=Nộp bài');
  assert.match(await page.innerText('dialog'), /Còn 1 câu/);
  await page.click('text=Xác nhận nộp');
  assert.match(await page.innerText('.score'), /9\s+điểm, đúng 9 trên 10 câu/);
  assert.match(await page.innerText('#app'), /Bỏ trống/);
  assert.deepEqual(page.errors, []);
});

test('thi thử: hết giờ thì tự nộp', async () => {
  const page = await open(env);
  await page.clock.install();
  await paste(page, notes);
  await page.click('#exam');
  await page.fill('#minutes', '1');
  await page.click('#begin');
  await page.click('text=Nộp bài');
  await page.clock.runFor(61000);
  await page.waitForSelector('.score');
  assert.equal(await page.locator('dialog[open]').count(), 0);
});

test('thống kê đếm đúng, sao lưu rồi khôi phục trên máy khác', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#flash');
  await page.click('#begin');
  for (const g of [1, 3, 3, 4]) {
    await page.click('#flip');
    await page.click('.g' + g);
  }
  await page.click('text=Thống kê');
  await page.waitForSelector('.facts');
  assert.deepEqual(await page.locator('.facts dd').allInnerTexts(), ['4', '1', '75%']);
  await page.click('.logo');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('text=Sao lưu')]);
  const saved = await readFile(await download.path());
  const other = await open(env);
  await other.setInputFiles('#restore', file('a.json', saved));
  await other.waitForSelector('.deck');
  assert.match(await other.innerText('.deck'), /3 đã nhớ/);
  await other.click('text=Thống kê');
  await other.waitForSelector('.facts');
  assert.deepEqual(await other.locator('.facts dd').allInnerTexts(), ['4', '1', '75%']);
  await other.click('.logo');
  await other.setInputFiles('#restore', file('b.json', '{"a":1}'));
  await other.waitForSelector('text=không phải file sao lưu');
  assert.deepEqual([...page.errors, ...other.errors], []);
});

test('nút Quay lại của trình duyệt về màn hình trước', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#quiz');
  await page.click('#begin');
  await page.goBack();
  await page.waitForSelector('#records');
  await page.goBack();
  await page.waitForSelector('#build');
});

test('mất mạng vẫn mở và học được, không can thiệp trang quiz cũ', async () => {
  const page = await open(env, { serviceWorkers: 'allow' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#build');
  const maker = await env.browser.newPage();
  await maker.setContent('<p>Central Processing Unit: processor that executes program instructions</p>');
  await upload(page,[file('offline.pdf',await maker.pdf())]);
  assert.equal((await decks(page))[0].cards[0].a, 'Central Processing Unit');
  await page.click('.logo');
  await paste(page, notes);
  assert.equal((await decks(page))[0].cards.length, 12);
  await page.context().setOffline(false);
  await page.goto(env.url + 'index.html');
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
  assert.deepEqual(page.errors, []);
});

test('đề thi khôi phục cùng đáp án, vị trí, giờ kết thúc và không bị ôn nhanh ghi đè', async () => {
  const p = await open(env);
  await p.clock.install();
  await paste(p, notes);
  await p.click('#flash');
  await p.click('#begin');
  await p.click('#flip');
  await p.click('.g1');
  await p.click('.logo');
  await p.clock.fastForward(days(3));
  await p.reload();
  await p.click('.deck');
  await p.click('#exam');
  await p.click('#begin');
  await p.locator('.ans').first().click();
  await p.click('text=Câu sau');
  await p.click('.logo');
  const old = (await decks(p))[0].session;
  assert.equal(old.mode,2);
  assert.equal(old.pos,1);
  await p.click('#today .lime');
  await p.click('[data-act="continueOld"]');
  assert.deepEqual((await decks(p))[0].session,old);
  await p.click('.logo');
  const [d] = await Promise.all([p.waitForEvent('download'),p.click('text=Sao lưu')]);
  const other = await open(env);
  await other.setInputFiles('#restore',file('restore.json',await readFile(await d.path())));
  await other.click('[data-act="openResume"]');
  assert.deepEqual((await decks(other))[0].session,old);
  assert.deepEqual(other.errors,[]);
});

test('chính sách bảo mật chặn mã lạ và kết nối ra ngoài', async () => {
  const page = await open(env);
  const blocked = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.hacked = true';
    document.body.append(s);
    return (
      !window.hacked &&
      (await fetch('https://example.com').then(
        () => false,
        () => true,
      ))
    );
  });
  assert.equal(blocked, true);
});
