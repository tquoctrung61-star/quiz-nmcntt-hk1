import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

test('index.html (quiz 1.000 câu) không bị sửa', () => {
  const hash = createHash('sha256')
    .update(readFileSync(new URL('../index.html', import.meta.url)))
    .digest('hex');
  assert.equal(hash, '691280e16a75e77c649cfd47a2674c7bc63ce918f00f6e804e9982a373796dd8');
});
