// ---------- Модуль встреч и интерактивного корпоративного календаря ----------
const CalState = {
  mode: 'week', // 'day' | 'week' | 'month' | 'year'
  cursor: new Date(),
};

const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

function myGuestEntry(m) {
  if (!App.me || !Array.isArray(m.guests)) return null;
  return m.guests.find((g) => Number(g.id) === Number(App.me.id)) || null;
}

function meetingEffectiveStatus(m) {
  if (m.status === 'cancelled') return 'cancelled';
  if (App.me && Number(m.organizer_id) === Number(App.me.id)) {
    const anyAccepted = (m.guests || []).some((g) => g.status === 'accepted');
    const allDeclined = (m.guests || []).length > 0 && (m.guests || []).every((g) => g.status === 'declined');
    if (allDeclined) return 'declined';
    return anyAccepted ? 'accepted' : 'pending';
  }
  const g = myGuestEntry(m);
  return g ? g.status : 'pending';
}

function meetingStatusLabel(st) {
  switch (st) {
    case 'accepted': return 'Подтверждена';
    case 'declined': return 'Отклонена';
    case 'cancelled': return 'Отменена';
    default: return 'Ожидает ответа';
  }
}

async function loadMeetings() {
  const r = await api('GET', '/api/meetings');
  if (!r.ok || !Array.isArray(r.data)) return;
  App.meetings = r.data;
  renderMeetingsSidebar();
  updateMeetingBadge();
  if (App.activeView === 'calendar') renderCalendar();
  App.onMeetingsLoaded.forEach((fn) => fn(App.meetings));
}

function updateMeetingBadge() {
  const now = new Date();
  const pendingCount = App.meetings.filter((m) => {
    if (m.status === 'cancelled' || new Date(m.starts_at) < now) return false;
    const g = myGuestEntry(m);
    return g && g.status === 'pending';
  }).length;
  const badge = $('badge-meetings');
  if (badge) {
    badge.textContent = String(pendingCount);
    badge.classList.toggle('hidden', pendingCount <= 0);
  }
}

function renderMeetingsSidebar() {
  const box = $('meetings-list');
  if (!box) return;
  box.textContent = '';

  const now = new Date();
  const filter = App.meetingFilter || 'upcoming';

  const items = App.meetings.filter((m) => {
    const start = new Date(m.starts_at);
    const g = myGuestEntry(m);
    if (filter === 'pending') {
      return m.status !== 'cancelled' && start >= now && g && g.status === 'pending';
    }
    if (filter === 'past') {
      return m.status === 'cancelled' || start < now;
    }
    return m.status !== 'cancelled' && start >= now;
  });

  if (!items.length) {
    box.appendChild(el('div', 'dep-empty', 'В этой категории встреч пока нет'));
    return;
  }

  items.forEach((m) => {
    const st = meetingEffectiveStatus(m);
    const card = el('div', 'meeting-card');
    card.appendChild(el('div', 'meeting-topic', m.topic));
    card.appendChild(el('div', 'meeting-meta', `${dateLabel(m.starts_at)} · ${m.duration_minutes} мин`));
    if (m.location) card.appendChild(el('div', 'meeting-meta', m.location));
    card.appendChild(el('div', `meeting-status st-${st}`, meetingStatusLabel(st)));

    const isFuture = m.status !== 'cancelled' && new Date(m.starts_at) >= now;
    const g = myGuestEntry(m);
    const canJoinCall = isFuture && (!g || g.status !== 'declined');
    const actions = el('div', 'meet-actions');
    if (canJoinCall) {
      const btnJoin = el('button', 'btn-primary small nowrap', 'В звонок');
      btnJoin.type = 'button';
      btnJoin.addEventListener('click', (e) => {
        e.stopPropagation();
        joinMeetingCall(m);
      });
      actions.appendChild(btnJoin);
    }
    if (isFuture && g && g.status === 'pending') {
      const btnAcc = el('button', 'btn-secondary small', 'Принять');
      btnAcc.type = 'button';
      btnAcc.addEventListener('click', (e) => {
        e.stopPropagation();
        respondMeeting(m.id, 'accept');
      });
      const btnDec = el('button', 'btn-ghost small', 'Отклонить');
      btnDec.type = 'button';
      btnDec.addEventListener('click', (e) => {
        e.stopPropagation();
        respondMeeting(m.id, 'decline');
      });
      actions.append(btnAcc, btnDec);
    }
    if (actions.children.length) card.appendChild(actions);

    card.addEventListener('click', () => openMeetingDetails(m));
    box.appendChild(card);
  });
}

