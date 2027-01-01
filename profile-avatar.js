import { portraits, resolvePortrait, portraitSVG } from './avatar-art.js?v=2';
import { sceneSVG } from './avatar-scenes.js?v=3';

const get = id => document.getElementById(id);
const lang = () => document.documentElement.lang === 'en' ? 1 : 0;
const text = (th, en) => lang() ? en : th;
const nameOf = pet => text(pet.name, pet.en);
const families = ['c','d'].map(kind => portraits.filter(p => p.kind === kind));
const icons={
 play:'<path d="M7 4v16l13-8Z" fill="currentColor"/>',
 pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
 cat:'<path d="M4 10 4.5 3l5 3a12 12 0 0 1 5 0l5-3 .5 7c4 15-20 15-16 0ZM8.5 12v1m7-1v1m-4 2h1m-8-1-3-1m3 3H1m19-2 3-1m-3 3h3"/>',
 dog:'<path d="M5 13c-5 3-5-5 0-9 2-2 4-1 4 .8q3-1 6 0C15 3 17 2 19 4c5 4 5 12 0 9m-14 1C5 24 19 24 19 14M9 4 5 14M15 4l4 10M9 12v.6m6-.6v.6m-4 2.4h2l-1 1Z"/>',
 check:'<path stroke-width="2.8" d="m5 12 4.5 4.5L19 7"/>',
};
const icon=(n,size=21)=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[n]+'</svg>';
// Only trusted, locally drawn art is inserted as SVG. The stored key only selects a portrait.
function paintScene(host, room, pet, paused) {
  if (!pet || (host.dataset.scene === room && host.dataset.pet === pet.id)) return;
  const previous = host.lastElementChild;
  host.dataset.scene = room;
  host.dataset.pet = pet.id;
  host.innerHTML = sceneSVG(room, pet, host.id === 'home-scene');
  if (!previous || paused || !host.offsetWidth) return;
  const current = host.lastElementChild;
  host.prepend(previous);
  current.classList.add('enter');
  setTimeout(() => {
    previous.remove();
    current.classList.remove('enter');
  }, 480);
}

function clearScene(host) {
  host.replaceChildren();
  delete host.dataset.pet;
  delete host.dataset.scene;
}

function button(html, action) {
  const el = document.createElement('button');
  el.type = 'button';
  el.innerHTML = html;
  el.onclick = action;
  return el;
}

