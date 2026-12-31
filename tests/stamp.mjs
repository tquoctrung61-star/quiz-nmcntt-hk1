// npm run stamp: ghi mã phiên bản của thư mục study/ vào study.html,
// để trình duyệt không trộn file cũ trong bộ nhớ đệm với file mới sau khi deploy.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url);
export const html = () => readFileSync(new URL('study.html', root), 'utf8');
export function version() {
  const hash = createHash('sha256');
  for (const name of readdirSync(new URL('study/', root)).sort())
    hash.update(readFileSync(new URL('study/' + name, root)));
  return hash.digest('hex').slice(0, 8);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync(new URL('study.html', root), html().replace(/\?v=\w+/g, '?v=' + version()));
