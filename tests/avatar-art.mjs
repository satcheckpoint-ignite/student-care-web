import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { portraits, resolvePortrait } from '../avatar-art.js';

assert.equal(portraits.length, 6);
for (const kind of ['d','c']) assert.equal(portraits.filter(p => p.kind === kind).length, 3);
for (const key of ['id','name','en','src']) assert.equal(new Set(portraits.map(p => p[key])).size, 6);

const owner = '00000000-0000-4000-8000-000000000007';
for (const [key, name] of [
  ['cat','Marmalade'], ['husky','Mochi'], ['pet-mochi','Mali'], ['pet-maple','Maple'],
  ['pet-piano','Truffle'], ['pet-pangpond','Yuzu'], ['pet-yuki','Mochi'], ['pet-rocky','Maple'],
]) assert.equal(resolvePortrait(owner, key).en, name);
for (const key of [undefined, 'initial', 'deer', 'panda', 'astronaut', 'unknown', '__proto__', '../../bad.svg']) {
  const pet = resolvePortrait(owner, key);
  assert.ok(portraits.includes(pet));
  assert.equal(resolvePortrait(owner, key), pet);
}

const files = new URL('../avatars/', import.meta.url);
assert.deepEqual(readdirSync(files).sort(), [...portraits.map(p => p.src.split('/').at(-1)), 'orbit.svg'].sort());
const artwork = new Set();
for (const pet of portraits) {
  assert.equal(resolvePortrait(owner, pet.id), pet);
  assert.match(pet.src, /^\.\/avatars\/\d\d-[a-z]+\.svg$/);
  const svg = readFileSync(new URL('../'+pet.src,import.meta.url), 'utf8');
  assert.match(svg, /viewBox="0 0 200 200"/);
  assert.ok(svg.includes(pet.name));
  assert.doesNotMatch(svg, /undefined|NaN|<script|href=|<foreignObject/i);
  const ids = [...svg.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, ref] of svg.matchAll(/url\(#([\w-]+)/g)) assert.ok(ids.includes(ref));
  artwork.add(svg);
}
assert.equal(artwork.size, 6);
