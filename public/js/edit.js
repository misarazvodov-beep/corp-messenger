// Изменение и удаление сообщений

const editStyle = document.createElement('style');
editStyle.textContent =
  '.edit-bar{display:flex;align-items:center;gap:10px;padding:6px 14px;background:#fff;border-top:1px solid #e6e9ed;font-size:13px;color:#3390ec;font-weight:bold}' +
  '.edit-bar span{flex:1}' +
  '.edit-bar button{width:auto;background:none;color:#8a949e;font-size:20px;padding:0 6px}';
document.head.appendChild(editStyle);

let editing = null;
const editBar = document.createElement('div');
editBar.className = 'edit-bar hidden';
editBar.innerHTML =
  '<span>Изменение сообщения</span><button id="edit-close" title="Отменить">\u00D7</button>';
document.querySelector('.composer').insertAdjacentElement('beforebegin', editBar);

function stopEdit() {
  editing = null;
  editBar.classList.add('hidden');
  messageInput.value = '';
}
$('edit-close').addEventListener('click', stopEdit);

msgHandlers.edit = (m) => {
  clearReply();
  editing = m;
  editBar.classList.remove('hidden');
  messageInput.value = m.text || '';
  messageInput.focus();
};

msgHandlers.delete = (m) => {
  if (!confirm('Удалить сообщение у всех?')) return;
  socket.emit('delete-messages', { messageIds: [m.id] }, (reply) => {
    if (reply && reply.error) alert(reply.error);
  });
};

// Отправка: либо правка, либо обычное сообщение
const sendBase = sendMessage;
sendMessage = function () {
  if (!editing) return sendBase();
  const text = messageInput.value.trim();
  if (!text) return;
  if (text === editing.text) return stopEdit();
  socket.emit('edit-message', { messageId: editing.id, text }, (reply) => {
    if (reply && reply.error) return alert(reply.error);
    stopEdit();
  });
};

// Кнопка "Отправить" должна вызывать актуальную версию
const oldSend = $('btn-send');
const newSend = oldSend.cloneNode(true);
oldSend.replaceWith(newSend);
newSend.addEventListener('click', () => sendMessage());

// При смене чата правку отменяем
const openRoomEdit = openRoom;
openRoom = async function (id, title) {
  stopEdit();
  await openRoomEdit(id, title);
};

// Сообщение изменили: обновляем его у всех сразу
socket.on('message-edited', ({ id, roomId, text }) => {
  if (roomId !== currentRoomId) return;
  const box = messagesEl.querySelector('[data-id="' + id + '"]');
  if (!box) return;
  box._m.text = text;

  let el = box.querySelector('.msg-text');
  if (!el) {
    el = document.createElement('div');
    el.className = 'msg-text';
    box.insertBefore(el, box.querySelector('.msg-time'));
  }
  el.textContent = text;

  const time = new Date(box._m.created_at).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
  box.querySelector('.msg-time').textContent = 'изменено ' + time;
});

// Сообщения удалили: убираем их у всех сразу
socket.on('messages-deleted', ({ roomId, ids }) => {
  if (roomId === currentRoomId) {
    ids.forEach((id) => {
      const el = messagesEl.querySelector('[data-id="' + id + '"]');
      if (el) el.remove();
    });
  }
  loadRooms();
});