// Окно "Новый опрос"

const pollStyle = document.createElement('style');
pollStyle.textContent =
  '.poll-check{display:flex;align-items:center;gap:8px;text-align:left;margin:8px 0;cursor:pointer}' +
  '.poll-check input{width:auto;margin:0}' +
  '#poll-opts input{margin:6px 0}';
document.head.appendChild(pollStyle);

const pollModal = document.createElement('div');
pollModal.className = 'modal hidden';
pollModal.innerHTML =
  '<div class="modal-box wide"><h2>Новый опрос</h2>' +
  '<input type="text" id="poll-q" placeholder="Вопрос" maxlength="300">' +
  '<div id="poll-opts"></div>' +
  '<button class="secondary" id="poll-add">+ Добавить вариант</button>' +
  '<label class="poll-check"><input type="checkbox" id="poll-anon"> Анонимный опрос</label>' +
  '<label class="poll-check"><input type="checkbox" id="poll-multi"> Несколько вариантов ответа</label>' +
  '<p id="poll-msg"></p>' +
  '<button id="poll-send">Создать опрос</button>' +
  '<button class="secondary" id="poll-cancel">Отмена</button></div>';
document.body.appendChild(pollModal);

function pollAddOption() {
  const box = $('poll-opts');
  if (box.children.length >= 10) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 200;
  input.placeholder = 'Вариант ' + (box.children.length + 1);
  input.setAttribute('spellcheck', 'false');
  box.appendChild(input);
}

function openPoll() {
  $('poll-q').value = '';
  $('poll-opts').innerHTML = '';
  pollAddOption();
  pollAddOption();
  $('poll-anon').checked = false;
  $('poll-multi').checked = false;
  setMsg('poll-msg', '', false);
  pollModal.classList.remove('hidden');
  $('poll-q').focus();
}

$('poll-add').addEventListener('click', pollAddOption);
$('poll-cancel').addEventListener('click', () => pollModal.classList.add('hidden'));

$('poll-send').addEventListener('click', async () => {
  const options = [...$('poll-opts').querySelectorAll('input')]
    .map((i) => i.value.trim())
    .filter(Boolean);

  const result = await api('POST', '/api/polls', {
    roomId: currentRoomId,
    question: $('poll-q').value.trim(),
    options,
    anonymous: $('poll-anon').checked,
    multiple: $('poll-multi').checked,
  });

  if (!result.ok) return setMsg('poll-msg', result.data.error, true);
  pollModal.classList.add('hidden');
});

// Пункт "Опрос" в меню скрепки
const pollItem = document.createElement('button');
pollItem.textContent = '\u{1F4CA} Опрос';
pollItem.addEventListener('click', () => {
  menu.classList.add('hidden');
  openPoll();
});
menu.appendChild(pollItem);