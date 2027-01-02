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

// The calendar rolls over at midnight in Bangkok. Access and reporting
// deadlines are separate from the dates that can appear in the schedule.
export function scheduleMonths(current) {
  return [current, adjacentMonth(current,1), adjacentMonth(current,2)];
}

export function scheduleVisibility(current, month) {
  if (month < current) return {state:'past'};
  if (scheduleMonths(current).includes(month)) return {state:'visible'};
  return {state:'future', from:adjacentMonth(month,-2)};
}

// Retain the return shape used by cached versions of the monthly chooser.
export function monthCards(tests, current) {
  return {months:scheduleMonths(current)};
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
