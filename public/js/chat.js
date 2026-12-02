// ---------- Модуль чатов, отделов, сообщений, реакций и боковой панели ----------
const ChatState = {
  lastDate: null,
  typingUsers: new Map(),
  typingTimer: null,
  isTypingSent: false,
  replyTo: null,
  editingMsg: null,
  selectedIds: new Set(),
  selecting: false,
  currentPinAllId: null,
  currentPinMeId: null,
  drawerTab: 'members',
  roomMembers: [],
  roomFiles: [],
  collapsedDeps: new Set(),
  searchMatches: [],
};

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '✅', '👏', '😂'];
const COMPOSER_EMOJIS = [
  '👍', '👏', '🔥', '✅', '❤️', '😂',
  '😊', '🤔', '👀', '🎉', '🚀', '⚡',
  '📌', '📝', '📅', '💡', '⚠️', '🙏',
];

const VIDEO_EXTS = ['.mp4', '.mov', '.webm', '.m4v'];

// ---------- Утилиты ----------
function getTotalUnread() {
  return App.rooms.reduce((sum, r) => sum + (Number(r.unread) || 0), 0);
}

function updateUnreadCounters() {
  const total = getTotalUnread();
  const badge = $('badge-chats');
  if (badge) {
    badge.textContent = total > 99 ? '99+' : String(total);
    badge.classList.toggle('hidden', total <= 0);
  }
  document.title = total > 0 ? `(${total}) ${BASE_TITLE}` : BASE_TITLE;
}

function findUserById(id) {
  return App.users.find((u) => Number(u.id) === Number(id)) || null;
}

function findRoomById(id) {
  return App.rooms.find((r) => Number(r.id) === Number(id)) || null;
}

function isVideoUrl(url) {
  if (!url) return false;
  const lower = String(url).toLowerCase();
  return VIDEO_EXTS.some((ext) => lower.endsWith(ext));
}

const DEFAULT_CHAT_FOLDERS = [
  { id: 'all', label: 'Все', builtin: true, visible: true, rule: 'all', roomIds: [] },
  { id: 'unread', label: 'Непрочитанные', builtin: true, visible: true, rule: 'unread', roomIds: [] },
  { id: 'direct', label: 'Личные', builtin: true, visible: true, rule: 'direct', roomIds: [] },
  { id: 'group', label: 'Группы', builtin: true, visible: true, rule: 'group', roomIds: [] },
];

const FOLDER_RULE_LABELS = {
  all: 'Все чаты',
  unread: 'Непрочитанные',
  direct: 'Личные чаты',
  group: 'Групповые чаты',
  pinned: 'Закреплённые чаты',
  custom: 'Выбранные чаты',
};

function getFoldersList() {
  return Array.isArray(App.chatFolders) && App.chatFolders.length
    ? App.chatFolders
    : DEFAULT_CHAT_FOLDERS.map((f) => ({ ...f, roomIds: [] }));
}

async function loadChatFolders() {
  const r = await api('GET', '/api/chat/folders');
  if (r.ok && Array.isArray(r.data) && r.data.length) {
    App.chatFolders = r.data;
  } else if (!App.chatFolders || !App.chatFolders.length) {
    App.chatFolders = DEFAULT_CHAT_FOLDERS.map((f) => ({ ...f, roomIds: [] }));
  }
  const visibleFolders = App.chatFolders.filter((f) => f.visible !== false);
  if (!visibleFolders.some((f) => f.id === App.chatFilter)) {
    App.chatFilter = visibleFolders[0] ? visibleFolders[0].id : 'all';
  }
  renderChatFilters();
  renderRooms();
}

function renderChatFilters() {
  const bar = $('chat-filters');
  if (!bar) return;
  bar.textContent = '';

  const visible = getFoldersList().filter((f) => f.visible !== false);
  if (!visible.some((f) => f.id === App.chatFilter) && visible[0]) {
    App.chatFilter = visible[0].id;
  }

  visible.forEach((folder) => {
    const btn = el('button', 'seg-btn' + (App.chatFilter === folder.id ? ' active' : ''), folder.label);
    btn.type = 'button';
    btn.dataset.filter = folder.id;
    bar.appendChild(btn);
  });
}

// ---------- Закрепление чатов ----------
async function togglePinRoom(roomId, nextPinned) {
  const r = await api('POST', `/api/chat/rooms/${roomId}/pin`, { pinned: Boolean(nextPinned) });
  if (!r.ok) return toast(r.data.error || 'Не удалось изменить закрепление чата', 'error');
  toast(nextPinned ? 'Чат закреплён наверху списка' : 'Чат откреплён', 'ok');
  await loadRooms();
}

function closeRoomCtxMenu() {
  const existing = document.getElementById('room-ctx-menu');
  if (existing) existing.remove();
}

function openRoomCtxMenu(room, x, y) {
  closeRoomCtxMenu();
  const menu = el('div', 'room-ctx-menu');
  menu.id = 'room-ctx-menu';
  menu.style.left = Math.min(x, window.innerWidth - 210) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - 130) + 'px';

  const pinItem = el('button', 'room-ctx-item', room.is_pinned ? 'Открепить чат' : '📌 Закрепить наверху');
  pinItem.type = 'button';
  pinItem.addEventListener('click', () => {
    closeRoomCtxMenu();
    togglePinRoom(room.id, !room.is_pinned);
  });

  const openItem = el('button', 'room-ctx-item', 'Открыть чат');
  openItem.type = 'button';
  openItem.addEventListener('click', () => {
    closeRoomCtxMenu();
    openRoom(room.id, room.name);
  });

  menu.append(pinItem, openItem);
  document.body.appendChild(menu);
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('#room-ctx-menu')) closeRoomCtxMenu();
});

