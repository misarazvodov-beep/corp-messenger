// Карточка встречи и кнопки: принять, отклонить, отменить

const cardStyle = document.createElement('style');
cardStyle.textContent =
  '.meeting{cursor:pointer}.meeting:hover{background:#f4f6f8}' +
  '.meet-actions{display:flex;gap:8px;margin-top:8px}' +
  '.meet-actions button{padding:8px;font-size:14px}' +
  'button.danger{background:#fdeaea;color:#d12c2c}button.danger:hover{background:#f9d5d5}' +
  '.detail-row{text-align:left;margin:8px 0}.detail-row b{display:block;font-size:12px;color:#8a949e;font-weight:normal}';
document.head.appendChild(cardStyle);

function actionsFor(m) {
  if (new Date(m.starts_at) < new Date()) return [];
  const org = m.organizer_id === me.id;
  const guest = m.guest_id === me.id;
  const list = [];
  if (guest && m.status === 'pending') {
    list.push(['accept', 'Принять', '']);
    list.push(['decline', 'Отклонить', 'secondary']);
  }
  if ((org && ['pending', 'accepted'].includes(m.status)) || (guest && m.status === 'accepted')) {
    list.push(['cancel', 'Отменить встречу', 'danger']);
  }
  return list;
}

async function doAction(m, action) {
  if (action === 'cancel' && !confirm('Отменить встречу «' + m.topic + '»?')) return false;
  const result = await api('POST', '/api/meetings/' + m.id + '/' + action);
  if (!result.ok) {
    alert(result.data.error || 'Не удалось выполнить действие');
    return false;
  }
  await loadMeetings();
  return true;
}

function actionButtons(m, afterDone) {
  const box = document.createElement('div');
  box.className = 'meet-actions';
  actionsFor(m).forEach(([action, label, cls]) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (await doAction(m, action) && afterDone) afterDone();
    });
    box.appendChild(b);
  });
  return box;
}

// Окно с подробностями
const dm = document.createElement('div');
dm.className = 'modal hidden';
dm.innerHTML = '<div class="modal-box wide"><h2 id="d-topic"></h2><div id="d-body"></div>' +
  '<div id="d-actions"></div><button class="secondary" id="d-close">Закрыть</button></div>';
document.body.appendChild(dm);
$('d-close').addEventListener('click', () => dm.classList.add('hidden'));
dm.addEventListener('click', (e) => { if (e.target === dm) dm.classList.add('hidden'); });

function row(title, value) {
  const r = document.createElement('div');
  r.className = 'detail-row';
  const b = document.createElement('b');
  b.textContent = title;
  r.appendChild(b);
  r.appendChild(document.createTextNode(value));
  return r;
}

function openDetails(m) {
  $('d-topic').textContent = m.topic;
  const body = $('d-body');
  body.innerHTML = '';
  body.appendChild(row('Когда', dateLabel(m.starts_at)));
  body.appendChild(row('Организатор', m.organizer_name));
  body.appendChild(row('Приглашён', m.guest_name));
  if (m.location) body.appendChild(row('Место или ссылка', m.location));
  if (m.description) body.appendChild(row('Описание', m.description));
  body.appendChild(row('Статус', STATUS[m.status]));

  const act = $('d-actions');
  act.innerHTML = '';
  act.appendChild(actionButtons(m, () => dm.classList.add('hidden')));
  dm.classList.remove('hidden');
}

// Карточка в списке: нажатие открывает подробности, кнопки действуют сразу
const meetingCardBefore = meetingCard;
meetingCard = function (m) {
  const card = meetingCardBefore(m);
  card.appendChild(actionButtons(m));
  card.addEventListener('click', () => openDetails(m));
  return card;
};

if (me) renderMeetings();

// Встречи с несколькими участниками
const detailStyle = document.createElement('style');
detailStyle.textContent = '.detail-row{white-space:pre-line}';
document.head.appendChild(detailStyle);

const GUEST_STATUS = {
  pending: 'ждёт ответа',
  accepted: 'принял(а)',
  declined: 'отклонил(а)',
  cancelled: 'отказался(лась)',
};

