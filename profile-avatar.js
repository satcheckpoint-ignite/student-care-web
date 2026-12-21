import { portraits, drawPortrait, drawReader } from './avatar-art.js?v=1';
import { sceneSVG } from './avatar-scenes.js?v=1';

const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
const families = [['เพื่อนซี้','Friends'], ['ในป่า','Forest'], ['ใต้น้ำ','Ocean'], ['แฟนตาซี','Fantasy']];
const get = id => document.getElementById(id);
const familySize = 16;
// Initials share the reading corner with the first family.
const familyOf = item => Math.max(0, Math.floor(portraits.indexOf(item) / familySize));

function paintScene(host, item, preview = false) {
  const family = familyOf(item);
  if (host.dataset.scene === String(family)) return;
  const previous = host.firstElementChild;
  host.dataset.scene = String(family);
  host.innerHTML = sceneSVG(family, preview);
  if (previous && host.offsetWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Start with the new scene underneath, then fade out the previous one.
    host.append(previous);
    const transition = previous.animate({ opacity: [1, 0] }, { duration: 520, easing: 'ease-out' });
    transition.onfinish = () => previous.remove();
  }
}

function clearScene(host) {
  host.replaceChildren();
  delete host.dataset.scene;
}

function replay(node, motion) {
  delete node.dataset.motion;
  void node.offsetWidth;
  node.dataset.motion = motion;
}