// ---------- Модальное окно настройки папок / вкладок чатов ----------
function openFoldersSettingsModal() {
  let modal = $('folders-settings-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'folders-settings-modal';
    const box = el('div', 'modal-box wide');

    const head = el('div', 'modal-head');
    head.appendChild(el('h2', '', 'Папки и вкладки чатов'));
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);

    box.appendChild(el('p', 'modal-desc', 'Переименовывайте вкладки, скрывайте лишние, меняйте порядок или создавайте собственные папки с нужными чатами.'));

    const listWrap = el('div', 'folders-cfg-list');
    listWrap.id = 'folders-cfg-list';
    box.appendChild(listWrap);

    const addBox = el('div', 'folders-add-box');
    addBox.appendChild(el('h3', '', 'Добавить свою папку'));

    const addRow = el('div', 'form-row-2');
    const fName = el('div', 'form-field');
    fName.appendChild(el('label', '', 'Название вкладки'));
    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.id = 'new-folder-name';
    nameIn.maxLength = 32;
    nameIn.placeholder = 'Например, Проекты или Важное';
    fName.appendChild(nameIn);

    const fRule = el('div', 'form-field');
    fRule.appendChild(el('label', '', 'Правило наполнения'));
    const ruleSel = document.createElement('select');
    ruleSel.id = 'new-folder-rule';
    [
      ['custom', 'Выбранные чаты'],
      ['pinned', 'Закреплённые чаты'],
      ['unread', 'Непрочитанные'],
      ['direct', 'Личные чаты'],
      ['group', 'Группы'],
    ].forEach(([val, lbl]) => {
      const o = el('option', '', lbl);
      o.value = val;
      ruleSel.appendChild(o);
    });
    fRule.appendChild(ruleSel);
    addRow.append(fName, fRule);
    addBox.appendChild(addRow);

    const roomsField = el('div', 'form-field');
    roomsField.id = 'new-folder-rooms-field';
    roomsField.appendChild(el('label', '', 'Какие чаты включить в папку'));
    const roomsChecklist = el('div', 'members-checklist');
    roomsChecklist.id = 'new-folder-rooms-list';
    roomsField.appendChild(roomsChecklist);
    addBox.appendChild(roomsField);

    ruleSel.addEventListener('change', () => {
      roomsField.classList.toggle('hidden', ruleSel.value !== 'custom');
    });

    const addBtn = el('button', 'btn-secondary small', '+ Добавить папку в список');
    addBtn.type = 'button';
    addBtn.id = 'btn-add-custom-folder';
    addBox.appendChild(addBtn);
    box.appendChild(addBox);

    const feedback = el('p', 'form-feedback');
    feedback.id = 'folders-cfg-msg';
    box.appendChild(feedback);

    const actions = el('div', 'modal-actions');
    const resetBtn = el('button', 'btn-ghost', 'Сбросить');
    resetBtn.type = 'button';
    resetBtn.id = 'btn-folders-reset';
    const cancelBtn = el('button', 'btn-secondary', 'Отмена');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
    const saveBtn = el('button', 'btn-primary', 'Сохранить вкладки');
    saveBtn.type = 'button';
    saveBtn.id = 'btn-folders-save';
    actions.append(resetBtn, cancelBtn, saveBtn);
    box.appendChild(actions);

    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  let draft = getFoldersList().map((f) => ({ ...f, roomIds: Array.isArray(f.roomIds) ? [...f.roomIds] : [] }));
  let expandedCustomIdx = null;
  setMsg('folders-cfg-msg', '', false);

  const renderNewFolderRooms = () => {
    const wrap = $('new-folder-rooms-list');
    wrap.textContent = '';
    if (!App.rooms.length) {
      wrap.appendChild(el('div', 'dep-empty', 'Пока нет доступных чатов'));
      return;
    }
    App.rooms.forEach((rm) => {
      const lbl = el('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = String(rm.id);
      lbl.append(cb, document.createTextNode(rm.name || 'Личный чат'));
      wrap.appendChild(lbl);
    });
  };

  const renderDraftList = () => {
    const listWrap = $('folders-cfg-list');
    listWrap.textContent = '';

    draft.forEach((folder, idx) => {
      const row = el('div', 'folder-cfg-row');

      const top = el('div', 'folder-cfg-main');
      const visCb = document.createElement('input');
      visCb.type = 'checkbox';
      visCb.checked = folder.visible !== false;
      visCb.title = 'Показывать вкладку';
      visCb.addEventListener('change', () => {
        folder.visible = visCb.checked;
      });

      const lblIn = document.createElement('input');
      lblIn.type = 'text';
      lblIn.maxLength = 32;
      lblIn.value = folder.label;
      lblIn.className = 'folder-cfg-name-in';
      lblIn.addEventListener('input', () => {
        folder.label = lblIn.value;
      });

      const ruleBadge = el('span', 'folder-rule-badge', FOLDER_RULE_LABELS[folder.rule] || 'Папка');

      const moveUp = el('button', 'btn-icon-soft', '↑');
      moveUp.type = 'button';
      moveUp.disabled = idx === 0;
      moveUp.title = 'Выше';
      moveUp.addEventListener('click', () => {
        if (idx === 0) return;
        const tmp = draft[idx - 1];
        draft[idx - 1] = draft[idx];
        draft[idx] = tmp;
        expandedCustomIdx = null;
        renderDraftList();
      });

      const moveDown = el('button', 'btn-icon-soft', '↓');
      moveDown.type = 'button';
      moveDown.disabled = idx === draft.length - 1;
      moveDown.title = 'Ниже';
      moveDown.addEventListener('click', () => {
        if (idx >= draft.length - 1) return;
        const tmp = draft[idx + 1];
        draft[idx + 1] = draft[idx];
        draft[idx] = tmp;
        expandedCustomIdx = null;
        renderDraftList();
      });

      top.append(visCb, lblIn, ruleBadge, moveUp, moveDown);

      if (folder.rule === 'custom') {
        const editChatsBtn = el('button', 'btn-ghost small nowrap', `Чаты (${(folder.roomIds || []).length})`);
        editChatsBtn.type = 'button';
        editChatsBtn.addEventListener('click', () => {
          expandedCustomIdx = expandedCustomIdx === idx ? null : idx;
          renderDraftList();
        });
        top.appendChild(editChatsBtn);
      }

      if (!folder.builtin) {
        const delBtn = el('button', 'btn-icon-soft', '×');
        delBtn.type = 'button';
        delBtn.title = 'Удалить папку';
        delBtn.addEventListener('click', () => {
          draft.splice(idx, 1);
          expandedCustomIdx = null;
          renderDraftList();
        });
        top.appendChild(delBtn);
      }

      row.appendChild(top);

      if (folder.rule === 'custom' && expandedCustomIdx === idx) {
        const picker = el('div', 'members-checklist folder-rooms-inline');
        App.rooms.forEach((rm) => {
          const lbl = el('label');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = (folder.roomIds || []).includes(Number(rm.id));
          cb.addEventListener('change', () => {
            const set = new Set(folder.roomIds || []);
            if (cb.checked) set.add(Number(rm.id));
            else set.delete(Number(rm.id));
            folder.roomIds = [...set];
            renderDraftList();
          });
          lbl.append(cb, document.createTextNode(rm.name || 'Личный чат'));
          picker.appendChild(lbl);
        });
        row.appendChild(picker);
      }

      listWrap.appendChild(row);
    });
  };

  $('new-folder-name').value = '';
  $('new-folder-rule').value = 'custom';
  $('new-folder-rooms-field').classList.remove('hidden');
  renderNewFolderRooms();
  renderDraftList();

  $('btn-add-custom-folder').onclick = () => {
    const label = $('new-folder-name').value.trim();
    const rule = $('new-folder-rule').value || 'custom';
    if (!label) return setMsg('folders-cfg-msg', 'Введите название новой папки', true);
    const roomIds = rule === 'custom'
      ? [...$('new-folder-rooms-list').querySelectorAll('input:checked')].map((c) => Number(c.value))
      : [];
    draft.push({
      id: 'folder-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      label,
      builtin: false,
      visible: true,
      rule,
      roomIds,
    });
    $('new-folder-name').value = '';
    renderNewFolderRooms();
    setMsg('folders-cfg-msg', '', false);
    renderDraftList();
  };

  $('btn-folders-reset').onclick = () => {
    draft = DEFAULT_CHAT_FOLDERS.map((f) => ({ ...f, roomIds: [] }));
    expandedCustomIdx = null;
    renderDraftList();
  };

  $('btn-folders-save').onclick = async () => {
    const cleaned = draft
      .map((f) => ({ ...f, label: String(f.label || '').trim() }))
      .filter((f) => f.label.length > 0);
    if (!cleaned.some((f) => f.visible !== false)) {
      return setMsg('folders-cfg-msg', 'Хотя бы одна вкладка должна оставаться видимой', true);
    }
    const r = await api('PUT', '/api/chat/folders', { folders: cleaned });
    if (!r.ok) return setMsg('folders-cfg-msg', r.data.error || 'Не удалось сохранить папки', true);
    App.chatFolders = r.data;
    const vis = App.chatFolders.filter((f) => f.visible !== false);
    if (!vis.some((f) => f.id === App.chatFilter)) {
      App.chatFilter = vis[0] ? vis[0].id : 'all';
    }
    renderChatFilters();
    renderRooms();
    modal.classList.add('hidden');
    toast('Вкладки чатов обновлены', 'ok');
  };

  modal.classList.remove('hidden');
}

const foldersSettingsBtn = $('btn-chat-folders-settings');
if (foldersSettingsBtn) {
  foldersSettingsBtn.addEventListener('click', openFoldersSettingsModal);
}

// ---------- Загрузка и отрисовка чатов ----------
async function loadRooms() {
  const r = await api('GET', '/api/chat/rooms');
  if (!r.ok || !Array.isArray(r.data)) return;
  App.rooms = r.data;
  renderRooms();
  updateRoomHeader();
  updatePinBars();
  updateUnreadCounters();
  App.onRoomsLoaded.forEach((fn) => fn(App.rooms));
}

function matchesChatFolder(room, folder) {
  if (!folder) return true;
  const rule = folder.rule || folder.id;
  if (rule === 'all') return true;
  if (rule === 'unread') return Number(room.unread) > 0;
  if (rule === 'direct') return room.type === 'direct';
  if (rule === 'group') return room.type === 'group';
  if (rule === 'pinned') return Boolean(room.is_pinned);
  if (rule === 'custom') {
    const ids = Array.isArray(folder.roomIds) ? folder.roomIds.map(Number) : [];
    return ids.includes(Number(room.id));
  }
  return true;
}

function renderRooms() {
  const list = $('rooms-list');
  if (!list) return;
  list.textContent = '';

  const query = ($('chat-search-input').value || '').trim().toLowerCase();
  const filterId = App.chatFilter || 'all';
  const activeFolder = getFoldersList().find((f) => f.id === filterId) || { id: filterId, rule: filterId, roomIds: [] };

  const items = App.rooms.filter((room) => {
    if (!matchesChatFolder(room, activeFolder)) return false;
    if (query) {
      const name = (room.name || '').toLowerCase();
      const preview = (room.last_message_text || '').toLowerCase();
      if (!name.includes(query) && !preview.includes(query)) return false;
    }
    return true;
  });

  if (!items.length) {
    list.appendChild(el('div', 'dep-empty', 'Нет подходящих чатов'));
    return;
  }

  items.forEach((room) => {
    const isPinned = Boolean(room.is_pinned);
    const li = el(
      'li',
      'item' +
        (isPinned ? ' pinned' : '') +
        (Number(room.id) === Number(App.currentRoomId) ? ' active' : '')
    );
    li.dataset.roomId = room.id;

    const peer = room.type === 'direct' && room.other_user_id ? findUserById(room.other_user_id) : null;
    const avatarTarget = peer || { name: room.name || 'Чат', is_online: false };
    li.appendChild(createAvatar(avatarTarget, '', room.type === 'direct'));

    const info = el('div', 'item-info');
    const top = el('div', 'item-top-row');

    const nameWrap = el('div', 'item-name-wrap');
    if (isPinned) {
      const pinMark = el('span', 'item-pin-badge', '📌');
      pinMark.title = 'Чат закреплён наверху';
      nameWrap.appendChild(pinMark);
    }
    nameWrap.appendChild(el('span', 'item-name', room.name || 'Беседа'));
    top.appendChild(nameWrap);

    const topRight = el('div', 'item-top-right');
    if (room.last_message_at) {
      topRight.appendChild(el('span', 'item-time', formatShortTime(room.last_message_at)));
    }
    const pinBtn = el('button', 'room-pin-btn' + (isPinned ? ' active' : ''), '📌');
    pinBtn.type = 'button';
    pinBtn.title = isPinned ? 'Открепить чат' : 'Закрепить чат наверху списка';
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePinRoom(room.id, !isPinned);
    });
    topRight.appendChild(pinBtn);
    top.appendChild(topRight);
    info.appendChild(top);

    const bottom = el('div', 'item-bottom-row');
    let subText = room.type === 'group' ? `Группа · ${room.member_count || 0} уч.` : (peer ? formatPresence(peer).text : 'Личный чат');
    if (room.last_message_text) {
      const prefix = room.type === 'group' && room.last_message_author
        ? room.last_message_author.split(' ')[0] + ': '
        : '';
      subText = prefix + room.last_message_text;
    }
    bottom.appendChild(el('span', 'item-sub', subText));
    if (Number(room.unread) > 0) {
      bottom.appendChild(el('span', 'unread-pill', String(room.unread)));
    }
    info.appendChild(bottom);

    li.appendChild(info);
    li.addEventListener('click', () => openRoom(room.id, room.name));
    li.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openRoomCtxMenu(room, e.clientX, e.clientY);
    });
    list.appendChild(li);
  });
}

