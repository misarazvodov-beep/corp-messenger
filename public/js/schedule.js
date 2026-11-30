// Форма "Назначить встречу"

function p2(n) {
  return String(n).padStart(2, '0');
}
function dayStr(d) {
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}

const schedStyle = document.createElement('style');
schedStyle.textContent =
  '.modal-box.wide{max-width:380px;max-height:92vh;overflow-y:auto}' +
  '.quick{display:flex;gap:8px}.quick button{padding:8px}' +
  '.when-line{font-weight:bold;color:#3390ec;margin:6px 0;text-align:left;min-height:20px}' +
  '.new-meet{width:calc(100% - 32px);margin:12px 16px}';
document.head.appendChild(schedStyle);

const sm = document.createElement('div');
sm.className = 'modal hidden';
sm.innerHTML =
  '<div class="modal-box wide"><h2>Новая встреча</h2>' +
  '<label class="field-label">Участники</label><div id="m-guests" class="members"></div>' +
  '<input type="text" id="m-topic" placeholder="Тема встречи" maxlength="150">' +
  '<label class="field-label">Дата</label><input type="date" id="m-date">' +
  '<div class="quick"><button class="secondary" id="m-today">Сегодня</button>' +
  '<button class="secondary" id="m-tomorrow">Завтра</button></div>' +
  '<label class="field-label">Время</label><input type="time" id="m-time" step="900">' +
  '<label class="field-label">Длительность (необязательно)</label>' +
  '<select id="m-duration"><option value="">Не указана (1 час)</option><option value="15">15 минут</option><option value="30">30 минут</option><option value="45">45 минут</option><option value="60">1 час</option><option value="90">1,5 часа</option><option value="120">2 часа</option><option value="180">3 часа</option></select>' +
  '<div class="when-line" id="m-when"></div>' +
  '<input type="text" id="m-place" placeholder="Место или ссылка (необязательно)" maxlength="200">' +
  '<textarea id="m-desc" placeholder="Краткое описание (необязательно)" maxlength="1000"></textarea>' +
  '<p id="m-msg"></p><button id="m-send">Назначить</button>' +
  '<button class="secondary" id="m-cancel">Отмена</button></div>';
document.body.appendChild(sm);
sm.querySelectorAll('input, textarea').forEach((el) => el.setAttribute('spellcheck', 'false'));

function updateWhen() {
  const d = $('m-date').value;
  const t = $('m-time').value;
  if (!d) {
    $('m-when').textContent = '';
    return;
  }
  const text = new Date(d + 'T00:00').toLocaleDateString('ru-RU', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  $('m-when').textContent = text.charAt(0).toUpperCase() + text.slice(1) + (t ? ', в ' + t : '');
}

function openSchedule(guestId) {
  const sel = $('m-guest');
  sel.innerHTML = '';
  users.filter((u) => !u.is_me).forEach((u) => {
    const o = document.createElement('option');
    o.value = u.id;
    o.textContent = u.name + (u.position ? ' (' + u.position + ')' : '');
    sel.appendChild(o);
  });
  if (!sel.options.length) {
    alert('Пока нет других сотрудников, которых можно пригласить');
    return;
  }
  if (guestId) sel.value = guestId;

  const soon = new Date(Date.now() + 3600000);
  soon.setMinutes(Math.ceil(soon.getMinutes() / 15) * 15, 0, 0);
  $('m-topic').value = '';
  $('m-place').value = '';
  $('m-desc').value = '';
  $('m-date').min = dayStr(new Date());
  $('m-date').value = dayStr(soon);
  $('m-time').value = p2(soon.getHours()) + ':' + p2(soon.getMinutes());
  setMsg('m-msg', '', false);
  updateWhen();
  sm.classList.remove('hidden');
}

$('m-date').addEventListener('input', updateWhen);
$('m-time').addEventListener('input', updateWhen);
$('m-today').addEventListener('click', () => {
  $('m-date').value = dayStr(new Date());
  updateWhen();
});
$('m-tomorrow').addEventListener('click', () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  $('m-date').value = dayStr(d);
  updateWhen();
});
$('m-cancel').addEventListener('click', () => sm.classList.add('hidden'));

