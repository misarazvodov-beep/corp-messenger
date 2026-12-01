// Фото профиля

const avCss = document.createElement('style');
avCss.textContent =
  '.sidebar-top .avatar{width:32px;height:32px;font-size:14px;margin-right:8px;cursor:pointer;flex:none}' +
  '.sidebar-top #welcome-user{flex:1;cursor:pointer}' +
  '.profile-av{width:96px;height:96px;font-size:40px;margin:0 auto 12px}';
document.head.appendChild(avCss);

// Аватарка: фото, если оно есть, иначе буква
const createAvatarBase = createAvatar;
createAvatar = function (name, isOnline) {
  const el = createAvatarBase(name, isOnline);
  const u = me && me.name === name ? me : users.find((x) => x.name === name);
  if (u && u.avatar_url) {
    const dot = el.querySelector('.online-dot');
    el.textContent = '';
    el.style.background = 'url(' + u.avatar_url + ') center/cover';
    if (dot) el.appendChild(dot);
  }
  return el;
};

function refreshMyAvatar() {
  const top = document.querySelector('.sidebar-top');
  const old = top.querySelector('.avatar');
  if (old) old.remove();
  const av = createAvatar(me.name || me.email, false);
  av.addEventListener('click', openProfile);
  top.insertBefore(av, $('welcome-user'));
}
$('welcome-user').addEventListener('click', () => me && openProfile());

// Окно профиля
const prModal = document.createElement('div');
prModal.className = 'modal hidden';
prModal.innerHTML =
  '<div class="modal-box"><div id="pr-av"></div><h2 id="pr-name"></h2><p id="pr-info"></p>' +
  '<p id="pr-msg"></p><button id="pr-photo">Сменить фото</button>' +
  '<button class="secondary" id="pr-close">Закрыть</button></div>';
document.body.appendChild(prModal);

const prFile = document.createElement('input');
prFile.type = 'file';
prFile.accept = 'image/*';
prFile.className = 'hidden';
document.body.appendChild(prFile);

function openProfile() {
  const box = $('pr-av');
  box.innerHTML = '';
  const av = createAvatar(me.name || me.email, false);
  av.classList.add('profile-av');
  box.appendChild(av);
  $('pr-name').textContent = me.name || me.email;
  $('pr-info').textContent = [me.position, me.department].filter(Boolean).join(' · ');
  setMsg('pr-msg', '', false);
  prModal.classList.remove('hidden');
}

$('pr-close').addEventListener('click', () => prModal.classList.add('hidden'));
$('pr-photo').addEventListener('click', () => prFile.click());

prFile.addEventListener('change', async () => {
  const file = prFile.files[0];
  prFile.value = '';
  if (!file) return;
  setMsg('pr-msg', 'Загружаем...', false);

  const form = new FormData();
  form.append('avatar', file);
  const response = await fetch('/api/profile/avatar', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
    body: form,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return setMsg('pr-msg', result.error || 'Не удалось загрузить', true);

  me.avatar_url = result.avatar_url;
  localStorage.setItem('user', JSON.stringify(me));
  const self = users.find((u) => u.is_me);
  if (self) self.avatar_url = result.avatar_url;
  refreshMyAvatar();
  renderUsers();
  openProfile();
});

socket.on('profile-updated', ({ userId, avatar_url }) => {
  const u = users.find((x) => x.id === userId);
  if (u) u.avatar_url = avatar_url;
  renderUsers();
  renderRooms();
});

// При входе подтягиваем актуальный профиль
const showAppAv = showApp;
showApp = function (user) {
  showAppAv(user);
  refreshMyAvatar();
  api('GET', '/api/profile/me').then((r) => {
    if (!r.ok) return;
    me = Object.assign({}, me, r.data);
    localStorage.setItem('user', JSON.stringify(me));
    refreshMyAvatar();
  });
};