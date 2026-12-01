// Пересылка сообщений

const fwdModal = document.createElement('div');
fwdModal.className = 'modal hidden';
fwdModal.innerHTML =
  '<div class="modal-box wide"><h2>Переслать</h2><div id="fwd-list" class="members"></div>' +
  '<p id="fwd-msg"></p><button id="fwd-send">Отправить</button>' +
  '<button class="secondary" id="fwd-cancel">Отмена</button></div>';
document.body.appendChild(fwdModal);
$('fwd-cancel').addEventListener('click', () => fwdModal.classList.add('hidden'));

let fwdItems = [];

function openForward(list) {
  fwdItems = list
    .filter((m) => !m.poll_id && (m.text || m.image_url || m.file_url))
    .sort((a, b) => a.id - b.id);
  if (!fwdItems.length) return alert('Эти сообщения нельзя переслать');

  const box = $('fwd-list');
  box.innerHTML = '';
  const add = (kind, id, name) => {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.kind = kind;
    cb.value = id;
    label.append(cb, document.createTextNode(name));
    box.appendChild(label);
  };

  rooms.forEach((r) => add('room', r.id, r.name || 'Чат'));
  users
    .filter((u) => !u.is_me && !rooms.some((r) => r.type === 'direct' && r.other_user_id === u.id))
    .forEach((u) => add('user', u.id, u.name));

  setMsg('fwd-msg', '', false);
  fwdModal.classList.remove('hidden');
}

msgHandlers.forward = (m) => openForward([m]);

const emitAsync = (event, data) => new Promise((resolve) => socket.emit(event, data, resolve));

$('fwd-send').addEventListener('click', async () => {
  const targets = [...$('fwd-list').querySelectorAll('input:checked')];
  if (!targets.length) return setMsg('fwd-msg', 'Выберите, кому переслать', true);
  setMsg('fwd-msg', 'Отправляем...', false);

  for (const cb of targets) {
    let roomId = Number(cb.value);
    if (cb.dataset.kind === 'user') {
      const r = await api('POST', '/api/chat/rooms/direct', { userId: roomId });
      if (!r.ok) continue;
      roomId = r.data.id;
    }
    for (const m of fwdItems) {
      await emitAsync('send-message', {
        roomId,
        text: m.text || '',
        imageUrl: m.image_url || undefined,
        fileUrl: m.file_url || undefined,
        fileName: m.file_name || undefined,
        forwardedFrom: m.forwarded_from || m.user_name,
      });
    }
  }

  fwdModal.classList.add('hidden');
  await loadRooms();
});