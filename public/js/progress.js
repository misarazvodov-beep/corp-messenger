// Индикатор загрузки файла, как в Telegram и WhatsApp

const upStyle = document.createElement('style');
upStyle.textContent =
  '.msg.uploading{display:flex;align-items:center;gap:12px;min-width:220px;opacity:.95}' +
  '.up-ring{position:relative;flex:none;width:44px;height:44px}' +
  '.up-ring svg{width:44px;height:44px;transform:rotate(-90deg)}' +
  '.up-ring circle{fill:none;stroke-width:4}' +
  '.up-ring .bg{stroke:rgba(51,144,236,.2)}' +
  '.up-ring .fg{stroke:#3390ec;stroke-linecap:round;stroke-dasharray:113.1;stroke-dashoffset:113.1;transition:stroke-dashoffset .25s}' +
  '.up-ring.wait svg{animation:upspin 1s linear infinite}' +
  '.up-ring.wait .fg{stroke-dashoffset:85}' +
  '.up-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#3390ec}' +
  '.up-info{min-width:0}' +
  '.up-name{font-weight:bold;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:200px}' +
  '.up-sub{font-size:12px;color:#8a949e}' +
  '@keyframes upspin{to{transform:rotate(270deg)}}';
document.head.appendChild(upStyle);

function mb(bytes) {
  return (bytes / 1048576).toFixed(1).replace('.', ',');
}

function uploadBubble(file) {
  const box = document.createElement('div');
  box.className = 'msg own uploading';
  box.innerHTML =
    '<div class="up-ring wait"><svg viewBox="0 0 44 44"><circle class="bg" cx="22" cy="22" r="18"/>' +
    '<circle class="fg" cx="22" cy="22" r="18"/></svg><b>0%</b></div>' +
    '<div class="up-info"><div class="up-name"></div><div class="up-sub">Подготовка...</div></div>';
  box.querySelector('.up-name').textContent = file ? file.name : 'Файл';
  messagesEl.appendChild(box);
  scrollToBottom();
  return box;
}

const realFetch = window.fetch.bind(window);

// Загрузка файлов идёт через XMLHttpRequest: он умеет показывать проценты
window.fetch = function (url, opts) {
  if (url !== '/api/chat/upload' || !opts || !(opts.body instanceof FormData)) {
    return realFetch(url, opts);
  }

  const file = opts.body.get('file');
  const box = uploadBubble(file);
  const ring = box.querySelector('.up-ring');
  const fg = box.querySelector('.fg');
  const pct = box.querySelector('b');
  const sub = box.querySelector('.up-sub');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    Object.entries(opts.headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const p = Math.min(e.loaded / e.total, 1);
      ring.classList.remove('wait');
      fg.style.strokeDashoffset = 113.1 * (1 - p);
      pct.textContent = Math.round(p * 100) + '%';
      sub.textContent =
        p < 1 ? 'Загрузка: ' + mb(e.loaded) + ' из ' + mb(e.total) + ' МБ' : 'Отправка...';
    };

    xhr.onload = () => {
      box.remove();
      resolve(
        new Response(xhr.responseText, {
          status: xhr.status,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    };

    xhr.onerror = () => {
      box.remove();
      reject(new TypeError('Сеть недоступна'));
    };

    xhr.send(opts.body);
  });
};