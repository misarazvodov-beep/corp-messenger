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