// npm run stamp: ghi mã phiên bản vào study.html và sw.js,
// để trình duyệt không trộn file cũ trong bộ nhớ đệm với file mới sau khi deploy.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');
const files = (dir) =>
  readdirSync(new URL(dir, root), { withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => f.name)
    .sort();

export function stamped() {
  const parts = files('study/'),
    fonts = files('study/fonts/');
  let page = read('study.html'),
    worker = read('sw.js');
  const plain = [page, worker]
    .join()
    .replace(/\?v=\w+|VERSION = '\w+'|'sha256-[^']*'|"importmap">.*?<|FILES = \[.*?\]/gs, '');
  const hash = createHash('sha256').update(plain);
  for (const f of [...parts.map((n) => 'study/' + n), 'jszip.min.js', 'pdf.min.js', 'pdf.worker.min.js'])
    hash.update(readFileSync(new URL(f, root)));
  const v = hash.digest('hex').slice(0, 8);
  const modules = parts.filter((n) => n.endsWith('.js') && n !== 'app.js');
  const map = JSON.stringify({
    imports: Object.fromEntries(modules.map((n) => [`./study/${n}`, `./study/${n}?v=${v}`])),
  });
  page = page
    .replace(/\?v=\w+/g, '?v=' + v)
    .replace(/(<script type="importmap">).*?(<\/script>)/s, `$1${map}$2`)
    .replace(/'sha256-[^']*'/, `'sha256-${createHash('sha256').update(map).digest('base64')}'`);
  const list = [
    './study.html',
    './manifest.webmanifest',
    './icons/icon.svg',
    './jszip.min.js',
    ...parts.map((n) => `./study/${n}?v=${v}`),
    ...fonts.map((n) => `./study/fonts/${n}`),
  ];
  worker = worker
    .replace(/VERSION = '\w+'/, `VERSION = '${v}'`)
    .replace(/FILES = \[.*?\]/s, `FILES = ${JSON.stringify(list, null, 2).replaceAll('"', "'")}`);
  return { 'study.html': page, 'sw.js': worker };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const [name, text] of Object.entries(stamped())) writeFileSync(new URL(name, root), text);