$('chat-search-input').addEventListener('input', renderRooms);
$('chat-filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  App.chatFilter = btn.dataset.filter;
  $('chat-filters').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderRooms();
});

// ---------- Каталог отделов и сотрудников ----------
async function loadUsers() {
  const r = await api('GET', '/api/chat/users');
  if (!r.ok || !Array.isArray(r.data)) return;
  App.users = r.data;
  renderUsers();
  renderRooms();
  updateRoomHeader();
  App.onUsersLoaded.forEach((fn) => fn(App.users));
}

function renderUsers() {
  const list = $('users-list');
  if (!list) return;
  list.textContent = '';

  const query = ($('user-search-input').value || '').trim().toLowerCase();
  const others = App.users.filter((u) => !u.is_me && (!App.me || Number(u.id) !== Number(App.me.id)));

  const groups = new Map();
  DEPARTMENTS.forEach((d) => groups.set(d, []));
  groups.set('Другие сотрудники', []);

  others.forEach((u) => {
    if (query) {
      const hay = `${u.name || ''} ${u.department || ''} ${u.position || ''} ${u.email || ''}`.toLowerCase();
      if (!hay.includes(query)) return;
    }
    const key = u.department && groups.has(u.department) ? u.department : 'Другие сотрудники';
    groups.get(key).push(u);
  });

  let anyRendered = false;
  groups.forEach((members, depName) => {
    if (!members.length && query) return;
    if (!members.length && depName === 'Другие сотрудники') return;
    anyRendered = true;

    const collapsed = !query && ChatState.collapsedDeps.has(depName);
    const head = el('li', 'dep-head');
    head.appendChild(el('span', '', `${depName} (${members.length})`));
    head.appendChild(el('span', 'muted-meta', collapsed ? '▸' : '▾'));
    head.addEventListener('click', () => {
      if (ChatState.collapsedDeps.has(depName)) ChatState.collapsedDeps.delete(depName);
      else ChatState.collapsedDeps.add(depName);
      renderUsers();
    });
    list.appendChild(head);

    if (collapsed) return;

    if (!members.length) {
      list.appendChild(el('li', 'dep-empty', 'Пока нет сотрудников в этом отделе'));
      return;
    }

    members.forEach((u) => {
      const li = el('li', 'item');
      li.appendChild(createAvatar(u, 'sm', true));

      const info = el('div', 'item-info');
      const top = el('div', 'item-top-row');
      top.appendChild(el('span', 'item-name', u.name));
      info.appendChild(top);

      const pres = formatPresence(u);
      const sub = u.position ? `${u.position} · ${pres.text}` : pres.text;
      info.appendChild(el('div', 'item-sub', sub));
      li.appendChild(info);

      const actions = el('div', 'dir-actions');
      const btnCall = el('button', 'btn-icon-soft', '📞');
      btnCall.type = 'button';
      btnCall.title = 'Позвонить в приложении';
      btnCall.addEventListener('click', (e) => {
        e.stopPropagation();
        startDirectCall(u);
      });
      const btnMeet = el('button', 'btn-icon-soft', '📅');
      btnMeet.type = 'button';
      btnMeet.title = 'Назначить встречу';
      btnMeet.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof openSchedule === 'function') openSchedule(u.id);
      });
      actions.append(btnCall, btnMeet);
      li.appendChild(actions);

      li.addEventListener('click', () => openDirect(u));
      list.appendChild(li);
    });
  });

  if (!anyRendered) {
    list.appendChild(el('li', 'dep-empty', 'Сотрудники не найдены'));
  }
}

$('user-search-input').addEventListener('input', renderUsers);

async function openDirect(user) {
  const r = await api('POST', '/api/chat/rooms/direct', { userId: user.id });
  if (!r.ok) return toast(r.data.error || 'Не удалось открыть чат', 'error');
  await loadRooms();
  switchNav('chats');
  openRoom(r.data.id, user.name);
}

async function startDirectCall(user) {
  const r = await api('POST', '/api/chat/rooms/direct', { userId: user.id });
  if (!r.ok) return toast(r.data.error || 'Не удалось начать звонок', 'error');
  await loadRooms();
  switchNav('chats');
  await openRoom(r.data.id, user.name);
  if (typeof startOrJoinCall === 'function') {
    startOrJoinCall({
      callId: 'room-' + r.data.id,
      title: user.name,
      mode: 'video',
      roomId: r.data.id,
      targetUserIds: [user.id],
      ring: true,
    });
  }
}

// ---------- Открытие комнаты и загрузка истории ----------
function updateRoomHeader() {
  if (!App.currentRoomId) return;
  const room = findRoomById(App.currentRoomId);
  if (!room) return;

  $('room-title').textContent = room.name || 'Чат';
  const avSlot = $('room-header-avatar');
  avSlot.textContent = '';

  const pinHeaderBtn = $('btn-room-pin');
  if (pinHeaderBtn) {
    pinHeaderBtn.classList.toggle('active', Boolean(room.is_pinned));
    pinHeaderBtn.title = room.is_pinned ? 'Открепить чат' : 'Закрепить чат наверху списка';
  }

  const sub = $('room-subtitle');
  if (room.type === 'direct' && room.other_user_id) {
    const peer = findUserById(room.other_user_id);
    avSlot.appendChild(createAvatar(peer || { name: room.name || 'Чат' }, 'sm', true));
    const pres = formatPresence(peer);
    sub.textContent = (peer && peer.position ? peer.position + ' · ' : '') + pres.text;
    sub.className = 'room-subtitle' + (pres.onCall ? ' on-call' : pres.online ? ' online' : '');
  } else {
    avSlot.appendChild(createAvatar({ name: room.name || 'Группа' }, 'sm', false));
    sub.textContent = `Групповой чат · ${room.member_count || 0} участников`;
    sub.className = 'room-subtitle';
  }
}

