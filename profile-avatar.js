import { portraits, resolvePortrait } from './avatar-art.js?v=3';

const get = id => document.getElementById(id);
const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
const nameOf = pet => text(pet.name, pet.en);

function portrait(pet) {
  const img = document.createElement('img');
  img.alt = '';
  img.src = pet.src;
  return img;
}

export function createAvatarPicker(db) {
  const opener = get('profile-avatar');
  const dialog = get('avatar-dialog'), detail = get('avatar-detail');
  const choices = get('avatar-options'), notice = get('avatar-notice');
  const save = get('avatar-save'), close = get('avatar-close');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let profile, saved, draft, savedKey, preview;
  let revision = 0, busy = false;

  function paint() {
    for (const id of ['avatar-face', 'home-face']) {
      get(id).replaceChildren(...(saved ? [portrait(saved)] : []));
    }
  }

  function greet() {
    const face = get('home-face');
    if (profile && !media.matches) face.animate({ transform: ['none','rotate(-9deg)','rotate(3deg)','none'] }, { duration: 680 });
  }

  function celebrate(motion, container) {
    if (!profile || !container) return;
    const reader = document.createElement('span');
    reader.className = 'avatar-reward';
    reader.setAttribute('aria-hidden','true');
    reader.append(portrait(saved));
    if (!media.matches) reader.dataset.motion = motion;
    if (motion === 'party') {
      const banner = document.createElement('div');
      banner.className = 'avatar-completed';
      banner.setAttribute('role','status');
      banner.append(reader, text('ส่งครบทั้ง 2 Module แล้ว', 'Both modules submitted'));
      container.prepend(banner);
    } else container.prepend(reader);
  }

  function updateControls() {
    save.textContent = busy ? text('กำลังบันทึก…','Saving…') : text('บันทึก Avatar','Save Avatar');
    for (const b of dialog.querySelectorAll('button')) b.disabled = busy;
    save.disabled = busy || savedKey === draft?.id;
  }

  function localize() {
    opener.title = opener.ariaLabel = text('เปลี่ยนรูปโปรไฟล์','Change profile picture');
    get('avatar-change').textContent = text('เปลี่ยน Avatar','Change avatar');
    get('avatar-title').textContent = text('เลือก Avatar','Choose Avatar');
    close.ariaLabel = text('ปิดโดยไม่บันทึก','Close without saving');
    get('avatar-cancel').textContent = text('ยกเลิก','Cancel');
    get('avatar-detail-close').ariaLabel = text('ปิดภาพขยาย','Close preview');
    get('avatar-prev').ariaLabel = text('ตัวก่อนหน้า','Previous avatar');
    get('avatar-next').ariaLabel = text('ตัวถัดไป','Next avatar');
    get('avatar-pick').textContent = text('เลือกตัวนี้','Choose this one');
  }

  function select(pet) {
    draft = pet;
    notice.textContent = '';
    for (const b of choices.querySelectorAll('[data-avatar]')) {
      b.setAttribute('aria-pressed', String(b.dataset.avatar === pet.id));
    }
    get('avatar-selection').replaceChildren(portrait(pet), nameOf(pet));
    updateControls();
  }

  function showPreview(pet) {
    preview = pet;
    detail.querySelector('img').src = pet.src;
    get('avatar-preview-name').textContent = nameOf(pet);
    detail.querySelector('.pet-breed').textContent = pet.breed;
    if (!detail.open) detail.showModal();
  }

  function renderPicker() {
    choices.replaceChildren(...portraits.map(pet => {
      const card = get('avatar-card').content.firstElementChild.cloneNode(true);
      const choice = card.querySelector('.pet-choice'), zoom = card.querySelector('.pet-zoom');
      choice.dataset.avatar = pet.id;
      choice.querySelector('img').src = pet.src;
      choice.querySelector('strong').textContent = nameOf(pet);
      choice.querySelector('.pet-breed').textContent = pet.breed;
      choice.onclick = () => select(pet);
      zoom.ariaLabel = text('ขยายภาพ ', 'Enlarge ') + nameOf(pet);
      zoom.onclick = () => showPreview(pet);
      return card;
    }));
    select(draft);
  }

  function open() {
    if (!profile || busy || dialog.open) return;
    const account = get('home-account');
    account.open = false;
    account.querySelector('summary').focus({preventScroll:true});
    draft = saved;
    renderPicker();
    dialog.showModal();
    choices.querySelector('[aria-pressed=true]').focus();
  }

  function step(offset) {
    showPreview(portraits[(portraits.indexOf(preview) + portraits.length + offset) % portraits.length]);
  }
  get('avatar-prev').onclick = () => step(-1);
  get('avatar-next').onclick = () => step(1);
  detail.onkeydown = event => {
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  };
  get('avatar-pick').onclick = () => {
    select(preview);
    detail.close();
    choices.querySelector('[aria-pressed=true]').focus();
  };
  get('avatar-detail-close').onclick = () => detail.close();
  opener.onclick = get('avatar-change').onclick = open;
  close.onclick = get('avatar-cancel').onclick = () => { if (!busy) dialog.close(); };
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    choices.replaceChildren();
    get('avatar-selection').replaceChildren();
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
    greet, celebrate,
    refreshLanguage() {
      localize();
      if (dialog.open) renderPicker();
      if (detail.open) showPreview(preview);
    },
    setUser(person, key) {
      revision++;
      profile = person;
      savedKey = key;
      draft = saved = person ? resolvePortrait(person.id, key) : null;
      busy = false;
      if (detail.open) detail.close();
      if (dialog.open) dialog.close();
      opener.hidden = !person;
      localize();
      paint();
    },
  };
}
