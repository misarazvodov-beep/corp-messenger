// Календарь: День / Неделя / Месяц / Год (часть 1)

const zoomCss = document.createElement('style');
zoomCss.textContent =
  '.cal-head{flex-wrap:wrap}' +
  '.cal-modes{display:flex;border:1px solid #dadce0;border-radius:18px;overflow:hidden}' +
  '.cal-modes button{width:auto;background:#fff;color:#3c4043;border-radius:0;padding:6px 12px;font-size:13px}' +
  '.cal-modes button.on{background:#e8f0fe;color:#1a73e8;font-weight:bold}' +
  '.mon-wd,.mon-grid{display:grid;grid-template-columns:repeat(7,1fr)}' +
  '.mon-wd div{text-align:center;padding:6px 0;font-size:12px;color:#70757a;border-bottom:1px solid #e6e9ed}' +
  '.mon-cell{min-height:92px;border-right:1px solid #e6e9ed;border-bottom:1px solid #e6e9ed;padding:2px 3px;cursor:pointer;overflow:hidden}' +
  '.mon-cell.dim{background:#fafbfc;color:#a0a7b0}' +
  '.mon-num{display:inline-block;min-width:22px;height:22px;line-height:22px;text-align:center;font-size:12px;border-radius:11px;margin:2px 0}' +
  '.mon-cell.today .mon-num{background:#1a73e8;color:#fff}' +
  '.chip{font-size:11px;border-radius:4px;padding:1px 4px;margin:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid}' +
  '.chip.accepted{background:#d9f4dd;border-color:#1a9c4b}.chip.pending{background:#fff1cc;border-color:#e8a317}' +
  '.chip-more{font-size:11px;color:#70757a;padding-left:4px}' +
  '@media (max-width:700px){.mon-cell{min-height:70px}.chip{font-size:10px}.cal-modes button{padding:5px 8px;font-size:12px}}';
document.head.appendChild(zoomCss);

let calMode = window.innerWidth < 700 ? 'day' : 'week';
calDays = function () {
  return calMode === 'day' ? 1 : 7;
};

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function goDay(d) {
  calStart = new Date(d);
  calMode = 'day';
  renderCalendar();
}

function addModes(head) {
  const box = document.createElement('div');
  box.className = 'cal-modes';
  [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']].forEach(([key, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (calMode === key) b.className = 'on';
    b.addEventListener('click', () => {
      calMode = key;
      renderCalendar();
    });
    box.appendChild(b);
  });
  head.appendChild(box);
}

function modeHead(title, step) {
  const head = document.createElement('div');
  head.className = 'cal-head';
  const mk = (text, fn, cls) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.className = cls || 'secondary small';
    b.addEventListener('click', fn);
    return b;
  };
  const t = document.createElement('div');
  t.className = 'cal-title';
  t.textContent = title;
  head.append(
    mk('Назад', () => closeCalendar(true), 'secondary small back'),
    mk('\u2039', () => step(-1)),
    mk('\u203A', () => step(1)),
    mk('Сегодня', () => {
      calStart = new Date();
      renderCalendar();
    }),
    t
  );
  addModes(head);
  return head;
}

