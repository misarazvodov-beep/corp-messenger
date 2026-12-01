// Закрепить для всех и закрепить только для себя

pinBar.querySelector('b').textContent = 'Закреплено для всех';

const meBar = document.createElement('div');
meBar.className = 'pin-bar hidden';
meBar.innerHTML =
  '<div class="pin-text"><b>Закреплено только для вас</b><span id="pin-me-span"></span></div>' +
  '<button id="pin-me-x" title="Открепить">\u00D7</button>';
pinBar.insertAdjacentElement('afterend', meBar);

function updatePinMe() {
  const r = rooms.find((x) => x.id === currentRoomId);
  const on = r && r.my_pinned_message_id && r.my_pinned_text;
  meBar.classList.toggle('hidden', !on);
  if (on) {
    $('pin-me-span').textContent = (r.my_pinned_author ? r.my_pinned_author + ': ' : '') + r.my_pinned_text;
  }
}

const updatePinBase = updatePin;
updatePin = function () {
  updatePinBase();
  updatePinMe();
};

function setPinMe(messageId) {
  socket.emit('pin-for-me', { roomId: currentRoomId, messageId }, (a) => {
    if (a && a.error) alert(a.error);
  });
}

meBar.addEventListener('click', (e) => {
  if (e.target.id === 'pin-me-x') return setPinMe(null);
  const r = rooms.find((x) => x.id === currentRoomId);
  if (r && r.my_pinned_message_id) jumpTo(r.my_pinned_message_id);
});

msgHandlers.pinall = (m) => msgHandlers.pin(m);
msgHandlers.pinme = (m) => setPinMe(m.id);
msgHandlers.unpinme = () => setPinMe(null);

socket.on('pin-me-changed', ({ roomId, messageId, text, author }) => {
  const r = rooms.find((x) => x.id === roomId);
  if (r) {
    r.my_pinned_message_id = messageId;
    r.my_pinned_text = text || null;
    r.my_pinned_author = author || null;
  }
  if (roomId === currentRoomId) updatePinMe();
});

// Меню: два отдельных пункта вместо одного "Закрепить"
const menuItemsBase = menuItems;
menuItems = function (m) {
  const room = rooms.find((r) => r.id === currentRoomId) || {};
  const items = menuItemsBase(m).filter((i) => i[0] !== 'pin' && i[0] !== 'unpin');
  const extra = [
    room.pinned_message_id === m.id ? ['unpin', 'Открепить для всех'] : ['pinall', 'Закрепить для всех'],
    room.my_pinned_message_id === m.id ? ['unpinme', 'Открепить у себя'] : ['pinme', 'Закрепить только для себя'],
  ];
  const at = items.findIndex((i) => i[0] === 'forward');
  items.splice(at < 0 ? items.length : at, 0, ...extra);
  return items;
};