// Закрепить: окно с выбором "для себя" или "для всех"

const pdModal = document.createElement('div');
pdModal.className = 'modal hidden';
pdModal.innerHTML =
  '<div class="modal-box"><h2>Закрепить сообщение</h2>' +
  '<button id="pd-me">Закрепить только для себя</button>' +
  '<button class="secondary" id="pd-all">Закрепить для всех</button>' +
  '<button class="secondary" id="pd-cancel">Отмена</button></div>';
document.body.appendChild(pdModal);
pdModal.addEventListener('click', (e) => {
  if (e.target === pdModal) pdModal.classList.add('hidden');
});
$('pd-cancel').addEventListener('click', () => pdModal.classList.add('hidden'));

let pdMsg = null;

function pdRoom() {
  return rooms.find((r) => r.id === currentRoomId) || {};
}

msgHandlers.pindialog = (m) => {
  pdMsg = m;
  const room = pdRoom();
  $('pd-me').textContent =
    room.my_pinned_message_id === m.id ? 'Открепить у себя' : 'Закрепить только для себя';
  $('pd-all').textContent =
    room.pinned_message_id === m.id ? 'Открепить для всех' : 'Закрепить для всех';
  pdModal.classList.remove('hidden');
};

$('pd-me').addEventListener('click', () => {
  pdModal.classList.add('hidden');
  if (pdRoom().my_pinned_message_id === pdMsg.id) msgHandlers.unpinme();
  else msgHandlers.pinme(pdMsg);
});

$('pd-all').addEventListener('click', () => {
  pdModal.classList.add('hidden');
  if (pdRoom().pinned_message_id === pdMsg.id) msgHandlers.unpin();
  else msgHandlers.pinall(pdMsg);
});

// В меню один пункт вместо нескольких
const menuItemsDlg = menuItems;
menuItems = function (m) {
  const room = pdRoom();
  const items = menuItemsDlg(m).filter(
    (i) => !['pin', 'unpin', 'pinall', 'pinme', 'unpinme'].includes(i[0])
  );
  const pinned = room.pinned_message_id === m.id || room.my_pinned_message_id === m.id;
  const at = items.findIndex((i) => i[0] === 'forward');
  items.splice(at < 0 ? items.length : at, 0, ['pindialog', pinned ? 'Открепить' : 'Закрепить']);
  return items;
};