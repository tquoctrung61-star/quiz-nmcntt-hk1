import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped } from './stamp.mjs';

test('study.html và sw.js mang đúng phiên bản của các file hiện tại', () => {
  for (const [name, text] of Object.entries(stamped()))
    assert.ok(
      readFileSync(new URL('../' + name, import.meta.url), 'utf8') === text,
      `${name}: chạy "npm run stamp"`,
    );
});