function endTime(m) {
  const e = new Date(new Date(m.starts_at).getTime() + (m.duration_minutes || 60) * 60000);
  return e.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function whenText(m) {
  return dateLabel(m.starts_at) + ' - ' + endTime(m);
}

function myGuest(m) {
  return m.guests.find((g) => g.id === me.id) || null;
}

function statusLine(m) {
  if (m.status === 'cancelled') return ['cancelled', 'Отменена'];
  if (m.organizer_id === me.id) {
    const acc = m.guests.filter((g) => g.status === 'accepted').length;
    return ['accepted', 'Приняли ' + acc + ' из ' + m.guests.length];
  }
  const g = myGuest(m);
  if (!g) return ['pending', ''];
  if (g.status === 'pending') return ['pending', 'Ждёт вашего ответа'];
  if (g.status === 'accepted') return ['accepted', 'Вы приняли'];
  if (g.status === 'declined') return ['declined', 'Вы отклонили'];
  return ['cancelled', 'Вы отказались'];
}

actionsFor = function (m) {
  if (m.status === 'cancelled' || new Date(m.starts_at) < new Date()) return [];
  if (m.organizer_id === me.id) return [['cancel', 'Отменить встречу', 'danger']];
  const g = myGuest(m);
  if (!g) return [];
  if (g.status === 'pending') {
    return [['accept', 'Принять', ''], ['decline', 'Отклонить', 'secondary']];
  }
  if (g.status === 'accepted') return [['cancel', 'Отказаться от встречи', 'danger']];
  return [];
};

meetingCard = function (m) {
  const card = document.createElement('li');
  card.className = 'meeting';
  const mine = m.organizer_id === me.id;
  const st = statusLine(m);
  const lines = [
    ['meeting-topic', m.topic],
    ['meeting-info', whenText(m)],
    [
      'meeting-info',
      mine
        ? 'Участники: ' + m.guests.map((g) => g.name).join(', ')
        : 'Организатор: ' + m.organizer_name,
    ],
    ['meeting-status st-' + st[0], st[1]],
  ];
  lines.forEach((line) => {
    const d = document.createElement('div');
    d.className = line[0];
    d.textContent = line[1];
    card.appendChild(d);
  });
  card.appendChild(actionButtons(m));
  card.addEventListener('click', () => openDetails(m));
  return card;
};

openDetails = function (m) {
  $('d-topic').textContent = m.topic;
  const body = $('d-body');
  body.innerHTML = '';
  body.appendChild(row('Когда', whenText(m)));
  body.appendChild(row('Организатор', m.organizer_name));
  body.appendChild(
    row(
      'Участники',
      m.guests.map((g) => g.name + ' - ' + GUEST_STATUS[g.status]).join(String.fromCharCode(10))
    )
  );
  if (m.location) body.appendChild(row('Место или ссылка', m.location));
  if (m.description) body.appendChild(row('Описание', m.description));
  body.appendChild(row('Статус', statusLine(m)[1]));

  const act = $('d-actions');
  act.innerHTML = '';
  act.appendChild(actionButtons(m, () => dm.classList.add('hidden')));
  dm.classList.remove('hidden');
};

renderMeetings = function () {
  tabMeetings.innerHTML = '';
  if (!me) return;

  const now = Date.now();
  const alive = (m) =>
    m.status !== 'cancelled' &&
    new Date(m.starts_at).getTime() + (m.duration_minutes || 60) * 60000 >= now;
  const mineStatus = (m) => {
    const g = myGuest(m);
    return g ? g.status : 'organizer';
  };

  const upcoming = meetings.filter(
    (m) => alive(m) && !['declined', 'cancelled'].includes(mineStatus(m))
  );
  const waiting = upcoming.filter((m) => mineStatus(m) === 'pending');
  const planned = upcoming.filter((m) => !waiting.includes(m));
  const past = meetings.filter((m) => !upcoming.includes(m)).reverse();

  addSection('Ждут вашего ответа', waiting);
  addSection('Предстоящие', planned);
  addSection('Прошедшие и отменённые', past);

  if (!meetings.length) {
    const empty = document.createElement('p');
    empty.className = 'dep-empty';
    empty.textContent = 'Встреч пока нет';
    tabMeetings.appendChild(empty);
  }

  meetingsBadge.textContent = waiting.length;
  meetingsBadge.classList.toggle('hidden', waiting.length === 0);
};

// Уведомления о встречах: убираем старый обработчик и ставим новый
socket.off('meeting-event');
socket.on('meeting-event', (data) => {
  const meeting = data.meeting;
  loadMeetings();
  if (!me || data.byUserId === me.id) return;

  const who =
    data.byUserId === meeting.organizer_id
      ? meeting.organizer_name
      : (meeting.guests.find((g) => g.id === data.byUserId) || {}).name || 'Участник';
  const texts = {
    created: who + ' приглашает на встречу: ',
    accepted: who + ' принял(а) встречу: ',
    declined: who + ' отклонил(а) встречу: ',
    cancelled: who + ' отменил(а) встречу: ',
  };

  beep();
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Встречи', {
      body: (texts[data.event] || '') + meeting.topic + ' (' + whenText(meeting) + ')',
    });
  }
});

if (me) renderMeetings();
