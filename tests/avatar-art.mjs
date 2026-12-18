import assert from 'node:assert/strict';
import { portraits } from '../avatar-art.js';

// These IDs are stored in existing students' checkpoint_avatar metadata.
const original = ['deer', 'fox', 'rabbit', 'owl', 'bear', 'cat', 'panda', 'penguin'];
const ids = new Set(portraits.map(item => item.id));
for (const id of original) assert.ok(ids.has(id), 'Missing saved avatar ' + id);

assert.equal(portraits.length, 4 * 16);
assert.equal(ids.size, portraits.length);
assert.equal(new Set(portraits.map(item => item.face)).size, portraits.length);
for (const item of portraits) {
  assert.ok(item.name.trim() && item.en.trim(), item.id);
  assert.doesNotMatch(item.face, /undefined|NaN/);
}