const roomPinHeaderBtn = $('btn-room-pin');
if (roomPinHeaderBtn) {
  roomPinHeaderBtn.addEventListener('click', () => {
    if (!App.currentRoomId) return;
    const room = findRoomById(App.currentRoomId);
    if (!room) return;
    togglePinRoom(room.id, !room.is_pinned);
  });
}

function updatePinBars() {
  const room = App.currentRoomId ? findRoomById(App.currentRoomId) : null;
  if (!room) {
    $('pin-bar-all').classList.add('hidden');
    $('pin-bar-me').classList.add('hidden');
    return;
  }

  ChatState.currentPinAllId = room.pinned_message_id ? Number(room.pinned_message_id) : null;
  if (ChatState.currentPinAllId && room.pinned_text) {
    $('pin-all-text').textContent = (room.pinned_author ? room.pinned_author + ': ' : '') + room.pinned_text;
    $('pin-bar-all').classList.remove('hidden');
  } else {
    $('pin-bar-all').classList.add('hidden');
  }

  ChatState.currentPinMeId = room.my_pinned_message_id ? Number(room.my_pinned_message_id) : null;
  if (ChatState.currentPinMeId && room.my_pinned_text) {
    $('pin-me-text').textContent = (room.my_pinned_author ? room.my_pinned_author + ': ' : '') + room.my_pinned_text;
    $('pin-bar-me').classList.remove('hidden');
  } else {
    $('pin-bar-me').classList.add('hidden');
  }
}

async function markRead(roomId) {
  const r = await api('POST', `/api/chat/rooms/${roomId}/read`);
  if (!r.ok) return;
  const room = findRoomById(roomId);
  if (room) room.unread = 0;
  renderRooms();
  updateUnreadCounters();
}

async function openRoom(id, title) {
  App.currentRoomId = Number(id);
  clearComposerModes();
  exitSelectMode();
  closeRoomSearch();
  if (typeof closeThread === 'function') closeThread();
  ChatState.typingUsers.clear();
  renderTypingBar();

  showMainView('room');
  $('chat-app').classList.add('show-chat');
  if (title) $('room-title').textContent = title;

  updateRoomHeader();
  updatePinBars();
  renderRooms();
  if (typeof updateRoomCallBanner === 'function') updateRoomCallBanner();

  const messagesBox = $('messages');
  messagesBox.textContent = '';
  ChatState.lastDate = null;

  // Уведомляем модули (например, polls.js предзагружает опросы комнаты)
  await Promise.all(App.onOpenRoom.map((fn) => Promise.resolve(fn(App.currentRoomId))));

  const r = await api('GET', `/api/chat/rooms/${App.currentRoomId}/messages`);
  if (!r.ok || !Array.isArray(r.data)) {
    return toast(r.data.error || 'Не удалось загрузить сообщения', 'error');
  }

  r.data.forEach((m) => appendMessageNode(m));
  messagesBox.scrollTop = messagesBox.scrollHeight;
  await markRead(App.currentRoomId);

  if (!$('room-drawer').classList.contains('hidden')) {
    refreshRoomDrawer();
  }
}

$('btn-back').addEventListener('click', () => {
  $('chat-app').classList.remove('show-chat');
});

// ---------- Отрисовка сообщений и реакций ----------
function jumpToMessage(messageId) {
  const node = $('messages').querySelector(`[data-id="${messageId}"]`);
  if (!node) {
    toast('Сообщение не найдено в текущей ленте');
    return;
  }
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 1200);
}

function renderReactionsInto(container, messageId, reactions) {
  container.textContent = '';
  if (!Array.isArray(reactions) || !reactions.length) return;

  reactions.forEach((react) => {
    if (!react || !react.count) return;
    const isMine = Array.isArray(react.userIds)
      ? Boolean(App.me && react.userIds.includes(App.me.id))
      : Boolean(react.mine);
    const btn = el('button', 'reaction-btn' + (isMine ? ' mine' : ''));
    btn.type = 'button';
    btn.title = Array.isArray(react.users) && react.users.length ? react.users.join(', ') : '';
    btn.appendChild(document.createTextNode(react.emoji + ' '));
    btn.appendChild(el('span', '', String(react.count)));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleReaction(messageId, react.emoji);
    });
    container.appendChild(btn);
  });
}

function toggleReaction(messageId, emoji) {
  socket.emit('toggle-reaction', { messageId: Number(messageId), emoji }, (res) => {
    if (res && res.error) toast(res.error, 'error');
  });
}

