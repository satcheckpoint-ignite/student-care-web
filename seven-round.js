// Match the month attached by the course sync, even when the 30 days cross a month.
const bangkok = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit'
});

export function sevenMonth(access) {
  if (!access?.seven_days) return '';
  let latest = '';
  for (const { seven_month: month } of access.course_items || []) {
    if (/^\d{4}-(0[1-9]|1[012])$/.test(month) && month > latest) latest = month;
  }
  return latest;
}

// Supabase enforces the same limit before returning the list or opening a report.
export function roundTests(tests, month) {
  if (!month) return [];
  return tests.filter(test => {
    const opened = Date.parse(test.opens);
    return Number.isFinite(opened) && bangkok.format(opened) === month;
  }).sort((a,b) => Date.parse(a.opens)-Date.parse(b.opens) || a.id.localeCompare(b.id)).slice(0,7);
}
