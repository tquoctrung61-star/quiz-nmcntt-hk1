import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { html, version } from './stamp.mjs';

test('study.html trỏ đúng phiên bản của mọi file trong study/', () => {
  const page = html();
  for (const name of readdirSync(new URL('../study/', import.meta.url)))
    assert.ok(page.includes(`./study/${name}?v=${version()}"`), `${name}: chạy "npm run stamp"`);
});