function renderMonth() {
  const first = new Date(calStart.getFullYear(), calStart.getMonth(), 1);
  const title = cap(first.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }));
  const head = modeHead(title, (n) => {
    calStart = new Date(first.getFullYear(), first.getMonth() + n, 1);
    renderCalendar();
  });

  const wd = document.createElement('div');
  wd.className = 'mon-wd';
  ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].forEach((x) => {
    const d = document.createElement('div');
    d.textContent = x;
    wd.appendChild(d);
  });

  const offset = (first.getDay() + 6) % 7;
  const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((offset + total) / 7);
  const today = startOfDay(new Date()).getTime();
  const grid = document.createElement('div');
  grid.className = 'mon-grid';

  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), 1 - offset + i);
    const cell = document.createElement('div');
    cell.className =
      'mon-cell' + (d.getMonth() !== first.getMonth() ? ' dim' : '') + (d.getTime() === today ? ' today' : '');
    const num = document.createElement('span');
    num.className = 'mon-num';
    num.textContent = d.getDate();
    cell.appendChild(num);

    const list = calEvents(d).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    list.slice(0, 3).forEach((m) => {
      const c = document.createElement('div');
      c.className = 'chip ' + eventKind(m);
      const t = new Date(m.starts_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      c.textContent = t + ' ' + m.topic;
      c.title = m.topic;
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        openDetails(m);
      });
      cell.appendChild(c);
    });
    if (list.length > 3) {
      const more = document.createElement('div');
      more.className = 'chip-more';
      more.textContent = 'ещё ' + (list.length - 3);
      cell.appendChild(more);
    }
    cell.addEventListener('click', () => goDay(d));
    grid.appendChild(cell);
  }

  const body = document.createElement('div');
  body.className = 'cal-body';
  body.append(wd, grid);
  calEl.innerHTML = '';
  calEl.append(head, body);
}

// Календарь: год и общий переключатель (часть 2)

const yearCss = document.createElement('style');
yearCss.textContent =
  '.year-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px;padding:16px}' +
  '.ym-title{font-weight:bold;color:#1a73e8;cursor:pointer;margin-bottom:4px}' +
  '.ym-grid{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:12px}' +
  '.ym-grid .wd{color:#70757a;padding:2px 0}' +
  '.ym-day{margin:1px auto;width:24px;height:24px;line-height:24px;border-radius:12px;cursor:pointer}' +
  '.ym-day:hover{background:#f1f3f4}' +
  '.ym-day.busy{background:#d9f4dd;font-weight:bold}' +
  '.ym-day.today{background:#1a73e8;color:#fff}';
document.head.appendChild(yearCss);

function renderYear() {
  const y = calStart.getFullYear();
  const head = modeHead(String(y), (n) => {
    calStart = new Date(y + n, 0, 1);
    renderCalendar();
  });

  const busy = new Set();
  meetings.forEach((m) => {
    if (m.status !== 'cancelled' && ['accepted', 'pending'].includes(eventKind(m))) {
      busy.add(dayStr(new Date(m.starts_at)));
    }
  });
  const today = dayStr(new Date());
  const wrap = document.createElement('div');
  wrap.className = 'year-grid';

  for (let mo = 0; mo < 12; mo++) {
    const first = new Date(y, mo, 1);
    const box = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'ym-title';
    title.textContent = cap(first.toLocaleDateString('ru-RU', { month: 'long' }));
    title.addEventListener('click', () => {
      calStart = first;
      calMode = 'month';
      renderCalendar();
    });

    const grid = document.createElement('div');
    grid.className = 'ym-grid';
    ['п', 'в', 'с', 'ч', 'п', 'с', 'в'].forEach((x) => {
      const d = document.createElement('div');
      d.className = 'wd';
      d.textContent = x;
      grid.appendChild(d);
    });

    const offset = (first.getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) grid.appendChild(document.createElement('div'));
    const count = new Date(y, mo + 1, 0).getDate();
    for (let d = 1; d <= count; d++) {
      const date = new Date(y, mo, d);
      const key = dayStr(date);
      const c = document.createElement('div');
      c.className = 'ym-day' + (busy.has(key) ? ' busy' : '') + (key === today ? ' today' : '');
      c.textContent = d;
      c.addEventListener('click', () => goDay(date));
      grid.appendChild(c);
    }
    box.append(title, grid);
    wrap.appendChild(box);
  }

  const body = document.createElement('div');
  body.className = 'cal-body';
  body.appendChild(wrap);
  calEl.innerHTML = '';
  calEl.append(head, body);
}

// Общая отрисовка: день и неделя рисует старый код, месяц и год новый
const renderTime = renderCalendar;
renderCalendar = function () {
  if (!me) return;
  if (calMode === 'month') return renderMonth();
  if (calMode === 'year') return renderYear();
  renderTime();
  addModes(calEl.querySelector('.cal-head'));
};

if (calEl.classList.contains('open')) renderCalendar();