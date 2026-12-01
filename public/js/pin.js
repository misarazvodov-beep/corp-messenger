// Закреплённое сообщение

const pinCss = document.createElement('style');
pinCss.textContent =
  '.pin-bar{display:flex;align-items:center;gap:10px;padding:6px 14px;background:#fff;border-bottom:1px solid #e6e9ed;cursor:pointer;font-size:13px}' +
  '.pin-bar .pin-text{flex:1;min-width:0;border-left:3px solid #3390ec;padding-left:8px}' +
  '.pin-bar b{display:block;color:#3390ec}' +
  '.pin-bar span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.pin-bar button{width:auto;background:none;color:#8a949e;font-size:20px;padding:0 6px}';
document.head.appendChild(pinCss);

const pinBar = document.createElement('div');
pinBar.className = 'pin-bar hidden';
pinBar.innerHTML =
  '<div class="pin-text"><b>Закреплённое сообщение</b><span id="pin-span"></span></div>' +
  '<button id="pin-x" title="Открепить">\u00D7</button>';
messagesEl.insertAdjacentElement('beforebegin', pinBar);

function updatePin() {
  const r = rooms.find((x) => x.id === currentRoomId);
  const on = r && r.pinned_message_id;
  pinBar.classList.toggle('hidden', !on);
  if (on) $('pin-span').textContent = (r.pinned_author ? r.pinned_author + ': ' : '') + (r.pinned_text || '');
}

function unpin() {
  socket.emit('pin-message', { roomId: currentRoomId, messageId: null }, (a) => {
    if (a && a.error) alert(a.error);
  });
}

pinBar.addEventListener('click', (e) => {
  if (e.target.id === 'pin-x') return unpin();
  const r = rooms.find((x) => x.id === currentRoomId);
  if (r && r.pinned_message_id) jumpTo(r.pinned_message_id);
});

msgHandlers.pin = (m) => {
  socket.emit('pin-message', { roomId: currentRoomId, messageId: m.id }, (a) => {
    if (a && a.error) alert(a.error);
  });
};
msgHandlers.unpin = unpin;

socket.on('pin-changed', ({ roomId, messageId, text, author }) => {
  const r = rooms.find((x) => x.id === roomId);
  if (r) {
    r.pinned_message_id = messageId;
    r.pinned_text = text || null;
    r.pinned_author = author || null;
  }
  if (roomId === currentRoomId) updatePin();
});

const loadRoomsPin = loadRooms;
loadRooms = async function () {
  await loadRoomsPin();
  updatePin();
};

const openRoomPin = openRoom;
openRoom = async function (id, title) {
  await openRoomPin(id, title);
  updatePin();
};