export function createAvatarPicker(db) {
  const opener = get('profile-avatar'), change = get('avatar-change');
  const home = get('home-scene'), hero = get('home-reader');
  const dialog = get('avatar-dialog'), preview = get('preview-scene');
  const groups = get('avatar-groups');
  const choices = get('avatar-options'), notice = get('avatar-notice');
  const save = get('avatar-save'), close = get('avatar-close');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let profile, saved, draft, savedKey, last;
  let revision = 0, busy = false, active = 'math';
  let paused = media.matches;
  try {
    const pref = localStorage.getItem('checkpoint-scene-paused');
    if (pref !== null) paused = pref === 'true';
  } catch {}

  function updatePause() {
    const label = paused ? text('เล่นภาพเคลื่อนไหว', 'Resume animation') : text('หยุดภาพเคลื่อนไหว', 'Pause animation');
    for (const host of [home, preview]) host.classList.toggle('still', paused);
    for (const id of ['scene-toggle', 'avatar-pause']) get(id).title = get(id).ariaLabel = label;
    get('avatar-pause').innerHTML = icon(paused ? 'play' : 'pause', 18);
  }
  get('scene-toggle').onclick = get('avatar-pause').onclick = () => {
    paused = !paused;
    updatePause();
    try { localStorage.setItem('checkpoint-scene-paused', String(paused)); } catch {}
  };
  media.addEventListener('change', () => { paused = media.matches; updatePause(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => home.classList.toggle('offscreen', !entry.isIntersecting));
    observer.observe(home);
  }

  function setScene(room) {
    active = room;
    if (profile) paintScene(home, room, saved, paused);
  }

  function paint() {
    for (const id of ['avatar-face', 'home-face']) get(id).innerHTML = saved ? portraitSVG(saved) : '';
    if (profile) setScene(active);
    else clearScene(home);
  }

  function greet() {
    const face = get('home-face');
    if (profile && !paused) face.animate({ transform: ['none','rotate(-9deg)','rotate(3deg)','none'] }, { duration: 680 });
  }

  function celebrate(motion, container) {
    if (!profile || !container) return;
    const reader = document.createElement('span');
    reader.className = 'avatar-reward';
    reader.setAttribute('aria-hidden','true');
    reader.innerHTML = portraitSVG(saved);
    if (!paused) reader.dataset.motion = motion;
    if (motion === 'party') {
      const banner = document.createElement('div');
      banner.className = 'avatar-completed';
      banner.setAttribute('role','status');
      banner.append(reader, text('ส่งครบทั้ง 2 Module แล้ว', 'Both modules submitted'));
      container.prepend(banner);
    } else container.prepend(reader);
  }

  function updateControls() {
    save.innerHTML = busy ? text('กำลังบันทึก…','Saving…') : icon('check') + text('บันทึก Avatar','Save Avatar');
    for (const b of dialog.querySelectorAll('button')) b.disabled = busy;
    save.disabled = busy || savedKey === draft?.id;
  }

  function localize() {
    updatePause();
    opener.title = opener.ariaLabel = hero.title = hero.ariaLabel = text('เปลี่ยนรูปโปรไฟล์','Change profile picture');
    change.textContent = text('เปลี่ยน Avatar','Change avatar');
    get('avatar-title').textContent = text('เลือก Avatar','Choose Avatar');
    get('avatar-room').textContent = text('ห้องนั่งเล่น','Living room');
    get('avatar-activity').textContent = text('โบกมือทักทาย','Waving hello');
    close.ariaLabel = text('ปิดโดยไม่บันทึก','Close without saving');
    get('avatar-prev').ariaLabel = text('ตัวก่อนหน้า','Previous avatar');
    get('avatar-next').ariaLabel = text('ตัวถัดไป','Next avatar');
    groups.ariaLabel = text('หมวด Avatar','Avatar categories');
    updateControls();
  }

  function showGroup(family) {
    Array.from(groups.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === family)));
    choices.replaceChildren(...families[family].map(pet => {
      const b = button('<span class="avatar-face">'+portraitSVG(pet)+'<i>'+icon('check',14)+'</i></span><span class="pet-name"></span>', () => select(pet));
      b.lastElementChild.textContent = nameOf(pet);
      b.dataset.avatar = pet.id;
      return b;
    }));
    choices.scrollTop = 0;
  }

  function select(pet) {
    draft = pet;
    notice.textContent = '';
    const family = pet.kind === 'c' ? 0 : 1;
    last[family] = pet;
    if (groups.children[family].getAttribute('aria-pressed') !== 'true') showGroup(family);
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.avatar === pet.id));
    get('avatar-preview-name').textContent = nameOf(pet);
    paintScene(preview, 'avatar', draft, paused);
    updateControls();
    if (dialog.open) choices.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
  }

  function renderPicker() {
    const names = [text('น้องแมว','Cats'), text('น้องหมา','Dogs')];
    groups.replaceChildren(...families.map((list, i) => button(icon(i ? 'dog' : 'cat') + names[i] + '<b>'+list.length+'</b>', () => select(last[i]))));
    select(draft);
  }

  function open() {
    if (!profile || busy || dialog.open) return;
    draft = saved;
    last = families.map(list => list[0]);
    renderPicker();
    dialog.showModal();
    choices.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
  }

  function step(offset) {
    select(portraits[(portraits.indexOf(draft) + portraits.length + offset) % portraits.length]);
  }
  get('avatar-prev').onclick = () => step(-1);
  get('avatar-next').onclick = () => step(1);
  opener.onclick = change.onclick = hero.onclick = open;
  close.onclick = () => { if (!busy) dialog.close(); };
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    choices.replaceChildren();
    clearScene(preview);
    notice.textContent = '';
  });

  save.addEventListener('click', async () => {
    if (!profile || busy || savedKey === draft.id) return;
    const version = revision, owner = profile.id, selected = draft;
    busy = true;
    notice.textContent = '';
    updateControls();
    try {
      const { data: auth, error: authError } = await db.auth.getSession();
      if (version !== revision) return;
      if (authError || auth.session?.user.id !== owner) throw Error();
      const { data, error } = await db.auth.updateUser({ data: { checkpoint_avatar: selected.id } });
      if (version !== revision) return;
      if (error || data.user?.id !== owner) throw Error();
      saved = selected;
      savedKey = saved.id;
      paint();
      dialog.close();
      greet();
    } catch {
      if (version === revision) notice.textContent = text('บันทึกรูปไม่สำเร็จ กรุณาลองอีกครั้ง','Could not save your picture. Please try again.');
    } finally {
      if (version === revision) { busy = false; updateControls(); }
    }
  });

  return {
    greet, celebrate, setScene,
    refreshLanguage() {
      localize();
      if (dialog.open) renderPicker();
    },
    setUser(person, key) {
      revision++;
      profile = person;
      active = 'math';
      savedKey = key;
      draft = saved = person ? resolvePortrait(person.id, key) : null;
      busy = false;
      if (dialog.open) dialog.close();
      opener.hidden = !person;
      localize();
      paint();
    },
  };
}
