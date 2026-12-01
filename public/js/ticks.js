// Галочки: отправлено и прочитано

const tickStyle = document.createElement('style');
tickStyle.textContent =
  '.msg-meta{display:flex;justify-content:flex-end;align-items:center;gap:4px;margin-top:2px}' +
  '.msg-meta .msg-time{margin-top:0}' +
  '.tick{font-size:12px;letter-spacing:-3px;color:#8a949e;font-weight:bold}' +
  '.tick.read{color:#3390ec}';
document.head.appendChild(tickStyle);

const addMessageTicks = addMessage;
addMessage = function (m) {
  addMessageTicks(m);
  const box = messagesEl.lastElementChild;
  if (!box || !me || m.user_id !== me.id) return;

  const time = box.querySelector('.msg-time');
  if (!time) return;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  box.insertBefore(meta, time);
  meta.appendChild(time);

  const tick = document.createElement('span');
  tick.className = 'tick' + (m.is_read ? ' read' : '');
  tick.textContent = '\u2713\u2713';
  meta.appendChild(tick);
};

// Собеседник прочитал чат: галочки у моих сообщений синеют
socket.on('room-read', ({ roomId, readerId }) => {
  if (!me || readerId === me.id || roomId !== currentRoomId) return;
  messagesEl.querySelectorAll('.tick').forEach((t) => t.classList.add('read'));
});