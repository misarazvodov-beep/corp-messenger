// ---------- Глобальный поиск, профиль, корпоративный статус и приглашение коллег ----------
let globalSearchTimer = null;

// ---------- Глобальный поиск по сообщениям (Ctrl+K) ----------
function openGlobalSearch() {
  $('global-search-modal').classList.remove('hidden');
  $('global-search-input').value = '';
  $('global-search-results').textContent = '';
  $('global-search-input').focus();
}

$('btn-global-search').addEventListener('click', openGlobalSearch);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    if (!App.me) return;
    e.preventDefault();
    openGlobalSearch();
  }
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal:not(.hidden)').forEach((m) => m.classList.add('hidden'));
  }
});

$('global-search-input').addEventListener('input', () => {
  clearTimeout(globalSearchTimer);
  const q = $('global-search-input').value.trim();
  const resBox = $('global-search-results');
  if (q.length < 2) {
    resBox.textContent = '';
    return;
  }
  globalSearchTimer = setTimeout(async () => {
    const r = await api('GET', `/api/chat/search?q=${encodeURIComponent(q)}`);
    resBox.textContent = '';
    if (!r.ok || !Array.isArray(r.data) || !r.data.length) {
      resBox.appendChild(el('div', 'dep-empty', 'Совпадений не найдено'));
      return;
    }
    r.data.forEach((hit) => {
      const btn = el('button', 'search-result-item');
      btn.type = 'button';
      const head = el('div', 'item-top-row');
      head.appendChild(el('strong', '', hit.room_name || 'Чат'));
      head.appendChild(el('span', 'item-time', formatShortTime(hit.created_at)));
      btn.appendChild(head);
      btn.appendChild(el('div', 'muted-meta', `${hit.user_name}: ${hit.text || hit.file_name || 'Вложение'}`));
      btn.addEventListener('click', () => {
        $('global-search-modal').classList.add('hidden');
        switchNav('chats');
        if (typeof openRoom === 'function') openRoom(hit.room_id, hit.room_name);
      });
      resBox.appendChild(btn);
    });
  }, 250);
});

// ---------- Профиль и статус сотрудника ----------
function renderProfileAvatar() {
  const slot = $('pr-av');
  if (!slot || !App.me) return;
  slot.textContent = '';
  slot.appendChild(createAvatar({ ...App.me, is_online: true }, 'lg', true));
}

function openProfileModal() {
  if (!App.me) return;
  setMsg('pr-msg', '', false);
  renderProfileAvatar();
  $('pr-status-select').value = App.me.presence_status || 'available';
  $('pr-status-text').value = App.me.status_text || '';
  $('pr-work-start').value = App.me.work_start || '09:00';
  $('pr-work-end').value = App.me.work_end || '18:00';
  const days = Array.isArray(App.me.work_days) ? App.me.work_days.map(Number) : [1, 2, 3, 4, 5];
  $('pr-work-days').querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.checked = days.includes(Number(cb.value));
  });
  $('pr-auto-schedule').checked = App.me.auto_schedule !== false;
  $('pr-name-input').value = App.me.name || '';
  $('pr-dept-select').value = App.me.department || '';
  $('pr-pos-input').value = App.me.position || '';
  $('pr-about-input').value = App.me.about || '';
  $('profile-modal').classList.remove('hidden');
}

$('rail-profile-btn').addEventListener('click', openProfileModal);
$('sidebar-user-trigger').addEventListener('click', openProfileModal);
$('pr-close').addEventListener('click', () => $('profile-modal').classList.add('hidden'));

$('pr-photo').addEventListener('click', () => {
  $('pr-file').value = '';
  $('pr-file').click();
});

$('pr-file').addEventListener('change', async () => {
  const file = $('pr-file').files[0];
  if (!file) return;
  const form = new FormData();
  form.append('avatar', file);
  setMsg('pr-msg', 'Загрузка фотографии...', false);

  try {
    const resp = await fetch('/api/profile/avatar', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
      body: form,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return setMsg('pr-msg', data.error || 'Не удалось загрузить фото', true);
    App.me.avatar_url = data.avatar_url;
    localStorage.setItem('user', JSON.stringify(App.me));
    renderProfileAvatar();
    if (typeof refreshProfileSummary === 'function') refreshProfileSummary();
    setMsg('pr-msg', 'Фотография профиля обновлена', false);
  } catch (e) {
    setMsg('pr-msg', 'Ошибка сети при загрузке фото', true);
  }
});

$('pr-save').addEventListener('click', async () => {
  const workDays = [...$('pr-work-days').querySelectorAll('input[type="checkbox"]:checked')].map((cb) => Number(cb.value));
  const r = await api('PUT', '/api/profile/me', {
    name: $('pr-name-input').value.trim(),
    department: $('pr-dept-select').value,
    position: $('pr-pos-input').value.trim(),
    about: $('pr-about-input').value.trim(),
    presence_status: $('pr-status-select').value,
    status_text: $('pr-status-text').value.trim(),
    work_start: $('pr-work-start').value || '09:00',
    work_end: $('pr-work-end').value || '18:00',
    work_days: workDays,
    auto_schedule: $('pr-auto-schedule').checked,
  });
  if (!r.ok) return setMsg('pr-msg', r.data.error || 'Не удалось сохранить изменения', true);
  App.me = Object.assign({}, App.me, r.data);
  localStorage.setItem('user', JSON.stringify(App.me));
  if (typeof refreshProfileSummary === 'function') refreshProfileSummary();
  if (typeof loadUsers === 'function') loadUsers();
  $('profile-modal').classList.add('hidden');
  toast('Профиль, график и статус обновлены', 'ok');
});

// ---------- Приглашение коллеги ----------
$('btn-invite-colleague').addEventListener('click', () => {
  let modal = $('invite-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'invite-modal';
    const box = el('div', 'modal-box');
    const head = el('div', 'modal-head');
    head.appendChild(el('h2', '', 'Пригласить коллегу'));
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);

    box.appendChild(el('p', 'modal-desc', 'Отправьте коллеге ссылку для входа или регистрации в корпоративном мессенджере:'));
    const linkIn = document.createElement('input');
    linkIn.type = 'text';
    linkIn.id = 'invite-link-input';
    linkIn.readOnly = true;
    box.appendChild(linkIn);

    const actions = el('div', 'modal-actions');
    const closeBtn = el('button', 'btn-secondary', 'Закрыть');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
    const copyBtn = el('button', 'btn-primary', 'Скопировать ссылку');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
      const link = $('invite-link-input').value;
      navigator.clipboard?.writeText(link).then(() => {
        toast('Ссылка-приглашение скопирована', 'ok');
        modal.classList.add('hidden');
      }).catch(() => toast('Скопируйте ссылку вручную'));
    });
    actions.append(closeBtn, copyBtn);
    box.appendChild(actions);
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  $('invite-link-input').value = window.location.origin;
  modal.classList.remove('hidden');
});