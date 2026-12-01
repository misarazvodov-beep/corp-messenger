// Меню сообщения как в Telegram: скачать, копировать фото, двойное нажатие

menuItems = function (m) {
  const own = me && m.user_id === me.id;
  const room = rooms.find((r) => r.id === currentRoomId) || {};
  const pinned = room.pinned_message_id === m.id;
  const media = m.image_url || m.file_url;

  const items = [['reply', 'Ответить']];
  if (own && m.text) items.push(['edit', 'Изменить']);
  if (m.text) items.push(['copy', 'Копировать']);
  if (m.image_url) items.push(['copyimg', 'Копировать фото']);
  items.push([pinned ? 'unpin' : 'pin', pinned ? 'Открепить' : 'Закрепить']);
  if (media) items.push(['download', 'Скачать']);
  items.push(['forward', 'Переслать']);
  items.push(['select', 'Выбрать']);
  if (own) items.push(['delete', 'Удалить', true]);
  return items;
};

// Скачать фото, видео или документ
msgHandlers.download = (m) => {
  const url = m.image_url || m.file_url;
  const a = document.createElement('a');
  a.href = url;
  a.download = m.file_name || url.split('/').pop();
  document.body.appendChild(a);
  a.click();
  a.remove();
};

// Копировать фото в буфер обмена
msgHandlers.copyimg = async (m) => {
  try {
    const blob = await (await fetch(m.image_url)).blob();
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d').drawImage(bmp, 0, 0);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  } catch (e) {
    alert('Не удалось скопировать фото. Нажмите "Скачать".');
  }
};

// Двойное нажатие на сообщение открывает то же меню
messagesEl.addEventListener('dblclick', (e) => {
  const box = e.target.closest('.msg');
  if (!box || !box._m) return;
  window.getSelection().removeAllRanges();
  showMenu(box, e.clientX, e.clientY);
});