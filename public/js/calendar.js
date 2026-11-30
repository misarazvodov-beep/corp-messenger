// Календарь встреч: недельный вид (часть 1)

const calStyle = document.createElement('style');
calStyle.textContent =
  '.cal{display:none;flex:1;min-width:0;flex-direction:column;background:#fff}' +
  '.cal.open{display:flex}' +
  '.cal-head{display:flex;align-items:center;gap:8px;padding:10px 16px;border-bottom:1px solid #e6e9ed}' +
  '.cal-head button{width:auto;padding:6px 12px}' +
  '.cal-title{font-weight:bold;flex:1}' +
  '.cal-row{display:grid;border-bottom:1px solid #e6e9ed}' +
  '.cal-dayname{text-align:center;padding:6px 0;font-size:13px;color:#8a949e}' +
  '.cal-dayname.today b{background:#3390ec;color:#fff;border-radius:12px;padding:2px 8px}' +
  '.cal-body{flex:1;overflow-y:auto}' +
  '.cal-grid{display:grid;height:1152px}' +
  '.cal-hour{height:48px;font-size:11px;color:#8a949e;text-align:right;padding-right:6px;box-sizing:border-box}' +
  '.cal-col{position:relative;border-left:1px solid #e6e9ed;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 47px,#eef1f6 47px,#eef1f6 48px)}' +
  '.cal-ev{position:absolute;border-radius:6px;padding:2px 6px;font-size:12px;overflow:hidden;cursor:pointer;box-sizing:border-box;border-left:3px solid;line-height:1.25}' +
  '.cal-ev.accepted{background:#d9f4dd;border-color:#1a9c4b}' +
  '.cal-ev.pending{background:#fff1cc;border-color:#e8a317}' +
  '.cal-now{position:absolute;left:0;right:0;height:2px;background:#d12c2c;z-index:2}';
document.head.appendChild(calStyle);

let calStart = new Date();
let calScroll = 7 * 48;
const calEl = document.createElement('div');
calEl.className = 'cal';
$('chat-main').appendChild(calEl);

function calDays() {
  return window.innerWidth < 700 ? 1 : 7;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function alignStart() {
  calStart = startOfDay(calStart);
  if (calDays() === 7) calStart.setDate(calStart.getDate() - ((calStart.getDay() + 6) % 7));
}

function eventKind(m) {
  if (m.organizer_id === me.id) {
    return m.guests.some((g) => g.status === 'accepted') ? 'accepted' : 'pending';
  }
  const g = myGuest(m);
  return g ? g.status : null;
}

function calEvents(day) {
  const next = new Date(day);
  next.setDate(day.getDate() + 1);
  return meetings.filter((m) => {
    const t = new Date(m.starts_at);
    return (
      m.status !== 'cancelled' &&
      ['accepted', 'pending'].includes(eventKind(m)) &&
      t >= day &&
      t < next
    );
  });
}

// Раскладываем пересекающиеся встречи в колонки рядом друг с другом
function layout(list) {
  list.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const ends = [];
  list.forEach((m) => {
    const s = new Date(m.starts_at).getTime();
    let lane = ends.findIndex((e) => e <= s);
    if (lane < 0) {
      lane = ends.length;
      ends.push(0);
    }
    ends[lane] = s + (m.duration_minutes || 60) * 60000;
    m.lane = lane;
  });
  return Math.max(ends.length, 1);
}

function eventEl(m, lanes) {
  const d = new Date(m.starts_at);
  const el = document.createElement('div');
  el.className = 'cal-ev ' + eventKind(m);
  el.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60) * 48 + 'px';
  el.style.height = Math.max(((m.duration_minutes || 60) / 60) * 48 - 2, 22) + 'px';
  el.style.left = (m.lane * 100) / lanes + '%';
  el.style.width = 100 / lanes + '%';

  const who =
    m.organizer_id === me.id ? m.guests.map((g) => g.name).join(', ') : m.organizer_name;
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  const top = document.createElement('div');
  top.style.fontWeight = 'bold';
  top.textContent = m.topic;
  const sub = document.createElement('div');
  sub.textContent = time + ' - ' + endTime(m) + ', ' + who;
  el.appendChild(top);
  el.appendChild(sub);
  el.title = m.topic + ': ' + time + ' - ' + endTime(m) + ', ' + who;
  el.addEventListener('click', () => openDetails(m));
  return el;
}

