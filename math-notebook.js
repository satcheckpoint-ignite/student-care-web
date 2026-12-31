import { stickers } from './math-stickers.js?v=1';

export function mountNotebook(grid, dialog) {
  const header = document.querySelector('.calendar-weekdays');
  const original = [...header.children];
  const leaf = document.createElement('div');
  leaf.className = 'a2-leaf';
  grid.before(leaf);
  leaf.append(grid);
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const reduction = matchMedia('(prefers-reduced-motion: reduce)');
  const canMove = () => !reduction.matches && !document.hidden && !controller.signal.aborted;
  const anyDialog = () => document.querySelector('dialog[open]');
  const stampsSeen = new Set();
  let firstPen = true, activeTurn, visible = false, nextPet, lastPet = -1, pending;

  function replay(el, name, ms = 1200) {
    if (!el || !canMove()) return;
    clearTimeout(el.a2Timer);
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
    el.a2Timer = setTimeout(() => el.classList.remove(name), ms);
  }

  function schedule() {
    clearTimeout(nextPet);
    if (!visible || !canMove() || anyDialog()) return;
    nextPet = setTimeout(() => {
      const choices = pets.filter((_, i) => i !== lastPet);
      choices[Math.floor(Math.random() * choices.length)].click();
    }, 8000 + Math.random() * 7000);
  }

  const pets = stickers.map((art, i) => {
    const el = document.createElement('span');
    el.innerHTML = '<b class="weekday-word"></b>' + art;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.onclick = () => {
      if (!canMove() || anyDialog()) return;
      pets[lastPet]?.classList.remove('week-wave');
      lastPet = i;
      replay(el, 'week-wave', 1260);
      schedule();
    };
    el.onmouseenter = () => {
      if (matchMedia('(hover:hover) and (pointer:fine)').matches) el.click();
    };
    el.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    };
    return el;
  });
  function localize() {
    const en = document.documentElement.lang === 'en';
    const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
    header.setAttribute('aria-label', en ? 'Weekday stickers' : 'สติกเกอร์ประจำวัน');
    pets.forEach((el, i) => {
      const word = el.querySelector('b');
      const code = document.createElement('small');
      code.textContent = weekdays[i].slice(0, 3).toUpperCase();
      const th = ['จันทร์','อังคาร','พุธ','พฤหัสฯ','ศุกร์'][i];
      el.setAttribute('aria-label', en ? weekdays[i] : th);
      word.replaceChildren(...(en ? [weekdays[i].slice(0,3)] : [code, th]));
    });
  }
  header.replaceChildren(...pets);
  header.removeAttribute('aria-hidden');
  header.setAttribute('role','group');
  localize();
  const inView = new IntersectionObserver(([event]) => {
    visible = event.isIntersecting;
    schedule();
  }, { threshold: .15 });
  inView.observe(header);
  const onVisible = new IntersectionObserver(entries => {
    for (const {target: el, isIntersecting} of entries) {
      if (!isIntersecting || !el.isConnected || anyDialog() || !canMove()) continue;
      onVisible.unobserve(el);
      if (el.matches('.a2-today')) {
        if (firstPen) replay(el, 'pen-run');
        firstPen = false;
      } else if (el.matches('[data-state=booked]')) {
        replay(el, 'note-saved');
        pending = null;
      } else {
        const key = el.closest('[data-slot-key]').dataset.slotKey;
        if (!stampsSeen.has(key)) replay(el, 'ink-stamp');
        stampsSeen.add(key);
      }
    }
  }, { threshold: .5 });

  const tick='<svg class="a2-tick" aria-hidden="true" viewBox="0 0 21 19"><path d="M2 10 C4 11 5 14 7 16 Q12 8 19 2" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>';
 const ink='<svg class="a2-today" aria-hidden="true" viewBox="0 0 38 32" preserveAspectRatio="none"><path d="M27.7 3.8 C17.3 -.6 2 7.4 2.5 17.7 S17.6 31 27 27.1 C38.8 22.2 37.8 8.3 28.5 5.2 C23.7 3.8 18.8 4.5 15.5 6.3" pathLength="1" stroke="#c73a4d" stroke-linecap="round" stroke-width="2.35" fill="none"/></svg>';
 function decorate(){
    localize();
    onVisible.disconnect();
    const today=grid.querySelector('[aria-current=date]>span:first-child');
    if(today){
      if(!today.querySelector('.a2-today'))today.insertAdjacentHTML('afterbegin',ink);
      if(firstPen)onVisible.observe(today.querySelector('.a2-today'));
    }
    grid.querySelectorAll('.calendar-cell-title[data-state=booked] > :first-child').forEach(el=>{
      if(!el.querySelector('.a2-tick'))el.insertAdjacentHTML('afterbegin',tick);
    });
    if (pending) {
      const note = grid.querySelector('[data-slot-key='+JSON.stringify(pending)+'] [data-state=booked]');
      if (note) onVisible.observe(note);
    }
    grid.querySelectorAll('.calendar-full-stamp').forEach(el=>{
       if(!stampsSeen.has(el.closest('[data-slot-key]')?.dataset.slotKey))onVisible.observe(el);
    });
 }
 function cancelTurn(){
   if(activeTurn){activeTurn.forEach(a=>a.cancel());activeTurn=null}
   leaf.querySelector('.old-leaf')?.remove();leaf.classList.remove('a2-turning');leaf.style.minHeight='';
 }
 function before(month,to){
   cancelTurn();
   if(!month||month===to||!grid.children.length||!canMove()||anyDialog())return;
   const old=grid.cloneNode(true);old.removeAttribute('id');old.className='old-leaf';old.inert=true;old.setAttribute('aria-hidden','true');
   return {old,forward:to>month,height:grid.offsetHeight}
 }
 function after(turn){

    if(!turn||!canMove())return;
    const {old,forward,height}=turn;
    leaf.classList.add('a2-turning');leaf.style.minHeight=Math.max(height,grid.offsetHeight)+'px';
    old.style.setProperty('--fold-angle',forward?'90deg':'270deg');leaf.append(old);
    const dir=forward?-1:1;
    old.style.transformOrigin=forward?'left center':'right center';
    const lift=old.animate([
      {transform:'rotateY(0deg)',opacity:1},
      {transform:'rotateY('+dir*36+'deg)',opacity:.99,offset:.46},
      {transform:'rotateY('+dir*88+'deg)',opacity:0}
    ],{duration:475,easing:'cubic-bezier(.32,.06,.29,1)',fill:'forwards'});
    const reveal=grid.animate([{transform:'translateX('+(-dir*14)+'px)',opacity:.52},{transform:'none',opacity:1}],{duration:465,easing:'ease-out'});
    activeTurn=[lift,reveal];
    lift.onfinish=()=>{if(activeTurn?.[0]===lift)cancelTurn()};
 }

  function resume() {
    schedule();
    decorate();
  }
  document.addEventListener('visibilitychange', resume, options);
  document.addEventListener('close', resume, { ...options, capture:true });
  reduction.addEventListener('change', () => { cancelTurn(); resume(); }, options);
  return {
    before, after, decorate,
    confirmed(day) {
      pending = new Date(day).toISOString().slice(0, 10);
      const cell = grid.querySelector('[data-slot-key="' + pending + '"]');
      dialog.addEventListener('close', () => {
        if (cell?.getClientRects().length) cell.focus({preventScroll:true});
      }, { ...options, once:true });
    },
    destroy() {
      controller.abort();
      clearTimeout(nextPet);
      cancelTurn();
      inView.disconnect();
      onVisible.disconnect();
      header.replaceChildren(...original);
      header.setAttribute('aria-hidden','true');
      header.removeAttribute('role');
      header.removeAttribute('aria-label');
      leaf.replaceWith(grid);
    },
  };
}
