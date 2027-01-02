// Group published tests by their opening date in Thailand, independent of purchase.
const bangkok = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit'
});

export function sevenMonth(time) {
  return bangkok.format(new Date(time));
}

export function adjacentMonth(month, step) {
  const [y,m]=month.split('-').map(Number);
  return sevenMonth(Date.UTC(y,m-1+step,1));
}

// Older cached versions of seven.js still import this named export.
export function monthBounds(tests, today, end) {
  const months = [today.slice(0,7), ...tests.map(t=>sevenMonth(t.opens))];
  if (end) months.push(end.slice(0,7));
  months.sort();
  return [months[0],months.at(-1)];
}

// The inclusive access period only selects the initial two or three cards.
// Keep other published months reachable, including results from a renewal.
export function monthCards(tests, current, end, first) {
  const lastDay = Date.parse(end+'T00:00:00+07:00');
  const start = Number.isFinite(lastDay) ? sevenMonth(lastDay-59*86400000) : current;
  const stop = Number.isFinite(lastDay) ? sevenMonth(lastDay) : adjacentMonth(current,1);
  const initial = start <= current && current <= stop ? start : current;
  const visible = [initial, adjacentMonth(initial,1)];
  if (visible[1] < stop) visible.push(adjacentMonth(initial,2));
  const previous = adjacentMonth(initial,-1);
  if (visible.length === 2 && tests.some(t=>t.status==='done' && sevenMonth(t.opens)===previous)) {
    visible.unshift(previous);
  }
  const months = [...new Set([...visible,...tests.map(t=>sevenMonth(t.opens))])].sort();
  const size = visible.length;
  const index = Math.min(months.length-size,months.indexOf(months.includes(first)?first:visible[0]));
  return {
    months:months.slice(index,index+size),
    previous:months[index-1],
    next:months[index+size] && months[index+1]
  };
}

export function openingPage(tests, selectedId) {
  const selected = tests.findIndex(t=>t.id===selectedId);
  if (selected>=0) return selected;
  for (const status of ['resume','next','open','locked']) {
    const page=tests.findIndex(t=>t.status===status);
    if (page>=0) return page;
  }
  return Math.max(0,tests.findLastIndex(t=>t.status==='done'));
}

// Reports keep their existing 720-hour lifetime, even on a renewed account.
export function reportUntil(closeMs, end) {
  const deadline=closeMs+30*86400000;
  const accessEnd=Date.parse(end+'T23:59:59.999+07:00');
  return Number.isFinite(accessEnd)?Math.min(accessEnd,deadline):deadline;
}

export function roundTests(tests, month) {
  if (!month) return [];
  return tests.filter(test => {
    const opened = Date.parse(test.opens);
    return Number.isFinite(opened) && bangkok.format(opened) === month;
  }).sort((a,b) => Date.parse(a.opens)-Date.parse(b.opens) || a.id.localeCompare(b.id)).slice(0,7);
}
