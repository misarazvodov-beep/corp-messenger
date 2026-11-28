// Отправка картинок и документов

const FILE_TYPES =
  '.jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv,.rtf,.zip';

// Оформление скрепки и карточки документа
const attachStyle = document.createElement('style');
attachStyle.textContent =
  '.attach-btn{width:auto;background:none;color:#8a949e;font-size:22px;padding:6px 10px}' +
  '.attach-btn:hover{background:#eef1f6;color:#3390ec}' +
  '.msg-file{display:flex;align-items:center;gap:10px;padding:6px 0;color:inherit;text-decoration:none}' +
  '.msg-file-icon{flex:none;width:40px;height:40px;border-radius:50%;background:#3390ec;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px}' +
  '.msg-file-name{font-weight:bold;word-break:break-all}';
document.head.appendChild(attachStyle);

// Кнопка-скрепка и скрытое окно выбора файла
const composer = document.querySelector('.composer');
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = FILE_TYPES;
fileInput.className = 'hidden';

const attachBtn = document.createElement('button');
attachBtn.className = 'attach-btn';
attachBtn.title = 'Прикрепить файл';
attachBtn.textContent = '\u{1F4CE}';

composer.insertBefore(attachBtn, composer.firstChild);
composer.appendChild(fileInput);

attachBtn.addEventListener('click', () => {
  if (currentRoomId) toggleMenu();
});

// Загрузка файла на сервер и отправка сообщения
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file || !currentRoomId) return;

  if (file.size > 50 * 1024 * 1024) {
    alert('Файл больше 50 МБ');
    return;
  }

  attachBtn.disabled = true;
  attachBtn.textContent = '...';

  try {
    const form = new FormData();
    form.append('file', file);

    const response = await fetch('/api/chat/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
      body: form,
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      alert(result.error || 'Не удалось загрузить файл');
      return;
    }

    const data = { roomId: currentRoomId, text: '' };
    if (result.isImage) {
      data.imageUrl = result.url;
    } else {
      data.fileUrl = result.url;
      data.fileName = result.name;
    }

    socket.emit('send-message', data, (reply) => {
      if (reply && reply.error) alert(reply.error);
    });
  } catch (e) {
    alert('Не удалось загрузить файл');
  } finally {
    attachBtn.disabled = false;
    attachBtn.textContent = '\u{1F4CE}';
  }
});

// Показ сообщения: текст, картинка или карточка документа
addMessage = function (m) {
  const own = me && m.user_id === me.id;

  const box = document.createElement('div');
  box.className = 'msg' + (own ? ' own' : '');

  if (!own) {
    const author = document.createElement('div');
    author.className = 'msg-author';
    author.textContent = m.user_name;
    box.appendChild(author);
  }

  if (m.image_url && m.image_url.startsWith('/uploads/')) {
    const link = document.createElement('a');
    link.href = m.image_url;
    link.target = '_blank';
    const img = document.createElement('img');
    img.className = 'msg-img';
    img.src = m.image_url;
    link.appendChild(img);
    box.appendChild(link);
  }

  if (m.file_url && m.file_url.startsWith('/uploads/') && /\.(mp4|mov|webm|m4v)$/i.test(m.file_url)) {
    const video = document.createElement('video');
    video.className = 'msg-img';
    video.src = m.file_url;
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    box.appendChild(video);
  }

  if (m.file_url && m.file_url.startsWith('/uploads/') && !/\.(mp4|mov|webm|m4v)$/i.test(m.file_url)) {
    const link = document.createElement('a');
    link.className = 'msg-file';
    link.href = m.file_url;
    link.download = m.file_name || '';

    const icon = document.createElement('div');
    icon.className = 'msg-file-icon';
    icon.textContent = '\u{1F4C4}';

    const name = document.createElement('div');
    name.className = 'msg-file-name';
    name.textContent = m.file_name || 'Файл';

    link.appendChild(icon);
    link.appendChild(name);
    box.appendChild(link);
  }

  if (m.text) {
    const text = document.createElement('div');
    text.className = 'msg-text';
    text.textContent = m.text;
    box.appendChild(text);
  }

  const time = document.createElement('div');
  time.className = 'msg-time';
  time.textContent = new Date(m.created_at).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
  box.appendChild(time);

  messagesEl.appendChild(box);
};

// Меню скрепки: фото или видео / документ
const menuStyle = document.createElement('style');
menuStyle.textContent =
  '.composer{position:relative}' +
  '.attach-menu{position:absolute;left:12px;bottom:58px;background:#fff;border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.2);overflow:hidden;z-index:5;min-width:210px}' +
  '.attach-menu button{display:block;width:100%;background:#fff;color:#1c1c1e;text-align:left;border-radius:0;padding:12px 16px}' +
  '.attach-menu button:hover{background:#f4f6f8}';
document.head.appendChild(menuStyle);

const menu = document.createElement('div');
menu.className = 'attach-menu hidden';

[
  ['\u{1F5BC} Фото или видео', '.jpg,.jpeg,.png,.gif,.webp,.mp4,.mov,.webm,.m4v'],
  ['\u{1F4C4} Документ', '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv,.rtf,.zip'],
].forEach(([label, accept]) => {
  const item = document.createElement('button');
  item.textContent = label;
  item.addEventListener('click', () => {
    menu.classList.add('hidden');
    fileInput.accept = accept;
    fileInput.click();
  });
  menu.appendChild(item);
});

composer.appendChild(menu);

function toggleMenu() {
  menu.classList.toggle('hidden');
}

document.addEventListener('click', (e) => {
  if (e.target !== attachBtn && !menu.contains(e.target)) menu.classList.add('hidden');
});