function renderCalendar() {
  if (!me) return;
  alignStart();
  const n = calDays();
  calEl.innerHTML = '';
  const fmt = (d, o) => d.toLocaleDateString('ru-RU', o);
  const mk = (text, fn, cls) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.className = cls || 'secondary small';
    b.addEventListener('click', fn);
    return b;
  };

  const endDay = new Date(calStart);
  endDay.setDate(calStart.getDate() + n - 1);
  const title = document.createElement('div');
  title.className = 'cal-title';
  title.textContent =
    n === 1
      ? fmt(calStart, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : fmt(calStart, { day: 'numeric', month: 'long' }) + ' - ' +
        fmt(endDay, { day: 'numeric', month: 'long', year: 'numeric' });

  const head = document.createElement('div');
  head.className = 'cal-head';
  head.append(
    mk('Назад', () => closeCalendar(true), 'secondary small back'),
    mk('‹', () => moveCal(-n)),
    mk('›', () => moveCal(n)),
    mk('Сегодня', () => {
      calStart = new Date();
      renderCalendar();
    }),
    title
  );

  const cols = '52px repeat(' + n + ',1fr)';
  const names = document.createElement('div');
  names.className = 'cal-row';
  names.style.gridTemplateColumns = cols;
  names.appendChild(document.createElement('div'));

  const today = startOfDay(new Date()).getTime();
  const days = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(calStart);
    d.setDate(calStart.getDate() + i);
    days.push(d);
    const c = document.createElement('div');
    c.className = 'cal-dayname' + (d.getTime() === today ? ' today' : '');
    c.appendChild(document.createTextNode(fmt(d, { weekday: 'short' }) + ' '));
    const num = document.createElement('b');
    num.textContent = d.getDate();
    c.appendChild(num);
    names.appendChild(c);
  }

  const grid = document.createElement('div');
  grid.className = 'cal-grid';
  grid.style.gridTemplateColumns = cols;
  const hours = document.createElement('div');
  for (let h = 0; h < 24; h++) {
    const c = document.createElement('div');
    c.className = 'cal-hour';
    c.textContent = h > 0 ? String(h).padStart(2, '0') + ':00' : '';
    hours.appendChild(c);
  }
  grid.appendChild(hours);

  days.forEach((d) => {
    const col = document.createElement('div');
    col.className = 'cal-col';
    const list = calEvents(d);
    const lanes = layout(list);
    list.forEach((m) => col.appendChild(eventEl(m, lanes)));
    if (d.getTime() === today) {
      const now = new Date();
      const line = document.createElement('div');
      line.className = 'cal-now';
      line.style.top = ((now.getHours() * 60 + now.getMinutes()) / 60) * 48 + 'px';
      col.appendChild(line);
    }
    grid.appendChild(col);
  });

  const body = document.createElement('div');
  body.className = 'cal-body';
  body.appendChild(grid);
  body.addEventListener('scroll', () => {
    calScroll = body.scrollTop;
  });
  calEl.append(head, names, body);
  body.scrollTop = calScroll;
}


// Календарь встреч: открытие, закрытие, обновление (часть 2)

function moveCal(days) {
  calStart.setDate(calStart.getDate() + days);
  renderCalendar();
}

function openCalendar() {
  calStart = new Date();
  calScroll = 7 * 48;
  $('chat-empty').classList.add('hidden');
  $('chat-room').classList.add('hidden');
  calEl.classList.add('open');
  $('chat-app').classList.add('show-chat');
  renderCalendar();
}

function closeCalendar(backToList) {
  calEl.classList.remove('open');
  if (backToList) $('chat-app').classList.remove('show-chat');
  if (currentRoomId) $('chat-room').classList.remove('hidden');
  else $('chat-empty').classList.remove('hidden');
}

// Кнопка "Календарь" над списком встреч
const calBtn = document.createElement('button');
calBtn.className = 'secondary new-meet hidden';
calBtn.textContent = '\u{1F4C5} Календарь';
calBtn.addEventListener('click', openCalendar);
newBtn.insertAdjacentElement('afterend', calBtn);

const showTabCal = showTab;
showTab = function (name) {
  showTabCal(name);
  calBtn.classList.toggle('hidden', name !== 'meetings');
};

// Открыли чат: календарь закрываем
const openRoomCal = openRoom;
openRoom = async function (id, title) {
  closeCalendar(false);
  await openRoomCal(id, title);
};

// Встречи обновились: перерисовываем календарь, если он открыт
const renderMeetingsCal = renderMeetings;
renderMeetings = function () {
  renderMeetingsCal();
  if (calEl.classList.contains('open')) renderCalendar();
};

window.addEventListener('resize', () => {
  if (calEl.classList.contains('open')) renderCalendar();
});

// Выход из аккаунта: закрываем календарь
const logoutCal = logout;
logout = function () {
  closeCalendar(false);
  logoutCal();
};