export function createAvatarPicker(db) {
  const opener = get('profile-avatar');
  const change = get('avatar-change');
  const hero = get('home-reader');
  const scene = get('home-scene');
  const previewScene = get('preview-scene');
  const toggle = get('scene-toggle');
  const portrait = get('home-face');
  const dialog = get('avatar-dialog');
  const groups = get('avatar-groups');
  const choices = get('avatar-options');
  const preview = get('avatar-preview');
  const letter = get('avatar-initial');
  const notice = get('avatar-notice');
  const save = get('avatar-save');
  const cancel = get('avatar-cancel');
  const close = get('avatar-close');
  let profile, saved, draft, initial, revision = 0, busy = false, category = 0;
  let paused = false;
  try { paused = localStorage.getItem('checkpoint-scene-paused') === 'true'; } catch {}

  function updatePause() {
    scene.classList.toggle('still', paused);
    previewScene.classList.toggle('still', paused);
    toggle.title = toggle.ariaLabel = paused ? text('เล่นฉากต่อ', 'Resume background animation')
      : text('พักฉาก', 'Pause background animation');
  }
  toggle.onclick = () => {
    paused = !paused;
    updatePause();
    try { localStorage.setItem('checkpoint-scene-paused', String(paused)); } catch {}
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => scene.classList.toggle('offscreen', !entry.isIntersecting));
    observer.observe(scene);
  }

  function localize() {
    updatePause();
    opener.title = opener.ariaLabel = text('เปลี่ยนรูปโปรไฟล์', 'Change profile picture');
    change.textContent = text('เปลี่ยน Avatar', 'Change avatar');
    hero.ariaLabel = text('เล่นท่าทักทายอีกครั้ง', 'Replay greeting');
    get('avatar-title').textContent = text('เลือก Avatar', 'Choose your avatar');
    cancel.textContent = text('ยกเลิก', 'Cancel');
    close.ariaLabel = text('ปิด', 'Close');
    groups.ariaLabel = text('หมวด Avatar', 'Avatar categories');
    letter.textContent = text('อักษรชื่อ', 'Initial');
    updateControls();
  }

  function updateControls() {
    save.textContent = busy ? text('กำลังบันทึก…', 'Saving…') : text('บันทึก', 'Save');
    for (const button of dialog.querySelectorAll('button')) button.disabled = busy;
    save.disabled = busy || draft === saved;
  }

  function paint() {
    for (const id of ['avatar-face', 'home-face']) drawPortrait(get(id), saved, initial);
    if (profile) {
      drawReader(hero, saved, initial);
      paintScene(scene, saved);
    } else {
      hero.replaceChildren();
      clearScene(scene);
    }
  }

  function celebrate(motion, container) {
    if (!profile || !container) return;
    const reader = document.createElement('span');
    reader.className = 'avatar-reader avatar-reward';
    reader.setAttribute('aria-hidden', 'true');
    drawReader(reader, saved, initial);
    reader.dataset.motion = motion;
    if (motion === 'party') {
      const banner = document.createElement('div');
      banner.className = 'avatar-completed';
      banner.setAttribute('role','status');
      banner.append(reader, text('ส่งครบทั้ง 2 Module แล้ว', 'Both modules submitted'));
      container.prepend(banner);
    } else {
      container.prepend(reader);
    }
  }

  function button(label, onClick) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.onclick = onClick;
    return el;
  }

  function select(item) {
    const changed = item !== draft;
    draft = item;
    notice.textContent = '';
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.avatar === draft?.id));
    letter.setAttribute('aria-pressed', String(!draft));
    get('avatar-preview-name').textContent = draft ? text(draft.name, draft.en) : letter.textContent;
    // Opening the picker shows the saved avatar. Browsing categories keeps the preview at rest.
    if (changed || !dialog.open) {
      delete preview.dataset.motion;
      drawReader(preview, draft, initial);
      paintScene(previewScene, draft, true);
      if (changed && draft && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        preview.dataset.motion = 'hello';
      }
    }
    updateControls();
  }

  function showGroup(index) {
    category = index;
    Array.from(groups.children).forEach((el, i) => el.setAttribute('aria-pressed', String(i === index)));
    choices.replaceChildren();
    for (const item of portraits.slice(index * familySize, (index + 1) * familySize)) {
      const b = button(text(item.name, item.en), () => select(item));
      const face = document.createElement('span');
      face.className = 'avatar-face';
      face.setAttribute('aria-hidden', 'true');
      drawPortrait(face, item);
      b.dataset.avatar = item.id;
      b.prepend(face);
      choices.append(b);
    }
    choices.scrollTop = 0;
    select(draft);
  }

  function renderPicker() {
    groups.replaceChildren(...families.map(([th,en], i) => button(text(th,en), () => showGroup(i))));
    showGroup(category);
  }

  function open() {
    if (!profile || busy || dialog.open) return;
    draft = saved;
    category = familyOf(saved);
    renderPicker();
    dialog.showModal();
  }
  const greet = () => {
    if (profile) replay(get('home-hero').hidden ? portrait : hero, 'hello');
  };
  // Leave the greeting at rest when switching tabs or returning to the calendar.
  for (const node of [hero, portrait, preview]) {
    node.addEventListener('animationend', event => {
      if (event.animationName === (node === portrait ? 'cp-tilt' : 'cp-wave')) delete node.dataset.motion;
    });
  }
  hero.onclick = greet;
  opener.onclick = change.onclick = open;
  letter.onclick = () => select(null);
  close.onclick = cancel.onclick = () => { if (!busy) dialog.close(); };
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    choices.replaceChildren();
    preview.replaceChildren();
    clearScene(previewScene);
    delete preview.dataset.motion;
  });
  save.addEventListener('click', async () => {
    if (!profile || busy || saved === draft) return;
    const version = revision, owner = profile.id, selected = draft;
    busy = true;
    notice.textContent = '';
    updateControls();
    try {
      const { data: auth, error: authError } = await db.auth.getSession();
      if (version !== revision) return;
      if (authError || auth.session?.user.id !== owner) throw Error();
      const { data, error } = await db.auth.updateUser({ data: { checkpoint_avatar: selected?.id ?? 'initial' } });
      if (version !== revision) return;
      if (error || data.user?.id !== owner) throw Error();
      saved = selected;
      paint();
      dialog.close();
      greet();
    } catch {
      if (version === revision) notice.textContent = text('บันทึกรูปไม่สำเร็จ กรุณาลองอีกครั้ง', 'Could not save your picture. Please try again.');
    } finally {
      if (version === revision) { busy = false; updateControls(); }
    }
  });
  return {
    greet, celebrate,
    refreshLanguage() {
      localize();
      if (dialog.open) renderPicker();
    },
    setUser(person, key) {
      revision++;
      profile = person;
      initial = Array.from(profile?.display_name?.trim() || '•')[0];
      // A random account UUID gives a stable first portrait on every device.
      const seed = person && key === undefined ? parseInt(person.id.slice(-8), 16) : NaN;
      saved = person && key === undefined
        ? portraits[(seed >>> 0) % portraits.length]
        : portraits.find(item => item.id === key) || null;
      draft = saved;
      busy = false;
      delete hero.dataset.motion;
      delete portrait.dataset.motion;
      if (dialog.open) dialog.close();
      opener.hidden = !person;
      localize();
      paint();
    },
  };
}
