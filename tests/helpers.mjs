import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// ROOT=<thư mục bản cũ> chạy cùng bộ bài thử trên một phiên bản khác
export const ROOT = process.env.ROOT || fileURLToPath(new URL('..', import.meta.url));
export const JSZip = createRequire(import.meta.url)('../jszip.min.js');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };

export async function launch() {
  const server = createServer(async (req, res) => {
    try {
      const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
      const body = await readFile(join(ROOT, path));
      res.writeHead(200, {
        'content-type': (types[extname(path)] || 'application/octet-stream') + '; charset=utf-8',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const url = `http://127.0.0.1:${server.address().port}/`;
  return { browser, url, close: () => (server.close(), browser.close()) };
}

export async function open(env, options = {}) {
  const context = await env.browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    ...options,
  });
  const page = await context.newPage();
  page.errors = [];
  page.outside = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => (page.errors.push('dialog ' + d.message()), d.dismiss()));
  page.on(
    'request',
    (r) => /^https?:/.test(r.url()) && !r.url().startsWith(env.url) && page.outside.push(r.url()),
  );
  await page.goto(env.url + 'study.html');
  await page.waitForSelector('#build');
  return page;
}

const settled = (page) =>
  page.waitForFunction(
    () => document.querySelector('#records') || !document.querySelector('#build').disabled,
  );

export async function paste(page, text, limit = '20') {
  await page.click('#pt');
  await page.fill('#paste', text);
  await page.selectOption('#limit', limit);
  await page.click('#build');
  await settled(page);
}

export async function upload(page, files, limit = '20') {
  await page.setInputFiles('#files', files);
  await page.waitForSelector('#chosen div');
  await page.selectOption('#limit', limit);
  await page.click('#build');
  await settled(page);
}

export const file = (name, buffer) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(buffer),
});

export const decks = (page) =>
  page.evaluate(
    () =>
      new Promise((ok, fail) => {
        const open = indexedDB.open('lat-the-v1');
        open.onerror = fail;
        open.onsuccess = () => {
          const all = open.result.transaction('sets').objectStore('sets').getAll();
          all.onsuccess = () => (open.result.close(), ok(all.result.sort((a, b) => b.time - a.time)));
        };
      }),
  );

// chọn phương án đúng hoặc sai theo đáp án đã lưu
export async function pick(page, right = true) {
  const [deck] = await decks(page);
  const { a, k } = deck.session.choice;
  await page
    .locator('.ans')
    .nth(right ? k : (k + 1) % a.length)
    .click();
}