function joinMeetingCall(m) {
  if (typeof startOrJoinCall !== 'function') return;
  const targetUserIds = [m.organizer_id, ...(m.guests || []).map((g) => g.id)]
    .map(Number)
    .filter((id) => !App.me || id !== Number(App.me.id));
  startOrJoinCall({
    callId: 'meeting-' + m.id,
    title: m.topic || 'Встреча-звонок',
    mode: 'video',
    meetingId: m.id,
    targetUserIds,
    ring: true,
  });
}

async function respondMeeting(id, action) {
  const r = await api('POST', `/api/meetings/${id}/${action}`);
  if (!r.ok) return toast(r.data.error || 'Не удалось обновить статус встречи', 'error');
  await loadMeetings();
}

$('meeting-filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  App.meetingFilter = btn.dataset.mfilter;
  $('meeting-filters').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderMeetingsSidebar();
});

$('btn-new-meeting').addEventListener('click', () => openSchedule());
$('btn-open-calendar').addEventListener('click', () => openCalendar());

// ---------- Модальное окно назначения встречи ----------
function ensureScheduleModal() {
  let modal = $('schedule-modal');
  if (modal) return modal;

  modal = el('div', 'modal hidden');
  modal.id = 'schedule-modal';
  const box = el('div', 'modal-box wide');

  const head = el('div', 'modal-head');
  head.appendChild(el('h2', '', 'Назначить встречу'));
  const xBtn = el('button', 'btn-icon-soft', '×');
  xBtn.type = 'button';
  xBtn.addEventListener('click', () => modal.classList.add('hidden'));
  head.appendChild(xBtn);
  box.appendChild(head);

  const topicF = el('div', 'form-field');
  topicF.append(el('label', '', 'Тема встречи'));
  const topicIn = document.createElement('input');
  topicIn.type = 'text';
  topicIn.id = 'sched-topic';
  topicIn.placeholder = 'Например, Архитектурное ревью';
  topicIn.maxLength = 150;
  topicF.appendChild(topicIn);
  box.appendChild(topicF);

  const rowDate = el('div', 'form-row-2');
  const dField = el('div', 'form-field');
  dField.append(el('label', '', 'Дата'));
  const dateIn = document.createElement('input');
  dateIn.type = 'date';
  dateIn.id = 'sched-date';
  dField.appendChild(dateIn);

  const tField = el('div', 'form-field');
  tField.append(el('label', '', 'Время'));
  const timeIn = document.createElement('input');
  timeIn.type = 'time';
  timeIn.id = 'sched-time';
  tField.appendChild(timeIn);
  rowDate.append(dField, tField);
  box.appendChild(rowDate);

  const quickDates = el('div');
  quickDates.style.display = 'flex';
  quickDates.style.gap = '6px';
  quickDates.style.marginBottom = '12px';
  const btnToday = el('button', 'btn-secondary small', 'Сегодня');
  btnToday.type = 'button';
  btnToday.addEventListener('click', () => { $('sched-date').value = dayStr(new Date()); });
  const btnTomorrow = el('button', 'btn-secondary small', 'Завтра');
  btnTomorrow.type = 'button';
  btnTomorrow.addEventListener('click', () => { $('sched-date').value = dayStr(new Date(Date.now() + 86400000)); });
  quickDates.append(btnToday, btnTomorrow);
  box.appendChild(quickDates);

  const rowDurLoc = el('div', 'form-row-2');
  const durF = el('div', 'form-field');
  durF.append(el('label', '', 'Длительность'));
  const durSel = document.createElement('select');
  durSel.id = 'sched-duration';
  [
    [15, '15 минут'],
    [30, '30 минут'],
    [45, '45 минут'],
    [60, '1 час'],
    [90, '1.5 часа'],
    [120, '2 часа'],
  ].forEach(([val, lbl]) => {
    const o = el('option', '', lbl);
    o.value = String(val);
    if (val === 60) o.selected = true;
    durSel.appendChild(o);
  });
  durF.appendChild(durSel);

  const fmtF = el('div', 'form-field');
  fmtF.append(el('label', '', 'Формат встречи'));
  const fmtSel = document.createElement('select');
  fmtSel.id = 'sched-format';
  [
    ['in_app', 'Звонок в приложении (аудио / видео)'],
    ['room', 'Переговорная или очная встреча'],
  ].forEach(([val, lbl]) => {
    const o = el('option', '', lbl);
    o.value = val;
    fmtSel.appendChild(o);
  });
  fmtSel.addEventListener('change', () => {
    if (fmtSel.value === 'in_app') {
      $('sched-location').value = 'Звонок в приложении';
    } else if ($('sched-location').value === 'Звонок в приложении') {
      $('sched-location').value = '';
    }
  });
  fmtF.appendChild(fmtSel);
  box.appendChild(fmtF);

  const locF = el('div', 'form-field');
  locF.append(el('label', '', 'Место или комментарий к звонку'));
  const locIn = document.createElement('input');
  locIn.type = 'text';
  locIn.id = 'sched-location';
  locIn.placeholder = 'Звонок в приложении или № переговорной';
  locIn.maxLength = 200;
  locF.appendChild(locIn);
  rowDurLoc.append(durF, locF);
  box.appendChild(rowDurLoc);

  box.appendChild(el('label', 'field-label', 'Участники'));
  const guestSearch = document.createElement('input');
  guestSearch.type = 'search';
  guestSearch.id = 'sched-guest-search';
  guestSearch.placeholder = 'Поиск сотрудника...';
  guestSearch.style.marginBottom = '8px';
  guestSearch.addEventListener('input', () => {
    const q = guestSearch.value.trim().toLowerCase();
    $('sched-guests').querySelectorAll('label').forEach((lbl) => {
      lbl.classList.toggle('hidden', q && !lbl.textContent.toLowerCase().includes(q));
    });
  });
  box.appendChild(guestSearch);

  const guestsWrap = el('div', 'members-checklist');
  guestsWrap.id = 'sched-guests';
  box.appendChild(guestsWrap);

  const descF = el('div', 'form-field');
  descF.append(el('label', '', 'Повестка / описание'));
  const descIn = document.createElement('textarea');
  descIn.id = 'sched-desc';
  descIn.rows = 2;
  descIn.maxLength = 1000;
  descIn.placeholder = 'Ключевые вопросы встречи...';
  descF.appendChild(descIn);
  box.appendChild(descF);

  const msg = el('p', 'form-feedback');
  msg.id = 'sched-msg';
  box.appendChild(msg);

  const actions = el('div', 'modal-actions');
  const btnCancel = el('button', 'btn-secondary', 'Отмена');
  btnCancel.type = 'button';
  btnCancel.addEventListener('click', () => modal.classList.add('hidden'));
  const btnSave = el('button', 'btn-primary', 'Отправить приглашение');
  btnSave.type = 'button';
  btnSave.addEventListener('click', () => submitSchedule(false));
  actions.append(btnCancel, btnSave);
  box.appendChild(actions);

  modal.appendChild(box);
  document.body.appendChild(modal);
  return modal;
}