function appendMessageNode(m) {
  const box = $('messages');
  if (!box || Number(m.room_id) !== Number(App.currentRoomId)) return;
  if (box.querySelector(`[data-id="${m.id}"]`)) return;

  const created = new Date(m.created_at);
  const dKey = dayStr(created);
  if (ChatState.lastDate !== dKey) {
    ChatState.lastDate = dKey;
    const today = dayStr(new Date());
    const yest = dayStr(new Date(Date.now() - 86400000));
    const label = dKey === today
      ? 'Сегодня'
      : dKey === yest
        ? 'Вчера'
        : created.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    box.appendChild(el('div', 'date-divider', label));
  }

  const isOwn = App.me && Number(m.user_id) === Number(App.me.id);
  const div = el('div', 'msg' + (isOwn ? ' own' : ''));
  div.dataset.id = m.id;
  div.dataset.userId = m.user_id;
  div.dataset.rawText = m.text || '';
  div.dataset.author = m.user_name || 'Сотрудник';

  // Опросы делегируются модулю polls.js
  if (m.poll_id && typeof renderPollIntoMessage === 'function') {
    div.classList.add('msg-poll');
    renderPollIntoMessage(div, m);
    box.appendChild(div);
    return;
  }

  // Заявки на согласование делегируются модулю approvals.js
  if (m.approval_id && typeof renderApprovalIntoMessage === 'function') {
    div.classList.add('msg-approval');
    renderApprovalIntoMessage(div, m);
    box.appendChild(div);
    return;
  }

  // Быстрая панель при наведении
  const hoverBar = el('div', 'msg-hover-bar');
  const btnQuickReply = el('button', 'msg-hover-btn', 'Ответить');
  btnQuickReply.type = 'button';
  btnQuickReply.addEventListener('click', (e) => {
    e.stopPropagation();
    startReply(m);
  });
  const btnQuickThread = el('button', 'msg-hover-btn', 'Тред');
  btnQuickThread.type = 'button';
  btnQuickThread.title = 'Обсудить в отдельной ветке (треде)';
  btnQuickThread.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof openThread === 'function') openThread(m.thread_root_id || m.id);
  });
  const btnQuickReact = el('button', 'msg-hover-btn', '👍');
  btnQuickReact.type = 'button';
  btnQuickReact.title = 'Быстрая реакция';
  btnQuickReact.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleReaction(m.id, '👍');
  });
  const btnQuickTask = el('button', 'msg-hover-btn', '+ Задача');
  btnQuickTask.type = 'button';
  btnQuickTask.title = 'Создать задачу из сообщения';
  btnQuickTask.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof openTaskModal === 'function') {
      openTaskModal({
        title: (m.text || m.file_name || 'Задача из чата').slice(0, 120),
        description: `Из сообщения от ${m.user_name}: ${m.text || m.file_name || ''}`.slice(0, 600),
        roomId: m.room_id,
        sourceMessageId: m.id,
      });
    }
  });
  const btnMore = el('button', 'msg-hover-btn', '⋯');
  btnMore.type = 'button';
  btnMore.title = 'Ещё действия';
  btnMore.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = btnMore.getBoundingClientRect();
    openMessageMenu(m, div, rect.right - 190, rect.bottom + 4);
  });
  hoverBar.append(btnQuickReply, btnQuickThread, btnQuickReact, btnQuickTask, btnMore);
  div.appendChild(hoverBar);

  if (!isOwn) {
    const aRow = el('div', 'msg-author-row');
    aRow.appendChild(el('span', 'msg-author', m.user_name || 'Сотрудник'));
    if (m.user_position) aRow.appendChild(el('span', 'msg-role', m.user_position));
    div.appendChild(aRow);
  }

  if (m.forwarded_from) {
    div.appendChild(el('div', 'msg-fwd', `Переслано от ${m.forwarded_from}`));
  }

  if (m.thread_root_id && m.also_in_room) {
    const origin = el('button', 'msg-thread-origin');
    origin.type = 'button';
    const preview = (m.thread_root_preview || 'обсуждение').slice(0, 56);
    origin.textContent = `Из треда: «${preview}${preview.length >= 56 ? '…' : ''}» →`;
    origin.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof openThread === 'function') openThread(m.thread_root_id);
    });
    div.appendChild(origin);
  }

  if (m.reply_to_id) {
    const q = el('div', 'msg-quote');
    q.appendChild(el('b', '', m.reply_author || 'Сообщение'));
    q.appendChild(el('span', '', m.reply_text || 'Вложение'));
    q.addEventListener('click', (e) => {
      e.stopPropagation();
      jumpToMessage(m.reply_to_id);
    });
    div.appendChild(q);
  }

  if (m.image_url) {
    if (isVideoUrl(m.image_url)) {
      const vid = document.createElement('video');
      vid.className = 'msg-img';
      vid.src = m.image_url;
      vid.controls = true;
      div.appendChild(vid);
    } else {
      const img = document.createElement('img');
      img.className = 'msg-img';
      img.src = m.image_url;
      img.alt = m.file_name || 'Изображение';
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!ChatState.selecting) openLightbox(m.image_url);
      });
      div.appendChild(img);
    }
  }

  if (m.file_url) {
    if (isVideoUrl(m.file_url)) {
      const vid = document.createElement('video');
      vid.className = 'msg-img';
      vid.src = m.file_url;
      vid.controls = true;
      div.appendChild(vid);
    } else {
      const fileCard = el('a', 'msg-file');
      fileCard.href = m.file_url;
      fileCard.download = m.file_name || 'file';
      fileCard.target = '_blank';
      fileCard.rel = 'noopener noreferrer';
      fileCard.appendChild(document.createTextNode('📎 '));
      fileCard.appendChild(el('span', 'msg-file-name', m.file_name || 'Документ'));
      fileCard.addEventListener('click', (e) => {
        if (ChatState.selecting) e.preventDefault();
        e.stopPropagation();
      });
      div.appendChild(fileCard);
    }
  }

  const textNode = el('div', 'msg-text');
  if (m.text) {
    renderRichText(textNode, m.text);
    div.appendChild(textNode);
  } else {
    textNode.classList.add('hidden');
    div.appendChild(textNode);
  }

  const reactWrap = el('div', 'msg-reactions');
  renderReactionsInto(reactWrap, m.id, m.reactions || []);
  div.appendChild(reactWrap);

  const meta = el('div', 'msg-meta');
  const timeStr = created.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const timeEl = el('span', 'msg-time', (m.edited_at ? 'изм. ' : '') + timeStr);
  meta.appendChild(timeEl);

  if (isOwn) {
    const tick = el('span', 'tick' + (m.is_read ? ' read' : ''), '✓✓');
    meta.appendChild(tick);
  }
  div.appendChild(meta);

  if (!m.thread_root_id) {
    const threadBar = el('div', 'msg-thread-slot');
    if (typeof renderThreadBarInto === 'function') {
      renderThreadBarInto(threadBar, m.id, m);
    }
    div.appendChild(threadBar);
  }

  // Контекстное меню (ПКМ) и режим множественного выбора
  div.addEventListener('contextmenu', (e) => {
    if (ChatState.selecting) return;
    e.preventDefault();
    openMessageMenu(m, div, e.clientX, e.clientY);
  });

  div.addEventListener('click', () => {
    if (!ChatState.selecting) return;
    toggleSelectMessage(div, m.id);
  });

  box.appendChild(div);
}

// ---------- Контекстное меню сообщения ----------
function closeContextMenu() {
  document.querySelectorAll('.msg-context-menu').forEach((n) => n.remove());
}

document.addEventListener('click', () => {
  closeContextMenu();
  $('attach-menu').classList.add('hidden');
  $('emoji-popover').classList.add('hidden');
});

function openMessageMenu(m, node, clientX, clientY) {
  closeContextMenu();
  const isOwn = App.me && Number(m.user_id) === Number(App.me.id);
  const currentText = node.dataset.rawText || m.text || '';

  const menu = el('div', 'msg-context-menu');
  const emojiRow = el('div', 'msg-context-emojis');
  QUICK_EMOJIS.forEach((em) => {
    const b = el('button', '', em);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleReaction(m.id, em);
      closeContextMenu();
    });
    emojiRow.appendChild(b);
  });
  menu.appendChild(emojiRow);

  const addAction = (label, fn, isDanger) => {
    const btn = el('button', isDanger ? 'danger' : '', label);
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeContextMenu();
      fn();
    });
    menu.appendChild(btn);
  };

  addAction('Ответить', () => startReply({ ...m, text: currentText }));
  addAction('Обсудить в треде', () => {
    if (typeof openThread === 'function') openThread(m.thread_root_id || m.id);
  });

  if (currentText) {
    addAction('Копировать текст', () => {
      navigator.clipboard?.writeText(currentText).then(() => toast('Текст скопирован', 'ok')).catch(() => {});
    });
  }

  addAction('Создать задачу', () => {
    if (typeof openTaskModal === 'function') {
      openTaskModal({
        title: (currentText || m.file_name || 'Задача из чата').slice(0, 120),
        description: `Из сообщения от ${m.user_name}: ${currentText || m.file_name || ''}`.slice(0, 600),
        roomId: m.room_id,
        sourceMessageId: m.id,
      });
    }
  });

  if (isOwn && currentText && !m.poll_id) {
    addAction('Редактировать', () => startEdit({ ...m, text: currentText }));
  }

  addAction(
    ChatState.currentPinAllId === Number(m.id) ? 'Открепить для всех' : 'Закрепить для всех',
    () => {
      const nextId = ChatState.currentPinAllId === Number(m.id) ? null : m.id;
      socket.emit('pin-message', { roomId: App.currentRoomId, messageId: nextId }, (r) => {
        if (r && r.error) toast(r.error, 'error');
      });
    }
  );

  addAction(
    ChatState.currentPinMeId === Number(m.id) ? 'Открепить у себя' : 'Закрепить у себя',
    () => {
      const nextId = ChatState.currentPinMeId === Number(m.id) ? null : m.id;
      socket.emit('pin-for-me', { roomId: App.currentRoomId, messageId: nextId }, (r) => {
        if (r && r.error) toast(r.error, 'error');
      });
    }
  );

  addAction('Переслать', () => openForwardModal([m]));
  addAction('Выбрать сообщения', () => {
    enterSelectMode();
    toggleSelectMessage(node, m.id);
  });

  if (isOwn) {
    addAction('Удалить', async () => {
      const ok = await confirmModal('Удалить сообщение?', 'Сообщение будет удалено у всех участников чата.', 'Удалить');
      if (!ok) return;
      socket.emit('delete-messages', { messageIds: [m.id] }, (r) => {
        if (r && r.error) toast(r.error, 'error');
      });
    }, true);
  }

  document.body.appendChild(menu);
  const mw = menu.offsetWidth || 210;
  const mh = menu.offsetHeight || 280;
  const x = Math.max(8, Math.min(clientX, window.innerWidth - mw - 8));
  const y = Math.max(8, Math.min(clientY, window.innerHeight - mh - 8));
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
}

// ---------- Ответ, редактирование и отправка ----------
function clearComposerModes() {
  ChatState.replyTo = null;
  ChatState.editingMsg = null;
  $('reply-bar').classList.add('hidden');
  $('edit-bar').classList.add('hidden');
}

function startReply(m) {
  clearComposerModes();
  ChatState.replyTo = m;
  $('reply-author').textContent = 'Ответ для ' + (m.user_name || 'Сотрудника');
  $('reply-text').textContent = m.text || m.file_name || 'Вложение';
  $('reply-bar').classList.remove('hidden');
  $('message-input').focus();
}

function startEdit(m) {
  clearComposerModes();
  ChatState.editingMsg = m;
  $('edit-preview').textContent = m.text || '';
  $('edit-bar').classList.remove('hidden');
  $('message-input').value = m.text || '';
  autoResizeComposer();
  $('message-input').focus();
}

