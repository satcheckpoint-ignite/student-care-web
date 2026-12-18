import assert from 'node:assert/strict';
import { portraits } from '../avatar-art.js';
import { sceneSVG } from '../avatar-scenes.js';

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

// Both scenes may be visible at once. Each gradient reference must stay in its own SVG.
const gradientIds = new Set();
for (const [family, motion] of ['steam', 'leaffall', 'bubble', 'blinkStar'].entries()) {
  for (const preview of [false, true]) {
    const svg = sceneSVG(family, preview);
    assert.ok(svg.includes('class="scene-motion ' + motion + '"'));
    assert.doesNotMatch(svg, /undefined|NaN/);
    const local = new Set();
    for (const [, id] of svg.matchAll(/id="([^"]+)"/g)) {
      assert.ok(!gradientIds.has(id), 'Duplicate gradient ' + id);
      gradientIds.add(id);
      local.add(id);
    }
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) {
      assert.ok(local.has(ref), 'Missing gradient ' + ref);
    }
  }
}