function openSchedule(guestId, prefillDateStr) {
  const modal = ensureScheduleModal();
  $('sched-topic').value = '';
  $('sched-desc').value = '';
  $('sched-format').value = 'in_app';
  $('sched-location').value = 'Звонок в приложении';
  $('sched-guest-search').value = '';
  $('sched-duration').value = '60';
  setMsg('sched-msg', '', false);

  const def = new Date(Date.now() + 3600000);
  $('sched-date').value = prefillDateStr || dayStr(def);
  $('sched-time').value = `${pad2(def.getHours())}:00`;

  const wrap = $('sched-guests');
  wrap.textContent = '';
  App.users
    .filter((u) => !u.is_me && (!App.me || Number(u.id) !== Number(App.me.id)))
    .forEach((u) => {
      const lbl = el('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = u.id;
      if (guestId && Number(u.id) === Number(guestId)) cb.checked = true;
      lbl.append(cb, document.createTextNode(`${u.name}${u.department ? ' · ' + u.department : ''}`));
      wrap.appendChild(lbl);
    });

  modal.classList.remove('hidden');
  $('sched-topic').focus();
}

async function submitSchedule(force) {
  const guestIds = [...$('sched-guests').querySelectorAll('input:checked')].map((c) => Number(c.value));
  const topic = $('sched-topic').value.trim();
  const dateVal = $('sched-date').value;
  const timeVal = $('sched-time').value;
  const startsAt = dateVal && timeVal ? new Date(`${dateVal}T${timeVal}:00`).toISOString() : '';

  const payload = {
    guestIds,
    topic,
    description: $('sched-desc').value.trim(),
    location: $('sched-location').value.trim(),
    startsAt,
    durationMinutes: Number($('sched-duration').value) || 60,
    force,
  };

  const r = await api('POST', '/api/meetings', payload);
  if (r.status === 409 && r.data && r.data.conflict) {
    const ok = await confirmModal('Обнаружено пересечение в расписании', r.data.error + '. Всё равно назначить?', 'Назначить всё равно');
    if (ok) return submitSchedule(true);
    return;
  }
  if (!r.ok) return setMsg('sched-msg', r.data.error || 'Не удалось создать встречу', true);

  $('schedule-modal').classList.add('hidden');
  toast('Приглашения на встречу отправлены', 'ok');
  await loadMeetings();
}

// ---------- Карточка деталей встречи ----------
function openMeetingDetails(m) {
  let modal = $('meeting-detail-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'meeting-detail-modal';
    const box = el('div', 'modal-box wide');
    box.id = 'meeting-detail-box';
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  const box = $('meeting-detail-box');
  box.textContent = '';

  const head = el('div', 'modal-head');
  head.appendChild(el('h2', '', m.topic));
  const xBtn = el('button', 'btn-icon-soft', '×');
  xBtn.type = 'button';
  xBtn.addEventListener('click', () => modal.classList.add('hidden'));
  head.appendChild(xBtn);
  box.appendChild(head);

  const info = el('div', 'info-callout');
  info.appendChild(el('div', '', `Время: ${dateLabel(m.starts_at)} (${m.duration_minutes} мин)`));
  info.appendChild(el('div', '', `Организатор: ${m.organizer_name}`));
  if (m.location) {
    const locDiv = el('div');
    locDiv.appendChild(document.createTextNode('Место: '));
    renderRichText(locDiv, 'Место: ' + m.location);
    info.appendChild(locDiv);
  }
  if (m.description) {
    info.appendChild(el('div', '', `Повестка: ${m.description}`));
  }
  box.appendChild(info);

  box.appendChild(el('label', 'field-label', 'Участники'));
  const gList = el('div', 'members-checklist');
  (m.guests || []).forEach((g) => {
    const row = el('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.padding = '4px 0';
    row.appendChild(el('span', '', g.name));
    row.appendChild(el('span', `meeting-status st-${g.status}`, meetingStatusLabel(g.status)));
    gList.appendChild(row);
  });
  box.appendChild(gList);

  const actions = el('div', 'modal-actions');
  const now = new Date();
  const isFuture = m.status !== 'cancelled' && new Date(m.starts_at) >= now;
  const isOrg = App.me && Number(m.organizer_id) === Number(App.me.id);
  const g = myGuestEntry(m);

  if (isFuture && (!g || g.status !== 'declined')) {
    const btnJoinCall = el('button', 'btn-primary', 'Войти в звонок');
    btnJoinCall.type = 'button';
    btnJoinCall.addEventListener('click', () => {
      modal.classList.add('hidden');
      joinMeetingCall(m);
    });
    actions.appendChild(btnJoinCall);
  }

  if (isFuture) {
    if (isOrg) {
      const btnCancel = el('button', 'btn-danger', 'Отменить встречу');
      btnCancel.type = 'button';
      btnCancel.addEventListener('click', async () => {
        const ok = await confirmModal('Отменить встречу?', 'Участники получат уведомление об отмене.', 'Отменить встречу');
        if (!ok) return;
        await respondMeeting(m.id, 'cancel');
        modal.classList.add('hidden');
      });
      actions.appendChild(btnCancel);
    } else if (g && g.status === 'pending') {
      const btnDec = el('button', 'btn-secondary', 'Отклонить');
      btnDec.type = 'button';
      btnDec.addEventListener('click', async () => {
        await respondMeeting(m.id, 'decline');
        modal.classList.add('hidden');
      });
      const btnAcc = el('button', 'btn-primary', 'Принять');
      btnAcc.type = 'button';
      btnAcc.addEventListener('click', async () => {
        await respondMeeting(m.id, 'accept');
        modal.classList.add('hidden');
      });
      actions.append(btnDec, btnAcc);
    } else if (g && g.status === 'accepted') {
      const btnLeave = el('button', 'btn-danger', 'Отказаться от участия');
      btnLeave.type = 'button';
      btnLeave.addEventListener('click', async () => {
        await respondMeeting(m.id, 'cancel');
        modal.classList.add('hidden');
      });
      actions.appendChild(btnLeave);
    }
  }

  const closeBtn = el('button', 'btn-secondary', 'Закрыть');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
  actions.appendChild(closeBtn);
  box.appendChild(actions);

  modal.classList.remove('hidden');
}

// ---------- Интерактивный календарь (День / Неделя / Месяц / Год) ----------
function openCalendar() {
  showMainView('calendar');
  $('chat-app').classList.add('show-chat');
  renderCalendar();
}

function startOfWeek(d) {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (c.getDay() + 6) % 7;
  c.setDate(c.getDate() - wd);
  return c;
}

function shiftCalendar(dir) {
  const c = new Date(CalState.cursor);
  if (CalState.mode === 'day') c.setDate(c.getDate() + dir);
  else if (CalState.mode === 'week') c.setDate(c.getDate() + dir * 7);
  else if (CalState.mode === 'month') c.setMonth(c.getMonth() + dir);
  else c.setFullYear(c.getFullYear() + dir);
  CalState.cursor = c;
  renderCalendar();
}

function renderCalendar() {
  const root = $('calendar-view');
  if (!root) return;
  root.textContent = '';

  const head = el('div', 'cal-head');
  const prev = el('button', 'btn-secondary small', '‹');
  prev.type = 'button';
  prev.addEventListener('click', () => shiftCalendar(-1));
  const todayBtn = el('button', 'btn-secondary small', 'Сегодня');
  todayBtn.type = 'button';
  todayBtn.addEventListener('click', () => {
    CalState.cursor = new Date();
    renderCalendar();
  });
  const next = el('button', 'btn-secondary small', '›');
  next.type = 'button';
  next.addEventListener('click', () => shiftCalendar(1));

  const title = el('div', 'cal-title');
  if (CalState.mode === 'day') {
    title.textContent = CalState.cursor.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } else if (CalState.mode === 'week') {
    const ws = startOfWeek(CalState.cursor);
    const we = new Date(ws);
    we.setDate(ws.getDate() + 6);
    title.textContent = `${ws.getDate()} ${MONTHS_RU[ws.getMonth()].slice(0, 3)} — ${we.getDate()} ${MONTHS_RU[we.getMonth()].slice(0, 3)} ${we.getFullYear()}`;
  } else if (CalState.mode === 'month') {
    title.textContent = `${MONTHS_RU[CalState.cursor.getMonth()]} ${CalState.cursor.getFullYear()}`;
  } else {
    title.textContent = `${CalState.cursor.getFullYear()} год`;
  }

  const modes = el('div', 'cal-modes');
  [
    ['day', 'День'],
    ['week', 'Неделя'],
    ['month', 'Месяц'],
    ['year', 'Год'],
  ].forEach(([mKey, lbl]) => {
    const b = el('button', CalState.mode === mKey ? 'on' : '', lbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      CalState.mode = mKey;
      renderCalendar();
    });
    modes.appendChild(b);
  });

  const newBtn = el('button', 'btn-primary small nowrap', '+ Встреча');
  newBtn.type = 'button';
  newBtn.addEventListener('click', () => openSchedule(null, dayStr(CalState.cursor)));

  head.append(prev, todayBtn, next, title, modes, newBtn);
  root.appendChild(head);

  const visibleMeetings = App.meetings.filter((m) => m.status !== 'cancelled');
  const todayStr = dayStr(new Date());

  if (CalState.mode === 'day' || CalState.mode === 'week') {
    const days = [];
    if (CalState.mode === 'day') {
      days.push(new Date(CalState.cursor.getFullYear(), CalState.cursor.getMonth(), CalState.cursor.getDate()));
    } else {
      const ws = startOfWeek(CalState.cursor);
      for (let i = 0; i < 7; i++) {
        const d = new Date(ws);
        d.setDate(ws.getDate() + i);
        days.push(d);
      }
    }

    const headerRow = el('div', 'cal-row');
    headerRow.style.gridTemplateColumns = `56px repeat(${days.length}, 1fr)`;
    headerRow.appendChild(el('div'));
    days.forEach((d) => {
      const ds = dayStr(d);
      const cell = el('div', 'cal-dayname' + (ds === todayStr ? ' today' : ''));
      const wd = WEEKDAYS_SHORT[(d.getDay() + 6) % 7];
      cell.appendChild(document.createTextNode(wd + ' '));
      cell.appendChild(el('b', '', String(d.getDate())));
      headerRow.appendChild(cell);
    });
    root.appendChild(headerRow);

    const body = el('div', 'cal-body');
    const grid = el('div', 'cal-grid');
    grid.style.gridTemplateColumns = `56px repeat(${days.length}, 1fr)`;

    const hoursCol = el('div');
    for (let h = 0; h < 24; h++) {
      hoursCol.appendChild(el('div', 'cal-hour', `${pad2(h)}:00`));
    }
    grid.appendChild(hoursCol);

    const now = new Date();
    const nowPx = (now.getHours() * 60 + now.getMinutes()) * 0.8;

    days.forEach((d) => {
      const ds = dayStr(d);
      const col = el('div', 'cal-col');
      col.addEventListener('dblclick', () => openSchedule(null, ds));

      if (ds === todayStr) {
        const nowLine = el('div', 'cal-now');
        nowLine.style.top = nowPx + 'px';
        col.appendChild(nowLine);
      }

      const dayMeetings = visibleMeetings.filter((m) => dayStr(new Date(m.starts_at)) === ds);
      dayMeetings.forEach((m, idx) => {
        const st = new Date(m.starts_at);
        const startMin = st.getHours() * 60 + st.getMinutes();
        const top = startMin * 0.8;
        const height = Math.max(24, (m.duration_minutes || 30) * 0.8);
        const eff = meetingEffectiveStatus(m);

        const ev = el('div', `cal-ev ${eff === 'accepted' ? 'accepted' : 'pending'}`);
        ev.style.top = top + 'px';
        ev.style.height = height + 'px';
        ev.style.left = dayMeetings.length > 1 && idx % 2 === 1 ? '50%' : '4px';
        ev.style.right = dayMeetings.length > 1 && idx % 2 === 0 ? '50%' : '4px';

        ev.appendChild(el('strong', '', `${pad2(st.getHours())}:${pad2(st.getMinutes())} `));
        ev.appendChild(document.createTextNode(m.topic));
        ev.addEventListener('click', (e) => {
          e.stopPropagation();
          openMeetingDetails(m);
        });
        col.appendChild(ev);
      });

      grid.appendChild(col);
    });

    body.appendChild(grid);
    root.appendChild(body);
    body.scrollTop = 8 * 48;
    return;
  }

  if (CalState.mode === 'month') {
    const wdRow = el('div', 'mon-wd');
    WEEKDAYS_SHORT.forEach((w) => wdRow.appendChild(el('div', '', w)));
    root.appendChild(wdRow);

    const body = el('div', 'cal-body');
    const grid = el('div', 'mon-grid');

    const first = new Date(CalState.cursor.getFullYear(), CalState.cursor.getMonth(), 1);
    const start = startOfWeek(first);
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const ds = dayStr(d);
      const cell = el('div', 'mon-cell' + (d.getMonth() !== first.getMonth() ? ' dim' : '') + (ds === todayStr ? ' today' : ''));
      cell.appendChild(el('span', 'mon-num', String(d.getDate())));

      visibleMeetings
        .filter((m) => dayStr(new Date(m.starts_at)) === ds)
        .slice(0, 3)
        .forEach((m) => {
          const eff = meetingEffectiveStatus(m);
          const chip = el('div', `chip ${eff === 'accepted' ? 'accepted' : 'pending'}`, `${formatShortTime(m.starts_at)} ${m.topic}`);
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            openMeetingDetails(m);
          });
          cell.appendChild(chip);
        });

      cell.addEventListener('click', () => {
        CalState.cursor = d;
        CalState.mode = 'day';
        renderCalendar();
      });
      grid.appendChild(cell);
    }

    body.appendChild(grid);
    root.appendChild(body);
    return;
  }

  // Year mode
  const body = el('div', 'cal-body');
  const yGrid = el('div', 'year-grid');
  const year = CalState.cursor.getFullYear();

  for (let m = 0; m < 12; m++) {
    const card = el('div');
    const mTitle = el('div', 'ym-title', MONTHS_RU[m]);
    mTitle.addEventListener('click', () => {
      CalState.cursor = new Date(year, m, 1);
      CalState.mode = 'month';
      renderCalendar();
    });
    card.appendChild(mTitle);

    const mg = el('div', 'ym-grid');
    WEEKDAYS_SHORT.forEach((w) => mg.appendChild(el('div', 'muted-meta', w)));

    const first = new Date(year, m, 1);
    const lead = (first.getDay() + 6) % 7;
    for (let i = 0; i < lead; i++) mg.appendChild(el('div'));

    const daysInMonth = new Date(year, m + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, m, day);
      const ds = dayStr(d);
      const hasMeeting = visibleMeetings.some((mt) => dayStr(new Date(mt.starts_at)) === ds);
      const dNode = el('div', 'ym-day' + (hasMeeting ? ' busy' : '') + (ds === todayStr ? ' today' : ''), String(day));
      dNode.addEventListener('click', () => {
        CalState.cursor = d;
        CalState.mode = 'day';
        renderCalendar();
      });
      mg.appendChild(dNode);
    }
    card.appendChild(mg);
    yGrid.appendChild(card);
  }
  body.appendChild(yGrid);
  root.appendChild(body);
}

// ---------- События в реальном времени ----------
socket.on('meeting-event', ({ event, byUserId, meeting }) => {
  loadMeetings();
  if (App.me && Number(byUserId) === Number(App.me.id)) return;

  const labels = {
    created: 'Новое приглашение на встречу',
    accepted: 'Участник принял приглашение',
    declined: 'Участник отклонил приглашение',
    cancelled: 'Встреча отменена',
  };
  const title = labels[event] || 'Обновление встречи';
  const body = meeting ? `${meeting.topic} (${dateLabel(meeting.starts_at)})` : '';
  beep();
  toast(`${title}: ${body}`);
  notifyDesktop(title, body, () => {
    switchNav('meetings');
    openCalendar();
  });
});

App.onLogin.push(() => {
  loadMeetings();
});