$('reply-close').addEventListener('click', clearComposerModes);
$('edit-close').addEventListener('click', () => {
  clearComposerModes();
  $('message-input').value = '';
  autoResizeComposer();
});

function autoResizeComposer() {
  const input = $('message-input');
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 120) + 'px';
}

function emitTyping(isTyping) {
  if (!App.currentRoomId || !socket.connected) return;
  if (ChatState.isTypingSent === isTyping) return;
  ChatState.isTypingSent = isTyping;
  socket.emit('typing', { roomId: App.currentRoomId, isTyping });
}

$('message-input').addEventListener('input', () => {
  autoResizeComposer();
  emitTyping(true);
  clearTimeout(ChatState.typingTimer);
  ChatState.typingTimer = setTimeout(() => emitTyping(false), 1800);
});

$('message-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendCurrentMessage();
  }
});

$('btn-send').addEventListener('click', sendCurrentMessage);

function sendCurrentMessage() {
  if (!App.currentRoomId) return;
  const input = $('message-input');
  const text = input.value.trim();
  if (!text) return;

  emitTyping(false);
  clearTimeout(ChatState.typingTimer);

  if (ChatState.editingMsg) {
    const id = ChatState.editingMsg.id;
    socket.emit('edit-message', { messageId: id, text }, (r) => {
      if (r && r.error) return toast(r.error, 'error');
      clearComposerModes();
      input.value = '';
      autoResizeComposer();
    });
    return;
  }

  const payload = {
    roomId: App.currentRoomId,
    text,
    replyToId: ChatState.replyTo ? ChatState.replyTo.id : null,
  };

  socket.emit('send-message', payload, (r) => {
    if (r && r.error) return toast(r.error, 'error');
    clearComposerModes();
    input.value = '';
    autoResizeComposer();
  });
}

// ---------- Вложения с прогрессом и меню ----------
$('btn-attach').addEventListener('click', (e) => {
  e.stopPropagation();
  $('emoji-popover').classList.add('hidden');
  $('attach-menu').classList.toggle('hidden');
});

$('act-attach-media').addEventListener('click', () => {
  $('attach-menu').classList.add('hidden');
  const fileIn = $('chat-file-input');
  fileIn.accept = 'image/*,video/*';
  fileIn.value = '';
  fileIn.click();
});

$('act-attach-doc').addEventListener('click', () => {
  $('attach-menu').classList.add('hidden');
  const fileIn = $('chat-file-input');
  fileIn.accept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv,.rtf,.zip';
  fileIn.value = '';
  fileIn.click();
});

$('act-new-poll').addEventListener('click', () => {
  $('attach-menu').classList.add('hidden');
  if (typeof openPollModal === 'function') openPollModal();
});

$('act-new-task-room').addEventListener('click', () => {
  $('attach-menu').classList.add('hidden');
  if (typeof openTaskModal === 'function') openTaskModal({ roomId: App.currentRoomId });
});

$('act-new-approval-room').addEventListener('click', () => {
  $('attach-menu').classList.add('hidden');
  if (typeof openApprovalModal === 'function') openApprovalModal({ roomId: App.currentRoomId });
});

$('chat-file-input').addEventListener('change', () => {
  const file = $('chat-file-input').files[0];
  if (!file || !App.currentRoomId) return;
  uploadAndSendFile(file, App.currentRoomId);
});

function uploadAndSendFile(file, roomId) {
  const form = new FormData();
  form.append('file', file);

  const progressToast = el('div', 'toast', `Загрузка «${file.name}»: 0%`);
  $('toast-container').appendChild(progressToast);

  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/chat/upload', true);
  const token = localStorage.getItem('token');
  if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);

  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) {
      const pct = Math.round((e.loaded / e.total) * 100);
      progressToast.textContent = `Загрузка «${file.name}»: ${pct}%`;
    }
  };

  xhr.onload = () => {
    progressToast.remove();
    let res = {};
    try {
      res = JSON.parse(xhr.responseText || '{}');
    } catch (e) {}

    if (xhr.status < 200 || xhr.status >= 300 || !res.url) {
      return toast(res.error || 'Не удалось загрузить файл', 'error');
    }

    const payload = {
      roomId,
      text: $('message-input').value.trim() || null,
      imageUrl: res.isImage ? res.url : null,
      fileUrl: res.isImage ? null : res.url,
      fileName: res.isImage ? null : res.name,
      replyToId: ChatState.replyTo ? ChatState.replyTo.id : null,
    };

    socket.emit('send-message', payload, (r) => {
      if (r && r.error) return toast(r.error, 'error');
      $('message-input').value = '';
      autoResizeComposer();
      clearComposerModes();
      if (!$('room-drawer').classList.contains('hidden')) refreshRoomDrawer();
    });
  };

  xhr.onerror = () => {
    progressToast.remove();
    toast('Ошибка сети при загрузке файла', 'error');
  };

  xhr.send(form);
}

// ---------- Панель эмодзи в поле ввода ----------
(function initEmojiPopover() {
  const pop = $('emoji-popover');
  COMPOSER_EMOJIS.forEach((em) => {
    const b = el('button', '', em);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const input = $('message-input');
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      input.value = input.value.slice(0, start) + em + input.value.slice(end);
      input.focus();
      input.selectionStart = input.selectionEnd = start + em.length;
      autoResizeComposer();
      pop.classList.add('hidden');
    });
    pop.appendChild(b);
  });

  $('btn-emoji-insert').addEventListener('click', (e) => {
    e.stopPropagation();
    $('attach-menu').classList.add('hidden');
    pop.classList.toggle('hidden');
  });
})();

// ---------- Закреплённые сообщения ----------
$('pin-bar-all').addEventListener('click', () => {
  if (ChatState.currentPinAllId) jumpToMessage(ChatState.currentPinAllId);
});

$('pin-all-unpin').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!App.currentRoomId) return;
  socket.emit('pin-message', { roomId: App.currentRoomId, messageId: null }, (r) => {
    if (r && r.error) toast(r.error, 'error');
  });
});

$('pin-bar-me').addEventListener('click', () => {
  if (ChatState.currentPinMeId) jumpToMessage(ChatState.currentPinMeId);
});

$('pin-me-unpin').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!App.currentRoomId) return;
  socket.emit('pin-for-me', { roomId: App.currentRoomId, messageId: null }, (r) => {
    if (r && r.error) toast(r.error, 'error');
  });
});

// ---------- Поиск внутри чата ----------
function closeRoomSearch() {
  $('room-search-bar').classList.add('hidden');
  $('room-search-input').value = '';
  $('room-search-count').textContent = '';
  $('messages').querySelectorAll('.msg').forEach((n) => (n.style.opacity = ''));
}

$('btn-room-search').addEventListener('click', () => {
  const bar = $('room-search-bar');
  bar.classList.toggle('hidden');
  if (!bar.classList.contains('hidden')) $('room-search-input').focus();
  else closeRoomSearch();
});

$('room-search-close').addEventListener('click', closeRoomSearch);

