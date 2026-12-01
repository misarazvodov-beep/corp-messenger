// Выбор нескольких сообщений: копировать, переслать, удалить

const selCss = document.createElement('style');
selCss.textContent =
  '.sel-bar{display:flex;align-items:center;gap:8px;padding:8px 14px;background:#fff;border-bottom:1px solid #e6e9ed}' +
  '.sel-bar b{flex:1}.sel-bar button{width:auto;padding:6px 12px;font-size:14px}' +
  '.selecting .msg{position:relative;padding-left:32px;cursor:pointer;user-select:none}' +
  '.selecting .msg::before{content:"";position:absolute;left:8px;top:50%;margin-top:-8px;width:16px;height:16px;border:2px solid #b8c0cc;border-radius:50%;box-sizing:border-box;background:#fff}' +
  '.selecting .msg.picked::before{background:#3390ec;border-color:#3390ec}';
document.head.appendChild(selCss);

const selBar = document.createElement('div');
selBar.className = 'sel-bar hidden';
selBar.innerHTML =
  '<b id="sel-count"></b><button class="secondary" id="sel-copy">Копировать</button>' +
  '<button class="secondary" id="sel-fwd">Переслать</button>' +
  '<button class="danger" id="sel-del">Удалить</button>' +
  '<button class="secondary" id="sel-x">Отмена</button>';
messagesEl.insertAdjacentElement('beforebegin', selBar);

function chosen() {
  return [...messagesEl.querySelectorAll('.msg.picked')]
    .map((b) => b._m)
    .filter(Boolean)
    .sort((a, b) => a.id - b.id);
}

function refreshSel() {
  $('sel-count').textContent = 'Выбрано: ' + chosen().length;
}

function exitSelect() {
  messagesEl.classList.remove('selecting');
  selBar.classList.add('hidden');
  messagesEl.querySelectorAll('.msg.picked').forEach((b) => b.classList.remove('picked'));
}

msgHandlers.select = (m, box) => {
  messagesEl.classList.add('selecting');
  selBar.classList.remove('hidden');
  box.classList.add('picked');
  refreshSel();
};

messagesEl.addEventListener(
  'click',
  (e) => {
    if (!messagesEl.classList.contains('selecting')) return;
    const box = e.target.closest('.msg');
    if (!box || !box._m) return;
    e.preventDefault();
    e.stopPropagation();
    box.classList.toggle('picked');
    refreshSel();
  },
  true
);

$('sel-x').addEventListener('click', exitSelect);

$('sel-copy').addEventListener('click', async () => {
  const text = chosen().filter((m) => m.text).map((m) => m.text).join('\n');
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {}
  exitSelect();
});

$('sel-fwd').addEventListener('click', () => {
  const list = chosen();
  exitSelect();
  openForward(list);
});

$('sel-del').addEventListener('click', () => {
  const own = chosen().filter((m) => me && m.user_id === me.id);
  if (!own.length) return alert('Можно удалять только свои сообщения');
  if (!confirm('Удалить выбранные свои сообщения (' + own.length + ') у всех?')) return;
  socket.emit('delete-messages', { messageIds: own.map((m) => m.id) }, (a) => {
    if (a && a.error) alert(a.error);
  });
  exitSelect();
});

const openRoomSel = openRoom;
openRoom = async function (id, title) {
  exitSelect();
  await openRoomSel(id, title);
};