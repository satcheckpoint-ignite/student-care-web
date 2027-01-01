// Student-only weekday labels. Admin reuses the original header on sign-out.
export function mountNotebook(grid, dialog) {
  const header = document.querySelector('.calendar-weekdays');
  const original = [...header.children];
  const controller = new AbortController();
  function decorate() {
    const en = document.documentElement.lang === 'en';
    const days = en ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] : ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์'];
    header.replaceChildren(...days.map(day => {
      const label = document.createElement('span');
      label.textContent = day;
      return label;
    }));
  }
  decorate();
  return {
    decorate,
    before: (month, next) => month && month !== next,
    after(changed) {
      if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        grid.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 160 });
      }
    },
    confirmed(day) {
      const key = new Date(day).toISOString().slice(0, 10);
      dialog.addEventListener('close', () => {
        grid.querySelector('[data-slot-key="' + key + '"]')?.focus({ preventScroll: true });
      }, { signal: controller.signal, once: true });
    },
    destroy() {
      controller.abort();
      header.replaceChildren(...original);
    },
  };
}