$('room-search-input').addEventListener('input', () => {
  const q = $('room-search-input').value.trim().toLowerCase();
  const nodes = [...$('messages').querySelectorAll('.msg')];
  if (!q) {
    nodes.forEach((n) => (n.style.opacity = ''));
    $('room-search-count').textContent = '';
    return;
  }
  let matches = [];
  nodes.forEach((n) => {
    const hit = (n.textContent || '').toLowerCase().includes(q);
    n.style.opacity = hit ? '1' : '0.28';
    if (hit) matches.push(n);
  });
  $('room-search-count').textContent = matches.length ? `Найдено: ${matches.length}` : 'Ничего не найдено';
  if (matches.length) {
    matches[matches.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});

// ---------- Множественный выбор и пересылка ----------
function enterSelectMode() {
  ChatState.selecting = true;
  ChatState.selectedIds.clear();
  $('messages').classList.add('selecting');
  $('select-bar').classList.remove('hidden');
  updateSelectBar();
}

function exitSelectMode() {
  ChatState.selecting = false;
  ChatState.selectedIds.clear();
  $('messages').classList.remove('selecting');
  $('messages').querySelectorAll('.msg.picked').forEach((n) => n.classList.remove('picked'));
  $('select-bar').classList.add('hidden');
}

function toggleSelectMessage(node, id) {
  const numId = Number(id);
  if (ChatState.selectedIds.has(numId)) {
    ChatState.selectedIds.delete(numId);
    node.classList.remove('picked');
  } else {
    ChatState.selectedIds.add(numId);
    node.classList.add('picked');
  }
  updateSelectBar();
}

function updateSelectBar() {
  $('select-count').textContent = `Выбрано: ${ChatState.selectedIds.size}`;
}

$('sel-cancel').addEventListener('click', exitSelectMode);

$('sel-copy').addEventListener('click', () => {
  const texts = [];
  $('messages').querySelectorAll('.msg.picked').forEach((n) => {
    if (n.dataset.rawText) texts.push(`${n.dataset.author}: ${n.dataset.rawText}`);
  });
  if (!texts.length) return toast('Нет текста для копирования');
  navigator.clipboard?.writeText(texts.join('\n')).then(() => {
    toast('Скопировано сообщений: ' + texts.length, 'ok');
    exitSelectMode();
  });
});

$('sel-del').addEventListener('click', async () => {
  const ids = [...ChatState.selectedIds];
  if (!ids.length) return;
  const ok = await confirmModal('Удалить выбранные сообщения?', `Будет удалено сообщений: ${ids.length} (удаляются только ваши).`, 'Удалить');
  if (!ok) return;
  socket.emit('delete-messages', { messageIds: ids }, (r) => {
    if (r && r.error) return toast(r.error, 'error');
    exitSelectMode();
  });
});

$('sel-fwd').addEventListener('click', () => {
  const items = [];
  $('messages').querySelectorAll('.msg.picked').forEach((n) => {
    items.push({
      id: Number(n.dataset.id),
      text: n.dataset.rawText,
      user_name: n.dataset.author,
    });
  });
  if (items.length) openForwardModal(items);
});

function openForwardModal(items) {
  let modal = $('forward-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'forward-modal';
    const box = el('div', 'modal-box');
    const head = el('div', 'modal-head');
    head.appendChild(el('h2', '', 'Переслать сообщение'));
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);
    const list = el('div', 'search-results-list');
    list.id = 'forward-rooms-list';
    box.appendChild(list);
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  const list = $('forward-rooms-list');
  list.textContent = '';
  App.rooms.forEach((room) => {
    const row = el('button', 'search-result-item');
    row.type = 'button';
    row.appendChild(el('strong', '', room.name || 'Чат'));
    row.appendChild(el('div', 'muted-meta', room.type === 'group' ? 'Групповой чат' : 'Личный чат'));
    row.addEventListener('click', () => {
      items.forEach((item) => {
        if (!item.text) return;
        socket.emit('send-message', {
          roomId: room.id,
          text: item.text,
          forwardedFrom: item.user_name || 'Сотрудник',
        });
      });
      modal.classList.add('hidden');
      exitSelectMode();
      toast(`Переслано в «${room.name || 'чат'}»`, 'ok');
    });
    list.appendChild(row);
  });

  modal.classList.remove('hidden');
}

// ---------- Создание группы ----------
$('btn-new-group').addEventListener('click', () => {
  $('group-name').value = '';
  setMsg('group-msg', '', false);
  const box = $('group-members');
  box.textContent = '';

  App.users
    .filter((u) => !u.is_me && (!App.me || Number(u.id) !== Number(App.me.id)))
    .forEach((u) => {
      const label = el('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = u.id;
      label.appendChild(cb);
      label.appendChild(document.createTextNode(`${u.name}${u.department ? ' · ' + u.department : ''}`));
      box.appendChild(label);
    });

  $('group-modal').classList.remove('hidden');
  $('group-name').focus();
});

$('btn-group-cancel').addEventListener('click', () => $('group-modal').classList.add('hidden'));

$('btn-group-create').addEventListener('click', async () => {
  const name = $('group-name').value.trim();
  const memberIds = [...$('group-members').querySelectorAll('input:checked')].map((i) => Number(i.value));
  const r = await api('POST', '/api/chat/rooms/group', { name, memberIds });
  if (!r.ok) return setMsg('group-msg', r.data.error || 'Не удалось создать группу', true);
  $('group-modal').classList.add('hidden');
  await loadRooms();
  switchNav('chats');
  openRoom(r.data.id, name);
});

// ---------- Кнопки звонка и встречи из чата ----------
function startRoomCall(mode) {
  if (!App.currentRoomId || typeof startOrJoinCall !== 'function') return;
  const room = findRoomById(App.currentRoomId);
  const targetUserIds = room && room.type === 'direct' && room.other_user_id ? [room.other_user_id] : [];
  startOrJoinCall({
    callId: 'room-' + App.currentRoomId,
    title: (room && room.name) || 'Групповой звонок',
    mode,
    roomId: App.currentRoomId,
    targetUserIds,
    ring: true,
  });
}

$('btn-room-call-audio').addEventListener('click', () => startRoomCall('audio'));
$('btn-room-call-video').addEventListener('click', () => startRoomCall('video'));

$('btn-room-meet').addEventListener('click', async () => {
  if (!App.currentRoomId || typeof openSchedule !== 'function') return;
  const room = findRoomById(App.currentRoomId);
  if (room && room.type === 'direct' && room.other_user_id) {
    return openSchedule(room.other_user_id);
  }
  const r = await api('GET', `/api/chat/rooms/${App.currentRoomId}/members`);
  const firstOther = r.ok && Array.isArray(r.data) ? r.data.find((u) => !App.me || Number(u.id) !== Number(App.me.id)) : null;
  openSchedule(firstOther ? firstOther.id : null);
});

// ---------- Правая панель деталей комнаты ----------
$('btn-room-info').addEventListener('click', () => {
  if (typeof closeThread === 'function') closeThread();
  const drawer = $('room-drawer');
  drawer.classList.toggle('hidden');
  if (!drawer.classList.contains('hidden')) refreshRoomDrawer();
});

$('btn-close-drawer').addEventListener('click', () => {
  $('room-drawer').classList.add('hidden');
});

document.querySelector('.drawer-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  ChatState.drawerTab = btn.dataset.dtab;
  document.querySelectorAll('.drawer-tabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderRoomDrawerContent();
});

async function refreshRoomDrawer() {
  if (!App.currentRoomId || $('room-drawer').classList.contains('hidden')) return;
  const [mRes, fRes] = await Promise.all([
    api('GET', `/api/chat/rooms/${App.currentRoomId}/members`),
    api('GET', `/api/chat/rooms/${App.currentRoomId}/files`),
  ]);
  ChatState.roomMembers = mRes.ok && Array.isArray(mRes.data) ? mRes.data : [];
  ChatState.roomFiles = fRes.ok && Array.isArray(fRes.data) ? fRes.data : [];
  renderRoomDrawerContent();
}

function renderRoomDrawerContent() {
  const body = $('drawer-body');
  if (!body || !App.currentRoomId) return;
  body.textContent = '';

  const room = findRoomById(App.currentRoomId);
  const tab = ChatState.drawerTab;

  if (tab === 'members') {
    if (room && room.type === 'group') {
      const existingIds = new Set(ChatState.roomMembers.map((m) => Number(m.id)));
      const candidates = App.users.filter((u) => !existingIds.has(Number(u.id)));
      if (candidates.length) {
        const addWrap = el('div', 'pane-toolbar');
        addWrap.style.padding = '0 0 8px';
        const sel = document.createElement('select');
        const defOpt = el('option', '', 'Добавить участника...');
        defOpt.value = '';
        sel.appendChild(defOpt);
        candidates.forEach((c) => {
          const opt = el('option', '', c.name);
          opt.value = c.id;
          sel.appendChild(opt);
        });
        const addBtn = el('button', 'btn-primary small nowrap', '+');
        addBtn.type = 'button';
        addBtn.addEventListener('click', async () => {
          if (!sel.value) return;
          const res = await api('POST', `/api/chat/rooms/${App.currentRoomId}/members`, { userId: Number(sel.value) });
          if (!res.ok) return toast(res.data.error || 'Не удалось добавить', 'error');
          toast('Участник добавлен в чат', 'ok');
          await loadRooms();
          refreshRoomDrawer();
        });
        addWrap.append(sel, addBtn);
        body.appendChild(addWrap);
      }
    }

    if (!ChatState.roomMembers.length) {
      body.appendChild(el('div', 'dep-empty', 'Список участников пуст'));
      return;
    }

    ChatState.roomMembers.forEach((m) => {
      const row = el('div', 'item');
      row.appendChild(createAvatar(m, 'sm', true));
      const info = el('div', 'item-info');
      info.appendChild(el('div', 'item-name', m.name));
      const pres = formatPresence(m);
      info.appendChild(el('div', 'item-sub', (m.position ? m.position + ' · ' : '') + pres.text));
      row.appendChild(info);
      if (!App.me || Number(m.id) !== Number(App.me.id)) {
        row.addEventListener('click', () => openDirect(m));
      }
      body.appendChild(row);
    });
    return;
  }

  if (tab === 'files') {
    if (!ChatState.roomFiles.length) {
      body.appendChild(el('div', 'dep-empty', 'В этом чате пока нет общих файлов'));
      return;
    }
    ChatState.roomFiles.forEach((f) => {
      if (f.image_url && !isVideoUrl(f.image_url)) {
        const img = document.createElement('img');
        img.className = 'drawer-file-img';
        img.src = f.image_url;
        img.alt = f.file_name || 'Изображение';
        img.addEventListener('click', () => openLightbox(f.image_url));
        body.appendChild(img);
      } else {
        const url = f.file_url || f.image_url;
        const a = el('a', 'msg-file');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.download = f.file_name || 'Файл';
        a.appendChild(document.createTextNode('📎 '));
        a.appendChild(el('span', 'msg-file-name', f.file_name || 'Медиафайл'));
        body.appendChild(a);
      }
    });
    return;
  }

  // tab === 'tasks'
  const roomTasks = App.tasks.filter((t) => Number(t.room_id) === Number(App.currentRoomId));
  const createBtn = el('button', 'btn-primary small', '+ Новая задача в этом чате');
  createBtn.type = 'button';
  createBtn.addEventListener('click', () => {
    if (typeof openTaskModal === 'function') openTaskModal({ roomId: App.currentRoomId });
  });
  body.appendChild(createBtn);

  if (!roomTasks.length) {
    body.appendChild(el('div', 'dep-empty', 'По этому чату пока нет задач'));
    return;
  }

  const STATUS_NAMES = {
    backlog: 'Бэклог',
    todo: 'К выполнению',
    in_progress: 'В работе',
    review: 'На проверке',
    done: 'Готово',
  };
  roomTasks.forEach((t) => {
    const card = el('div', 'task-card');
    card.appendChild(el('div', 'task-card-title', t.title));
    const meta = el('div', 'task-card-meta');
    meta.appendChild(el('span', '', STATUS_NAMES[t.status] || t.status));
    if (t.assignee_name) meta.appendChild(el('span', '', '· ' + t.assignee_name));
    card.appendChild(meta);
    card.addEventListener('click', () => switchNav('tasks'));
    body.appendChild(card);
  });
}

// ---------- Индикатор набора текста ----------
function renderTypingBar() {
  const bar = $('typing-bar');
  if (!bar) return;
  const names = [...ChatState.typingUsers.values()];
  if (!names.length) {
    bar.classList.add('hidden');
    bar.textContent = '';
    return;
  }
  bar.textContent = names.length === 1
    ? `${names[0]} печатает...`
    : `${names.slice(0, 2).join(', ')} печатают...`;
  bar.classList.remove('hidden');
}

// ---------- События Socket.io в реальном времени ----------
socket.on('presence', ({ userId, isOnline }) => {
  const u = findUserById(userId);
  if (u) {
    u.is_online = isOnline;
    if (!isOnline) u.last_seen = new Date().toISOString();
  }
  renderUsers();
  renderRooms();
  updateRoomHeader();
});

socket.on('profile-updated', (data) => {
  const u = findUserById(data.userId);
  if (u) Object.assign(u, data);
  if (App.me && Number(data.userId) === Number(App.me.id)) {
    Object.assign(App.me, data);
    localStorage.setItem('user', JSON.stringify(App.me));
    if (typeof refreshProfileSummary === 'function') refreshProfileSummary();
  }
  renderUsers();
  renderRooms();
  updateRoomHeader();
  if (!$('room-drawer').classList.contains('hidden')) refreshRoomDrawer();
});

socket.on('rooms-changed', () => {
  loadRooms();
});

socket.on('user-typing', ({ roomId, userId, userName, isTyping }) => {
  if (Number(roomId) !== Number(App.currentRoomId)) return;
  if (App.me && Number(userId) === Number(App.me.id)) return;
  if (isTyping) ChatState.typingUsers.set(Number(userId), userName || 'Коллега');
  else ChatState.typingUsers.delete(Number(userId));
  renderTypingBar();
});

socket.on('new-message', (m) => {
  const isCurrentRoom = Number(m.room_id) === Number(App.currentRoomId) && App.activeView === 'room';
  const isFromMe = App.me && Number(m.user_id) === Number(App.me.id);

  if (Number(m.room_id) === Number(App.currentRoomId)) {
    ChatState.typingUsers.delete(Number(m.user_id));
    renderTypingBar();
    const box = $('messages');
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    appendMessageNode(m);
    if (nearBottom || isFromMe) box.scrollTop = box.scrollHeight;
  }

  if (isCurrentRoom && !isFromMe && !document.hidden) {
    markRead(App.currentRoomId);
  } else if (!isFromMe) {
    if (!isCurrentRoom || document.hidden) {
      beep();
      notifyDesktop(m.user_name || 'Новое сообщение', m.text || m.file_name || 'Вложение', () => {
        switchNav('chats');
        openRoom(m.room_id);
      });
    }
  }

  loadRooms();
});

socket.on('message-edited', ({ id, roomId, text }) => {
  if (Number(roomId) !== Number(App.currentRoomId)) return;
  const node = $('messages').querySelector(`[data-id="${id}"]`);
  if (!node) return;
  node.dataset.rawText = text;
  const textEl = node.querySelector('.msg-text');
  if (textEl) {
    textEl.classList.remove('hidden');
    renderRichText(textEl, text);
  }
  const timeEl = node.querySelector('.msg-time');
  if (timeEl && !timeEl.textContent.startsWith('изм. ')) {
    timeEl.textContent = 'изм. ' + timeEl.textContent;
  }
});

socket.on('messages-deleted', ({ roomId, ids }) => {
  if (Number(roomId) === Number(App.currentRoomId)) {
    (ids || []).forEach((id) => {
      const node = $('messages').querySelector(`[data-id="${id}"]`);
      if (node) node.remove();
    });
  }
  loadRooms();
});

socket.on('reaction-updated', ({ roomId, messageId, reactions }) => {
  if (Number(roomId) !== Number(App.currentRoomId)) return;
  const node = $('messages').querySelector(`[data-id="${messageId}"]`);
  if (!node) return;
  const wrap = node.querySelector('.msg-reactions');
  if (wrap) renderReactionsInto(wrap, messageId, reactions);
});

socket.on('room-read', ({ roomId, readerId }) => {
  if (Number(roomId) !== Number(App.currentRoomId)) return;
  if (App.me && Number(readerId) === Number(App.me.id)) return;
  $('messages').querySelectorAll('.tick').forEach((t) => t.classList.add('read'));
});

socket.on('pin-changed', ({ roomId, messageId, text, author }) => {
  const room = findRoomById(roomId);
  if (room) {
    room.pinned_message_id = messageId;
    room.pinned_text = text || null;
    room.pinned_author = author || null;
  }
  if (Number(roomId) === Number(App.currentRoomId)) updatePinBars();
});

socket.on('pin-me-changed', ({ roomId, messageId, text, author }) => {
  const room = findRoomById(roomId);
  if (room) {
    room.my_pinned_message_id = messageId;
    room.my_pinned_text = text || null;
    room.my_pinned_author = author || null;
  }
  if (Number(roomId) === Number(App.currentRoomId)) updatePinBars();
});

// ---------- Жизненный цикл авторизации ----------
App.onLogin.push(() => {
  loadChatFolders();
  loadUsers();
  loadRooms();
});

App.onLogout.push(() => {
  ChatState.lastDate = null;
  ChatState.typingUsers.clear();
  clearComposerModes();
  exitSelectMode();
  closeRoomSearch();
  closeRoomCtxMenu();
  if (typeof closeThread === 'function') closeThread();
  $('room-drawer').classList.add('hidden');
  updateUnreadCounters();
});
