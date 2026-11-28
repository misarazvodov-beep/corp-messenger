// Вкладки "Чаты / Встречи" и список встреч

let meetings = [];

const sidebar = $('sidebar');
const sidebarTop = sidebar.querySelector('.sidebar-top');

// Всё, что было в левой панели, переносим во вкладку "Чаты"
const tabChats = document.createElement('div');
Array.from(sidebar.children).forEach((el) => {
  if (el !== sidebarTop) tabChats.appendChild(el);
});
const tabMeetings = document.createElement('div');
tabMeetings.className = 'hidden';

const tabs = document.createElement('div');
tabs.className = 'tabs';
const btnChats = document.createElement('button');
btnChats.className = 'tab active';
btnChats.textContent = 'Чаты';
const btnMeetings = document.createElement('button');
btnMeetings.className = 'tab';
btnMeetings.textContent = 'Встречи';
const meetingsBadge = document.createElement('span');
meetingsBadge.className = 'badge hidden';
btnMeetings.appendChild(meetingsBadge);
tabs.appendChild(btnChats);
tabs.appendChild(btnMeetings);

sidebar.appendChild(tabs);
sidebar.appendChild(tabChats);
sidebar.appendChild(tabMeetings);

function showTab(name) {
  tabChats.classList.toggle('hidden', name !== 'chats');
  tabMeetings.classList.toggle('hidden', name !== 'meetings');
  btnChats.classList.toggle('active', name === 'chats');
  btnMeetings.classList.toggle('active', name === 'meetings');
}
btnChats.addEventListener('click', () => showTab('chats'));
btnMeetings.addEventListener('click', () => showTab('meetings'));

const meetStyle = document.createElement('style');
meetStyle.textContent =
  '.tabs{display:flex;border-bottom:1px solid #e6e9ed}' +
  'button.tab{width:auto;flex:1;background:#fff;color:#8a949e;border-radius:0;border-bottom:2px solid transparent}' +
  'button.tab.active{color:#3390ec;border-bottom-color:#3390ec}' +
  '.tab .badge{display:inline-flex;margin-left:6px;vertical-align:middle}' +
  '.meeting{padding:10px 16px;border-bottom:1px solid #e6e9ed}' +
  '.meeting-topic{font-weight:bold}' +
  '.meeting-info{font-size:13px;color:#8a949e;margin-top:2px}' +
  '.meeting-status{font-size:12px;font-weight:bold}' +
  '.st-pending{color:#e8a317}.st-accepted{color:#1a9c4b}.st-declined,.st-cancelled{color:#d12c2c}';
document.head.appendChild(meetStyle);

const STATUS = { pending: 'Ждёт ответа', accepted: 'Принята', declined: 'Отклонена', cancelled: 'Отменена' };

function dateLabel(iso) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return day.charAt(0).toUpperCase() + day.slice(1) + ', ' + time;
}

function meetingCard(m) {
  const mine = m.organizer_id === me.id;
  const card = document.createElement('li');
  card.className = 'meeting';

  const topic = document.createElement('div');
  topic.className = 'meeting-topic';
  topic.textContent = m.topic;

  const when = document.createElement('div');
  when.className = 'meeting-info';
  when.textContent = dateLabel(m.starts_at);

  const who = document.createElement('div');
  who.className = 'meeting-info';
  who.textContent = (mine ? 'Вы пригласили: ' + m.guest_name : 'Приглашает: ' + m.organizer_name);

  const status = document.createElement('div');
  status.className = 'meeting-status st-' + m.status;
  status.textContent = !mine && m.status === 'pending' ? 'Ждёт вашего ответа' : STATUS[m.status];

  [topic, when, who, status].forEach((el) => card.appendChild(el));
  return card;
}

function addSection(title, list) {
  if (!list.length) return;
  const h = document.createElement('h3');
  h.textContent = title;
  const ul = document.createElement('ul');
  ul.className = 'list';
  list.forEach((m) => ul.appendChild(meetingCard(m)));
  tabMeetings.appendChild(h);
  tabMeetings.appendChild(ul);
}

function renderMeetings() {
  tabMeetings.innerHTML = '';
  if (!me) return;

  const now = new Date();
  const upcoming = meetings.filter(
    (m) => new Date(m.starts_at) >= now && ['pending', 'accepted'].includes(m.status)
  );
  const waiting = upcoming.filter((m) => m.status === 'pending' && m.guest_id === me.id);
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
}

async function loadMeetings() {
  const result = await api('GET', '/api/meetings');
  if (result.ok) {
    meetings = result.data;
    renderMeetings();
  }
}

const showAppBefore = showApp;
showApp = function (user) {
  showAppBefore(user);
  loadMeetings();
};

const logoutBefore = logout;
logout = function () {
  logoutBefore();
  meetings = [];
  renderMeetings();
  showTab('chats');
};

// Новое событие по встрече: обновляем список и сообщаем
socket.on('meeting-event', ({ event, byUserId, meeting }) => {
  loadMeetings();
  if (!me || byUserId === me.id) return;

  const by = meeting.organizer_id === byUserId ? meeting.organizer_name : meeting.guest_name;
  const texts = {
    created: by + ' приглашает на встречу: ',
    accepted: by + ' принял(а) встречу: ',
    declined: by + ' отклонил(а) встречу: ',
    cancelled: by + ' отменил(а) встречу: ',
  };

  beep();
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Встречи', {
      body: (texts[event] || '') + meeting.topic + ' (' + dateLabel(meeting.starts_at) + ')',
    });
  }
});

if (me) loadMeetings();