import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { portraits, portraitSVG, resolvePortrait } from '../avatar-art.js';
import { rooms, sceneSVG } from '../avatar-scenes.js';

assert.equal(portraits.length, 64);
for (const kind of ['c','d']) assert.equal(portraits.filter(p => p.kind === kind).length, 32);
for (const key of ['id','name','en']) assert.equal(new Set(portraits.map(p => p[key])).size, 64);
const owner = '00000000-0000-4000-8000-000000000007';
assert.equal(resolvePortrait(owner,'cat').id, 'pet-marmalade');
assert.equal(resolvePortrait(owner,'husky').id, 'pet-sky');
for (const key of [undefined, 'initial', 'deer', 'panda', 'astronaut', 'unknown', '__proto__']) {
  const pet = resolvePortrait(owner,key);
  assert.ok(portraits.includes(pet));
  assert.equal(resolvePortrait(owner,key), pet);
}

const artwork = new Set();
const svgIds = new Set();
function validate(svg) {
  assert.doesNotMatch(svg, /undefined|NaN|furXX/);
  const local = new Set();
  for (const [, id] of svg.matchAll(/id="([^"]+)"/g)) {
    assert.ok(!svgIds.has(id), 'Duplicate clip path or gradient ' + id);
    svgIds.add(id);
    local.add(id);
  }
  for (const [, ref] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) {
    assert.ok(local.has(ref), 'Missing SVG reference ' + ref);
  }
}
const actions = {avatar:'wave', math:'volume', papers:'flip', seven:'tick', verbal:'write'};
assert.deepEqual(rooms, Object.keys(actions));
for (const pet of portraits) {
  assert.equal(resolvePortrait(owner, pet.id), pet);
  const svg = portraitSVG(pet);
  validate(svg);
  validate(portraitSVG(pet));
  artwork.add(svg.replaceAll(/avatar-fur-\d+/g,'fur'));
  for (const room of rooms) {
    for (const wide of [false, true]) {
      const scene = sceneSVG(room, pet, wide);
      validate(scene);
      assert.ok(scene.includes('class="'+actions[room]+'"'), room);
      assert.ok(scene.includes('class="eyes"'));
    }
  }
}
assert.equal(artwork.size, 64);

// Every scene animation, including overrides for a particular menu, resolves.
const css = readFileSync(new URL('../avatar-scenes.css',import.meta.url), 'utf8');
const names = new Set(Array.from(css.matchAll(/@keyframes\s+([\w-]+)/g), m => m[1]));
for (const [, name] of css.matchAll(/animation(?:-name)?:\s*([\w-]+)/g)) {
  if (name !== 'none') assert.ok(names.has(name), 'Missing keyframes for ' + name);
}
