import assert from 'node:assert/strict';
import { groupPapers } from '../math-papers.js';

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
console.log('Math paper years, links and notes passed');
