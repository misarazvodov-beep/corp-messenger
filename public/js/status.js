// Статусы: в сети / был(а) в сети

function pad(n) {
  return String(n).padStart(2, '0');
}

function statusText(isOnline, lastSeen) {
  if (isOnline) return 'в сети';
  if (!lastSeen) return 'не в сети';

  const d = new Date(lastSeen);
  const now = new Date();
  const time = pad(d.getHours()) + ':' + pad(d.getMinutes());
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYesterday = new Date(startToday);
  startYesterday.setDate(startToday.getDate() - 1);

  if (d >= startToday) return 'был(а) в сети в ' + time;
  if (d >= startYesterday) return 'был(а) в сети вчера в ' + time;
  return 'был(а) в сети ' + d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

const ONLINE_COLOR = '#31c451';

// Блок "Отделы": должность и статус
renderUsers = function () {
  usersList.innerHTML = '';

  DEPARTMENTS.forEach((dep) => {
    const members = users
      .filter((u) => u.department === dep)
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const isOpen = openDepartments.has(dep);

    const head = document.createElement('li');
    head.className = 'dep-head';

    const title = document.createElement('span');
    title.textContent = (isOpen ? '▾ ' : '▸ ') + dep;

    const count = document.createElement('span');
    count.className = 'dep-count';
    count.textContent = members.length;

    head.appendChild(title);
    head.appendChild(count);
    head.addEventListener('click', () => {
      if (isOpen) openDepartments.delete(dep);
      else openDepartments.add(dep);
      renderUsers();
    });
    usersList.appendChild(head);

    if (!isOpen) return;

    if (members.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'dep-empty';
      empty.textContent = 'В отделе пока никого';
      usersList.appendChild(empty);
    }

    members.forEach((u) => {
      const status = u.is_me ? 'вы' : statusText(u.is_online, u.last_seen);
      const li = createItem(
        u.name,
        (u.position || '') + ' · ' + status,
        createAvatar(u.name, u.is_online),
        u.is_me ? () => {} : () => openDirect(u),
        false
      );
      usersList.appendChild(li);
    });
  });
};

// Список чатов: у личных чатов статус собеседника, плюс кружок непрочитанных
renderRooms = function () {
  roomsList.innerHTML = '';
  let total = 0;

  rooms.forEach((r) => {
    const name = r.name || 'Чат';
    let sub = r.type === 'group' ? 'Группа' : 'Личный чат';
    let online = false;

    if (r.type === 'direct') {
      const u = users.find((x) => x.id === r.other_user_id);
      if (u) {
        sub = statusText(u.is_online, u.last_seen);
        online = u.is_online;
      }
    }

    const li = createItem(
      name,
      sub,
      createAvatar(name, online),
      () => openRoom(r.id, name),
      r.id === currentRoomId
    );
    if (online && r.id !== currentRoomId) {
      li.querySelector('.item-sub').style.color = ONLINE_COLOR;
    }

    if (r.unread > 0) {
      total += r.unread;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = r.unread > 99 ? '99+' : r.unread;
      li.appendChild(badge);
    }
    roomsList.appendChild(li);
  });

  document.title = total > 0 ? '(' + total + ') ' + BASE_TITLE : BASE_TITLE;
};

// Статус в шапке открытого чата
const roomStatus = document.createElement('span');
roomStatus.style.cssText = 'font-weight:normal;font-size:13px;color:#8a949e';
roomTitle.insertAdjacentElement('afterend', roomStatus);

function updateRoomStatus() {
  const r = rooms.find((x) => x.id === currentRoomId);
  let text = '';
  roomStatus.style.color = '#8a949e';

  if (r && r.type === 'direct') {
    const u = users.find((x) => x.id === r.other_user_id);
    if (u) {
      text = statusText(u.is_online, u.last_seen);
      if (u.is_online) roomStatus.style.color = ONLINE_COLOR;
    }
  } else if (r) {
    text = 'Группа';
  }
  roomStatus.textContent = text;
}

// После открытия чата обновляем статус в шапке
const openRoomBefore = openRoom;
openRoom = async function (id, title) {
  await openRoomBefore(id, title);
  updateRoomStatus();
};

// После загрузки списка людей перерисовываем чаты и шапку
const loadUsersBefore = loadUsers;
loadUsers = async function () {
  await loadUsersBefore();
  renderRooms();
  updateRoomStatus();
};

// Кто-то вошёл или вышел: обновляем всё сразу
socket.on('presence', ({ userId, isOnline }) => {
  const u = users.find((x) => x.id === userId);
  if (u && !isOnline) u.last_seen = new Date().toISOString();
  renderUsers();
  renderRooms();
  updateRoomStatus();
});

if (users.length) {
  renderUsers();
  renderRooms();
}