async function sendMeeting(force) {
  if (!$('m-date').value || !$('m-time').value) {
    return setMsg('m-msg', 'Выберите дату и время', true);
  }
  const result = await api('POST', '/api/meetings', {
    guestId: Number($('m-guest').value),
    topic: $('m-topic').value.trim(),
    location: $('m-place').value.trim(),
    description: $('m-desc').value.trim(),
    startsAt: new Date($('m-date').value + 'T' + $('m-time').value).toISOString(),
    force,
  });
  if (!result.ok && result.data.conflict) {
    if (confirm(result.data.error + '. Всё равно назначить?')) return sendMeeting(true);
    return;
  }
  if (!result.ok) return setMsg('m-msg', result.data.error, true);
  sm.classList.add('hidden');
  await loadMeetings();
  showTab('meetings');
}
$('m-send').addEventListener('click', () => sendMeeting(false));

// Кнопка на вкладке "Встречи"
const newBtn = document.createElement('button');
newBtn.className = 'new-meet hidden';
newBtn.textContent = '+ Назначить встречу';
newBtn.addEventListener('click', () => openSchedule());
tabMeetings.insertAdjacentElement('beforebegin', newBtn);

const showTabBefore = showTab;
showTab = function (name) {
  showTabBefore(name);
  newBtn.classList.toggle('hidden', name !== 'meetings');
};

// Кнопка в шапке личного чата
const roomMeetBtn = document.createElement('button');
roomMeetBtn.className = 'secondary small hidden';
roomMeetBtn.style.marginLeft = 'auto';
roomMeetBtn.textContent = '\u{1F4C5} Встреча';
document.querySelector('.room-header').appendChild(roomMeetBtn);
roomMeetBtn.addEventListener('click', () => {
  const r = rooms.find((x) => x.id === currentRoomId);
  openSchedule(r && r.other_user_id);
});

const openRoomAgain = openRoom;
openRoom = async function (id, title) {
  await openRoomAgain(id, title);
  const r = rooms.find((x) => x.id === id);
  roomMeetBtn.classList.toggle('hidden', !(r && r.type === 'direct'));
};

// Форма с несколькими участниками и длительностью
openSchedule = function (guestId) {
  const box = $('m-guests');
  box.innerHTML = '';
  const others = users.filter((u) => !u.is_me);
  if (!others.length) {
    alert('Пока нет других сотрудников, которых можно пригласить');
    return;
  }
  others.forEach((u) => {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = u.id;
    cb.checked = Number(guestId) === u.id;
    label.appendChild(cb);
    label.appendChild(
      document.createTextNode(u.name + (u.position ? ' (' + u.position + ')' : ''))
    );
    box.appendChild(label);
  });

  const soon = new Date(Date.now() + 3600000);
  soon.setMinutes(Math.ceil(soon.getMinutes() / 15) * 15, 0, 0);
  $('m-topic').value = '';
  $('m-place').value = '';
  $('m-desc').value = '';
  $('m-duration').value = '';
  $('m-date').min = dayStr(new Date());
  $('m-date').value = dayStr(soon);
  $('m-time').value = p2(soon.getHours()) + ':' + p2(soon.getMinutes());
  setMsg('m-msg', '', false);
  updateWhen();
  sm.classList.remove('hidden');
};

sendMeeting = async function (force) {
  const guestIds = [...$('m-guests').querySelectorAll('input:checked')].map((i) => Number(i.value));
  if (!guestIds.length) return setMsg('m-msg', 'Выберите хотя бы одного участника', true);
  if (!$('m-date').value || !$('m-time').value) {
    return setMsg('m-msg', 'Выберите дату и время', true);
  }

  const result = await api('POST', '/api/meetings', {
    guestIds,
    topic: $('m-topic').value.trim(),
    location: $('m-place').value.trim(),
    description: $('m-desc').value.trim(),
    startsAt: new Date($('m-date').value + 'T' + $('m-time').value).toISOString(),
    durationMinutes: Number($('m-duration').value) || 60,
    force,
  });

  if (!result.ok && result.data.conflict) {
    if (confirm(result.data.error + '. Всё равно назначить?')) return sendMeeting(true);
    return;
  }
  if (!result.ok) return setMsg('m-msg', result.data.error, true);

  sm.classList.add('hidden');
  await loadMeetings();
  showTab('meetings');
};
