import assert from 'node:assert/strict';
import { groupPapers, studentCollections } from '../math-papers.js';

const { tips, years, groups } = groupPapers([
  { note: 'Practice tips' },
  { heading: ' 2024 ' },
  { title: '▶️ SAT Math March 2024', url: 'https://example.org/march' },
  { note: 'March notes' },
  { heading: 'Extra resources', url: 'https://example.org/extra' },
  { heading: '2026', title: 'December', url: 'https://example.org/dec' },
  { heading: '2026', title: 'November', url: 'https://example.org/nov' },
  { heading: '2024', title: 'June', url: 'https://example.org/june', note: 'June notes' },
  { heading: '2027', title: 'No link', url: '' },
  { title: 'Invalid link', url: 'javascript:void(0)' }
]);
assert.deepEqual(tips, ['Practice tips']);
assert.deepEqual(years, ['2026', '2024']);
assert.deepEqual(groups.get('2026').map(p => p.title), ['December', 'November']);
assert.deepEqual(groups.get('2024').map(p => [p.title, p.note]), [
  ['SAT Math March 2024', ''], ['2024', 'March notes'], ['June', 'June notes']
]);
assert.equal(groups.get('Extra resources')[0].url, 'https://example.org/extra');
assert.equal(groupPapers([]).groups.size, 0);
assert.equal(groupPapers([{ url: 'https://example.org/test' }]).groups.get('').length, 1);
const { collections, notes } = studentCollections([
  { note: '▶️ Digital SAT ▶️ Desmos ▶️ ตรวจเฉลย' },
  { note: 'Additional instruction' },
  { heading: '2025', title: 'Digital SAT March 2025', url: 'https://example.org/march' },
  { title: 'Bluebook SAT Math Practice Tests', url: 'https://example.org/solutions' },
  { heading: 'รวมเฉลย Bluebook' },
  { title: 'Test 2', url: 'https://example.org/second' },
  { heading: '2026', title: 'June', url: 'https://example.org/june', note: 'Keep me' }
]);
assert.deepEqual(notes, ['Additional instruction']);
assert.deepEqual(collections.map(c => c.key), ['2026', '2025', 'bluebook']);
assert.equal(collections[0].files[0].note, 'Keep me');
assert.deepEqual(collections[1].files.map(f => f.title), ['Digital SAT March 2025']);
assert.deepEqual(collections[2].files.map(f => f.url), ['https://example.org/solutions', 'https://example.org/second']);
assert.equal(studentCollections([{heading:'Bluebook', url:'https://example.org/only'}]).collections[0].bluebook, true);
assert.equal(studentCollections([{heading:'2026', url:'https://example.org/year'}]).collections.length, 1);
assert.deepEqual(studentCollections([]).collections, []);
console.log('Math paper years, Bluebook, links and notes passed');
