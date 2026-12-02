const socket = io({ autoConnect: false });
const $ = (id) => document.getElementById(id);

const App = {
  me: null,
  users: [],
  rooms: [],
  chatFolders: [],
  meetings: [],
  tasks: [],
  boards: [],
  currentBoardId: 1,
  approvals: [],
  currentRoomId: null,
  activeNav: 'chats',
  activeView: 'empty',
  chatFilter: 'all',
  meetingFilter: 'upcoming',
  taskScope: 'all',
  approvalScope: 'all',
  onLogin: [],
  onLogout: [],
  onRoomsLoaded: [],
  onUsersLoaded: [],
  onOpenRoom: [],
  onMeetingsLoaded: [],
  onTasksLoaded: [],
  onApprovalsLoaded: [],
};

const BASE_TITLE = document.title;
const AVATAR_COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#d97706', '#059669', '#4f46e5'];

const PRESENCE_LABELS = {
  available: 'Доступен',
  on_call: 'Занят · на звонке',
  meeting: 'На встрече',
  busy: 'Занят',
  dnd: 'Не беспокоить',
  away: 'Отошёл',
  vacation: 'В отпуске',
  off_work: 'Не на рабочем месте',
};

const DEPARTMENTS = [
  'HR',
  'QA',
  'Разработка',
  'Бухгалтерия',
  'Финансовый отдел',
  'Отдел продаж',
  'Маркетинговый отдел',
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function setMsg(id, text, isError) {
  const node = $(id);
  if (!node) return;
  node.textContent = text || '';
  node.className = 'form-feedback ' + (text ? (isError ? 'error' : 'ok') : '');
}

function toast(message, type) {
  const container = $('toast-container');
  const item = el('div', 'toast' + (type ? ' ' + type : ''), message);
  container.appendChild(item);
  setTimeout(() => {
    item.style.opacity = '0';
    setTimeout(() => item.remove(), 200);
  }, 3600);
}

function confirmModal(title, text, yesLabel) {
  return new Promise((resolve) => {
    $('confirm-title').textContent = title || 'Подтверждение';
    $('confirm-text').textContent = text || '';
    $('confirm-yes').textContent = yesLabel || 'Подтвердить';
    $('confirm-modal').classList.remove('hidden');

    const cleanup = (val) => {
      $('confirm-modal').classList.add('hidden');
      $('confirm-yes').removeEventListener('click', onYes);
      $('confirm-no').removeEventListener('click', onNo);
      resolve(val);
    };
    const onYes = () => cleanup(true);
    const onNo = () => cleanup(false);

    $('confirm-yes').addEventListener('click', onYes);
    $('confirm-no').addEventListener('click', onNo);
  });
}

function openLightbox(src) {
  $('lightbox-img').src = src;
  $('lightbox-download').href = src;
  $('lightbox-modal').classList.remove('hidden');
}

$('lightbox-close').addEventListener('click', () => $('lightbox-modal').classList.add('hidden'));
$('lightbox-modal').addEventListener('click', (e) => {
  if (e.target === $('lightbox-modal')) $('lightbox-modal').classList.add('hidden');
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
});

async function api(method, url, data) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('token');
  if (token) headers.Authorization = 'Bearer ' + token;

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 && token && typeof logout === 'function') {
      logout();
    }
    return { ok: response.ok, status: response.status, data: result };
  } catch (err) {
    return { ok: false, status: 0, data: { error: 'Сервер недоступен' } };
  }
}

// ---------- Тема оформления ----------
function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('theme', dark ? 'dark' : 'light');
}

applyTheme(localStorage.getItem('theme') === 'dark');

$('btn-theme-toggle').addEventListener('click', () => {
  applyTheme(!document.documentElement.classList.contains('dark'));
});

// ---------- Время и статусы ----------
function pad2(n) {
  return String(n).padStart(2, '0');
}

function dayStr(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function dateLabel(iso) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return day.charAt(0).toUpperCase() + day.slice(1) + ', ' + time;
}

function formatShortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function formatPresence(u) {
  if (!u) return { text: 'не в сети', online: false, dotClass: '' };
  if (u.presence_status === 'on_call') {
    return { text: 'Занят · на звонке', online: true, dotClass: 'st-on_call', onCall: true };
  }
  if (u.presence_status === 'vacation') {
    return { text: u.status_text || PRESENCE_LABELS.vacation, online: Boolean(u.is_online), dotClass: 'st-vacation', onCall: false, showDotAlways: true };
  }
  if (u.presence_status === 'off_work') {
    return { text: u.status_text || PRESENCE_LABELS.off_work, online: false, dotClass: 'st-off_work', onCall: false, showDotAlways: true };
  }
  if (u.is_online) {
    const st = u.presence_status || 'available';
    const label = u.status_text || PRESENCE_LABELS[st] || 'в сети';
    return { text: label, online: true, dotClass: 'st-' + st, onCall: false };
  }
  if (u.presence_status === 'away' && u.status_text && /отпуск|командир|отгул/i.test(u.status_text)) {
    return { text: u.status_text, online: false, dotClass: 'st-away', onCall: false, showDotAlways: true };
  }
  if (!u.last_seen) return { text: 'не в сети', online: false, dotClass: '' };
  const d = new Date(u.last_seen);
  const now = new Date();
  const time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYesterday = new Date(startToday);
  startYesterday.setDate(startToday.getDate() - 1);
  if (d >= startToday) return { text: 'был(а) в ' + time, online: false, dotClass: '' };
  if (d >= startYesterday) return { text: 'был(а) вчера в ' + time, online: false, dotClass: '' };
  return { text: 'был(а) ' + d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }), online: false, dotClass: '' };
}

