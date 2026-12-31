// Các chức năng đã chạy từ bản đầu tiên. Mỗi thay đổi phải giữ nguyên những bài này.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { JSZip, decks, file, launch, open, paste, pick, upload } from './helpers.mjs';

let env;
before(async () => (env = await launch()));
after(() => env.close());

const notes = [
  'RAM là bộ nhớ làm việc tạm thời của máy tính.',
  'CPU là bộ phận thực hiện lệnh và xử lý phép tính.',
  'DNS là hệ thống phân giải tên miền thành địa chỉ IP.',
  'SQL là ngôn ngữ truy vấn dữ liệu có cấu trúc.',
].join('\n');
const answers = (deck) => deck.cards.map((c) => c.a).sort();

test('ghi chú mẫu tạo bộ học', async () => {
  const page = await open(env);
  await page.click('text=Thử với ghi chú mẫu');
  await page.waitForSelector('#records');
  assert.equal((await decks(page))[0].cards.length, 8);
  assert.deepEqual(page.errors, []);
  assert.deepEqual(page.outside, [], 'không gửi gì ra ngoài');
});

test('trắc nghiệm: chấm, tiếp tục sau khi tải lại, ôn câu sai', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#quiz');
  await page.click('#begin');
  await pick(page, false);
  assert.match(await page.innerText('.expl'), /Đáp án đúng/);
  await page.click('#next');
  while ((await decks(page))[0].session.pos !== 1);
  await page.reload();
  await page.click('.deck');
  await page.click('text=Tiếp tục trắc nghiệm · 2/4');
  for (let i = 0; i < 3; i++) {
    const [deck] = await decks(page);
    await page.keyboard.press('abcd'[deck.session.choice.k]);
    assert.match(await page.innerText('.expl'), /Chính xác/);
    await page.keyboard.press('ArrowRight');
  }
  assert.match(await page.innerText('#app'), /3 \/ 4 câu đúng/);
  await page.click('#redo');
  await pick(page);
  await page.click('#next');
  assert.match(await page.innerText('#app'), /1 \/ 1 câu đúng/);
  assert.equal((await decks(page))[0].cards.filter((c) => c.wrong).length, 0);
  assert.deepEqual(page.errors, []);
});

test('flashcard: lật bằng phím cách, ghi đã nhớ và cần ôn', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.click('#flash');
  await page.click('#begin');
  await page.keyboard.press('Space');
  await page.click('text=Đã nhớ');
  await page.click('#flip');
  await page.click('text=Cần ôn lại');
  assert.equal((await decks(page))[0].cards.filter((c) => c.know).length, 1);
  assert.equal((await decks(page))[0].session.pos, 2);
});

test('tìm, đánh dấu, thêm, sửa, xóa thẻ, xóa bộ', async () => {
  const page = await open(env);
  await paste(page, notes);
  await page.fill('#search', 'dns');
  assert.equal(await page.locator('.rec').count(), 1);
  await page.click('text=☆ Lưu');
  assert.equal(await page.innerText('#starCount'), '1');
  await page.fill('#search', '');
  await page.click('text=+ Thêm thẻ');
  await page.fill('#question', 'Câu tự thêm?');
  await page.fill('#answer', 'Có');
  await page.click('text=Lưu thẻ');
  assert.equal((await decks(page))[0].cards.length, 5);
  await page.fill('#search', 'tự thêm');
  await page.click('.rec >> text=Sửa');
  await page.fill('#answer', 'Đã sửa');
  await page.click('text=Lưu thẻ');
  assert.ok(answers((await decks(page))[0]).includes('Đã sửa'));
  await page.fill('#search', 'tự thêm');
  await page.click('.rec >> text=Sửa');
  await page.click('text=Xóa thẻ');
  await page.click('text=Xác nhận xóa');
  assert.equal((await decks(page))[0].cards.length, 4);
  await page.click('text=Xóa bộ');
  await page.click('text=Xác nhận xóa bộ');
  await page.waitForSelector('.empty');
  assert.equal((await decks(page)).length, 0);
});

test('đọc TXT, DOCX, PPTX, PDF và ZIP', async () => {
  const p = (tag, s) => `<${tag}:p><${tag}:r><${tag}:t>${s}</${tag}:t></${tag}:r></${tag}:p>`;
  const [ram, cpu, dns, sql] = notes.split('\n');
  const docx = new JSZip();
  docx.file('word/document.xml', `<w:document xmlns:w="w"><w:body>${p('w', cpu)}</w:body></w:document>`);
  const pptx = new JSZip();
  pptx.file('ppt/slides/slide1.xml', `<p:sld xmlns:p="p" xmlns:a="a">${p('a', dns)}</p:sld>`);
  const maker = await env.browser.newPage();
  await maker.setContent(`<meta charset="utf-8"><p style="font:20px sans-serif">${sql}</p>`);
  const pdf = await maker.pdf();
  await maker.close();
  const zip = new JSZip();
  zip.file('a.txt', ram);
  zip.file('b.docx', await docx.generateAsync({ type: 'nodebuffer' }));
  zip.file('c.pptx', await pptx.generateAsync({ type: 'nodebuffer' }));
  zip.file('d.pdf', pdf);
  const page = await open(env);
  await upload(page, [file('tat-ca.zip', await zip.generateAsync({ type: 'nodebuffer' }))]);
  const [deck] = await decks(page);
  assert.deepEqual(answers(deck), ['CPU', 'DNS', 'RAM', 'SQL']);
  assert.deepEqual(deck.notes, []);
  assert.ok(
    deck.cards.some((c) => c.src.includes('Slide 1')) && deck.cards.some((c) => c.src.includes('Trang 1')),
  );
});

test('nội dung tài liệu không chạy được thành mã', async () => {
  const page = await open(env);
  const bad = '<img src=x onerror=alert(1)>';
  await upload(page, [file(`${bad}.txt`, `DNS là ${bad} hệ thống phân giải tên miền.\n${notes}`)]);
  await page.click('#quiz');
  await page.click('#begin');
  await pick(page);
  await page.click('.logo');
  assert.equal(await page.locator('img').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('màn hình điện thoại không tràn ngang', async () => {
  const page = await open(env, { viewport: { width: 360, height: 740 } });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(await over(), 0);
  await paste(page, notes);
  assert.equal(await over(), 0);
  await page.click('#quiz');
  await page.click('#begin');
  assert.equal(await over(), 0);
});
