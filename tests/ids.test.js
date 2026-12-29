import test from 'node:test';
import assert from 'node:assert/strict';
import { makeId } from '../src/ids.js';

test('makeId 带前缀且不重复', () => {
  const ids = new Set(Array.from({ length: 100 }, () => makeId('set')));
  assert.equal(ids.size, 100);
  assert.ok([...ids].every((id) => id.startsWith('set-')));
});
