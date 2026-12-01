// Приглашение коллег

const INVITE_TEXT = 'Привет, я уже использую корп чат, не отставай, присоединяйся';

const invModal = document.createElement('div');
invModal.className = 'modal hidden';
invModal.innerHTML =
  '<div class="modal-box"><h2>Пригласить коллег?</h2>' +
  '<p>Вы можете пригласить контакты из своей телефонной книги для общения.</p>' +
  '<button id="inv-yes">Да</button>' +
  '<button class="secondary" id="inv-no">Нет необходимости</button></div>';
document.body.appendChild(invModal);

async function sendInvite() {
  const url = location.origin;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Корпоративный чат', text: INVITE_TEXT, url });
    } catch (e) {}
    return;
  }
  const full = INVITE_TEXT + ' ' + url;
  try {
    await navigator.clipboard.writeText(full);
    alert('Текст и ссылка скопированы. Отправьте их коллегам в любом мессенджере.');
  } catch (e) {
    prompt('Скопируйте и отправьте коллегам:', full);
  }
}

$('inv-yes').addEventListener('click', () => {
  invModal.classList.add('hidden');
  localStorage.setItem('inviteAsked', '1');
  sendInvite();
});

$('inv-no').addEventListener('click', () => {
  invModal.classList.add('hidden');
  localStorage.setItem('inviteAsked', '1');
});

// Кнопка "Пригласить коллег" внизу вкладки "Чаты"
const invBtn = document.createElement('button');
invBtn.className = 'secondary';
invBtn.style.cssText = 'width:calc(100% - 32px);margin:12px 16px';
invBtn.textContent = 'Пригласить коллег';
invBtn.addEventListener('click', sendInvite);
tabChats.appendChild(invBtn);

// Один раз после первого входа спрашиваем про приглашение
const showAppInv = showApp;
showApp = function (user) {
  showAppInv(user);
  if (!localStorage.getItem('inviteAsked')) {
    setTimeout(() => invModal.classList.remove('hidden'), 1200);
  }
};