function createAvatar(userOrName, sizeClass, showDot) {
  const isObj = typeof userOrName === 'object' && userOrName !== null;
  const name = (isObj ? userOrName.name : userOrName) || '?';
  const avatarUrl = isObj ? userOrName.avatar_url : null;
  const isOnline = isObj ? Boolean(userOrName.is_online) : false;
  const presenceStatus = isObj ? (userOrName.presence_status || 'available') : 'available';

  const av = el('div', 'avatar' + (sizeClass ? ' ' + sizeClass : ''));
  let sum = 0;
  for (const ch of name) sum += ch.charCodeAt(0);
  av.style.background = AVATAR_COLORS[sum % AVATAR_COLORS.length];

  if (avatarUrl) {
    av.style.background = 'url(' + avatarUrl + ') center/cover';
  } else {
    const parts = name.trim().split(/\s+/);
    const initials = parts.length >= 2 ? (parts[0][0] + parts[1][0]) : (name[0] || '?');
    av.textContent = initials.toUpperCase();
  }

  const persistentStatusDot = presenceStatus === 'vacation' || presenceStatus === 'off_work';
  if (showDot && (isOnline || persistentStatusDot)) {
    const dot = el('span', 'online-dot st-' + presenceStatus);
    av.appendChild(dot);
  }
  return av;
}

// ---------- Безопасное форматирование текста (DOM-ноды, без innerHTML) ----------
function renderRichText(container, text) {
  container.textContent = '';
  if (!text) return;

  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s<]+|@[А-Яа-яЁёA-Za-z0-9_.-]+)/g;
  let lastIdx = 0;
  let match;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const tok = match[0];
    if (tok.startsWith('`') && tok.endsWith('`')) {
      container.appendChild(el('code', '', tok.slice(1, -1)));
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      container.appendChild(el('strong', '', tok.slice(2, -2)));
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      container.appendChild(el('em', '', tok.slice(1, -1)));
    } else if (tok.startsWith('http://') || tok.startsWith('https://')) {
      const a = el('a', '', tok);
      a.href = tok;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      container.appendChild(a);
    } else if (tok.startsWith('@') && tok.length > 1) {
      container.appendChild(el('span', 'mention-tag', tok));
    } else {
      container.appendChild(document.createTextNode(tok));
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

// ---------- Звук и уведомления ----------
document.addEventListener(
  'click',
  () => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  },
  { once: true }
);

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch (e) {}
}

function notifyDesktop(title, body, onClick) {
  if ('Notification' in window && Notification.permission === 'granted') {
    const n = new Notification(title, { body });
    n.onclick = () => {
      window.focus();
      if (onClick) onClick();
      n.close();
    };
  }
}

// ---------- Навигация и экраны ----------
function showMainView(view) {
  App.activeView = view;
  $('chat-empty').classList.toggle('hidden', view !== 'empty');
  $('chat-room').classList.toggle('hidden', view !== 'room');
  $('calendar-view').classList.toggle('hidden', view !== 'calendar');
  $('tasks-view').classList.toggle('hidden', view !== 'tasks');
  $('approvals-view').classList.toggle('hidden', view !== 'approvals');
  if (view !== 'room') {
    $('room-drawer').classList.add('hidden');
    if (typeof closeThread === 'function') closeThread();
  }
}

function switchNav(nav) {
  App.activeNav = nav;
  document.querySelectorAll('.rail-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === nav);
  });
  $('pane-chats').classList.toggle('hidden', nav !== 'chats');
  $('pane-directory').classList.toggle('hidden', nav !== 'directory');
  $('pane-meetings').classList.toggle('hidden', nav !== 'meetings');
  $('pane-tasks').classList.toggle('hidden', nav !== 'tasks');
  $('pane-approvals').classList.toggle('hidden', nav !== 'approvals');

  if (nav === 'tasks') {
    showMainView('tasks');
    $('chat-app').classList.add('show-chat');
  } else if (nav === 'approvals') {
    showMainView('approvals');
    $('chat-app').classList.add('show-chat');
    if (typeof renderApprovalsBoard === 'function') renderApprovalsBoard();
  } else if (nav === 'meetings' && App.activeView !== 'calendar') {
    if (typeof openCalendar === 'function') openCalendar();
  } else if (nav === 'chats' || nav === 'directory') {
    if (App.activeView === 'tasks' || App.activeView === 'calendar' || App.activeView === 'approvals') {
      showMainView(App.currentRoomId ? 'room' : 'empty');
    }
  }
}

document.querySelectorAll('.rail-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchNav(btn.dataset.nav));
});

$('empty-open-tasks').addEventListener('click', () => switchNav('tasks'));
$('empty-open-calendar').addEventListener('click', () => {
  switchNav('meetings');
  if (typeof openCalendar === 'function') openCalendar();
});
$('empty-new-group').addEventListener('click', () => $('btn-new-group').click());
