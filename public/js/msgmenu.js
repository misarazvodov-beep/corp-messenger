// Действия над сообщениями: меню, ответ, копирование (часть 1)

const actStyle = document.createElement('style');
actStyle.textContent =
  '.msg{-webkit-touch-callout:none}' +
  '.msg.flash{outline:2px solid #3390ec}' +
  '.msg-fwd{font-size:12px;color:#3390ec;font-style:italic;margin-bottom:2px}' +
  '.msg-quote{border-left:3px solid #3390ec;background:rgba(51,144,236,.1);border-radius:4px;padding:2px 8px;margin-bottom:4px;font-size:13px;cursor:pointer}' +
  '.msg-quote b{display:block;color:#3390ec}' +
  '.msg-quote span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.msg-menu{position:fixed;z-index:20;background:#fff;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.25);overflow:hidden;min-width:190px}' +
  '.msg-menu button{display:block;width:100%;background:#fff;color:#1c1c1e;text-align:left;border-radius:0;padding:10px 16px;font-size:15px}' +
  '.msg-menu button:hover{background:#f4f6f8}.msg-menu button.danger{color:#d12c2c}' +
  '.reply-bar{display:flex;align-items:center;gap:10px;padding:6px 14px;background:#fff;border-top:1px solid #e6e9ed;font-size:13px}' +
  '.reply-bar .reply-text{flex:1;min-width:0;border-left:3px solid #3390ec;padding-left:8px}' +
  '.reply-bar b{display:block;color:#3390ec}' +
  '.reply-bar span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.reply-bar button{width:auto;background:none;color:#8a949e;font-size:20px;padding:0 6px}';
document.head.appendChild(actStyle);

// Сообщение: запоминаем данные, добавляем цитату, "переслано" и "изменено"
const addMessageBase = addMessage;
addMessage = function (m) {
  addMessageBase(m);
  const box = messagesEl.lastElementChild;
  if (!box) return;
  box.dataset.id = m.id;
  box._m = m;

  const author = box.querySelector('.msg-author');
  const anchor = author ? author.nextSibling : box.firstChild;

  if (m.forwarded_from) {
    const f = document.createElement('div');
    f.className = 'msg-fwd';
    f.textContent = 'Переслано от ' + m.forwarded_from;
    box.insertBefore(f, anchor);
  }

  if (m.reply_to_id && m.reply_text) {
    const q = document.createElement('div');
    q.className = 'msg-quote';
    const who = document.createElement('b');
    who.textContent = m.reply_author || '';
    const t = document.createElement('span');
    t.textContent = m.reply_text;
    q.append(who, t);
    q.addEventListener('click', (e) => {
      e.stopPropagation();
      jumpTo(m.reply_to_id);
    });
    box.insertBefore(q, anchor);
  }

  if (m.edited_at) {
    const tm = box.querySelector('.msg-time');
    if (tm) tm.textContent = 'изменено ' + tm.textContent;
  }
};

// Прокрутка к сообщению
function jumpTo(id) {
  const el = messagesEl.querySelector('[data-id="' + id + '"]');
  if (!el) return alert('Сообщение не найдено в загруженной истории');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1500);
}

// Меню сообщения
const msgMenu = document.createElement('div');
msgMenu.className = 'msg-menu hidden';
document.body.appendChild(msgMenu);

const msgHandlers = {};
let menuOpenedAt = 0;

function menuItems(m) {
  const own = me && m.user_id === me.id;
  const room = rooms.find((r) => r.id === currentRoomId) || {};
  const pinned = room.pinned_message_id === m.id;
  const items = [['reply', 'Ответить']];
  if (m.text) items.push(['copy', 'Копировать']);
  if (own && m.text) items.push(['edit', 'Изменить']);
  items.push([pinned ? 'unpin' : 'pin', pinned ? 'Открепить' : 'Закрепить']);
  items.push(['forward', 'Переслать']);
  if (own) items.push(['delete', 'Удалить', true]);
  items.push(['select', 'Выбрать']);
  return items;
}

function hideMenu() {
  msgMenu.classList.add('hidden');
}

function showMenu(box, x, y) {
  const m = box._m;
  msgMenu.innerHTML = '';
  menuItems(m).forEach(([name, label, danger]) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (danger) b.className = 'danger';
    b.addEventListener('click', () => {
      hideMenu();
      if (msgHandlers[name]) msgHandlers[name](m, box);
      else alert('Эта функция появится на следующем шаге');
    });
    msgMenu.appendChild(b);
  });
  menuOpenedAt = Date.now();
  msgMenu.classList.remove('hidden');
  msgMenu.style.left = Math.max(Math.min(x, window.innerWidth - 210), 8) + 'px';
  msgMenu.style.top = Math.max(Math.min(y, window.innerHeight - msgMenu.offsetHeight - 10), 8) + 'px';
}

// Действия над сообщениями: открытие меню, ответ, копирование (часть 2)

// Правая кнопка мыши на сообщении
messagesEl.addEventListener('contextmenu', (e) => {
  const box = e.target.closest('.msg');
  if (!box || !box._m) return;
  e.preventDefault();
  showMenu(box, e.clientX, e.clientY);
});

// Долгое нажатие на телефоне
let pressTimer = null;
messagesEl.addEventListener('touchstart', (e) => {
  const box = e.target.closest('.msg');
  if (!box || !box._m) return;
  const t = e.touches[0];
  pressTimer = setTimeout(() => showMenu(box, t.clientX, t.clientY), 450);
});
['touchend', 'touchmove', 'touchcancel'].forEach((ev) => {
  messagesEl.addEventListener(ev, () => clearTimeout(pressTimer));
});

// Нажали в другом месте: меню закрывается
document.addEventListener('click', () => {
  if (Date.now() - menuOpenedAt > 300) hideMenu();
});
messagesEl.addEventListener('scroll', hideMenu);

// Ответить
let replyTo = null;
const replyBar = document.createElement('div');
replyBar.className = 'reply-bar hidden';
replyBar.innerHTML =
  '<div class="reply-text"><b id="reply-author"></b><span id="reply-text"></span></div>' +
  '<button id="reply-close" title="Отменить">\u00D7</button>';
document.querySelector('.composer').insertAdjacentElement('beforebegin', replyBar);

function setReply(m) {
  replyTo = m;
  $('reply-author').textContent = m.user_name;
  $('reply-text').textContent = m.text || m.file_name || 'Вложение';
  replyBar.classList.remove('hidden');
  messageInput.focus();
}

function clearReply() {
  replyTo = null;
  replyBar.classList.add('hidden');
}

$('reply-close').addEventListener('click', clearReply);
msgHandlers.reply = (m) => setReply(m);

// Копировать текст
msgHandlers.copy = async (m) => {
  try {
    await navigator.clipboard.writeText(m.text || '');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = m.text || '';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
};

// Отправка сообщения: прикладываем ответ
sendMessage = function () {
  const text = messageInput.value.trim();
  if (!text || !currentRoomId) return;

  const data = { roomId: currentRoomId, text };
  if (replyTo) data.replyToId = replyTo.id;

  socket.emit('send-message', data, (reply) => {
    if (reply && reply.error) {
      alert(reply.error);
      return;
    }
    messageInput.value = '';
    clearReply();
  });
};

// При смене чата ответ сбрасываем
const openRoomActs = openRoom;
openRoom = async function (id, title) {
  clearReply();
  hideMenu();
  await openRoomActs(id, title);
};