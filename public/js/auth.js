const AUTH_CARDS = ['login-box', 'register-box', 'forgot-box', 'change-box'];
let registrationToken = null;
let cooldownTimer = null;

function showAuthCard(cardId) {
  $('auth-view').classList.remove('hidden');
  $('chat-app').classList.add('hidden');
  AUTH_CARDS.forEach((id) => $(id).classList.toggle('hidden', id !== cardId));
}

function clearAuthForms() {
  AUTH_CARDS.forEach((id) => {
    $(id).querySelectorAll('input, select, textarea').forEach((field) => {
      if (field.tagName === 'SELECT') field.selectedIndex = 0;
      else field.value = '';
    });
  });
  ['login-message', 'reg-message', 'forgot-message', 'change-message'].forEach((id) => setMsg(id, '', false));
  clearInterval(cooldownTimer);
  registrationToken = null;
  $('reg-step-email').classList.remove('hidden');
  $('reg-step-code').classList.add('hidden');
  $('reg-step-profile').classList.add('hidden');
  const resend = $('btn-reg-resend');
  resend.disabled = false;
  resend.textContent = 'Отправить код ещё раз';
  openForgotMenu();
}

// Проверка доступности сервера
fetch('/api/health')
  .then((r) => {
    if (!r.ok) throw new Error();
    $('status').textContent = 'Сервер готов к работе';
    $('status').className = 'auth-server-status ok';
  })
  .catch(() => {
    $('status').textContent = 'Сервер недоступен';
    $('status').className = 'auth-server-status error';
  });

// ---------- Вход ----------
async function performLogin(email, password) {
  setMsg('login-message', '', false);
  const result = await api('POST', '/api/auth/login', { email, password });
  if (!result.ok) return setMsg('login-message', result.data.error || 'Ошибка входа', true);

  localStorage.setItem('token', result.data.token);
  localStorage.setItem('user', JSON.stringify(result.data.user));
  App.me = result.data.user;
  $('login-password').value = '';

  if (result.data.mustChangePassword) {
    localStorage.setItem('mustChange', '1');
    showAuthCard('change-box');
  } else {
    showApp(App.me);
  }
}

$('btn-login').addEventListener('click', () => {
  performLogin($('login-email').value.trim(), $('login-password').value);
});

$('login-password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-login').click();
});

// Быстрый вход под демонстрационным сотрудником
document.querySelectorAll('.demo-user-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const email = btn.dataset.email;
    $('login-email').value = email;
    $('login-password').value = 'demo12345';
    showAuthCard('login-box');
    performLogin(email, 'demo12345');
  });
});

$('btn-go-register').addEventListener('click', () => {
  clearAuthForms();
  showAuthCard('register-box');
});

$('btn-go-forgot').addEventListener('click', () => {
  clearAuthForms();
  openForgotMenu();
  showAuthCard('forgot-box');
});

// ---------- Регистрация ----------
function startCooldown() {
  const button = $('btn-reg-resend');
  let seconds = 60;
  button.disabled = true;
  button.textContent = 'Отправить код ещё раз (' + seconds + ')';

  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    seconds--;
    if (seconds <= 0) {
      clearInterval(cooldownTimer);
      button.disabled = false;
      button.textContent = 'Отправить код ещё раз';
    } else {
      button.textContent = 'Отправить код ещё раз (' + seconds + ')';
    }
  }, 1000);
}

async function requestCode(isResend) {
  setMsg('reg-message', 'Отправляем код...', false);
  const result = await api('POST', '/api/auth/request-code', {
    email: $('reg-email').value.trim(),
  });
  if (!result.ok) return setMsg('reg-message', result.data.error, true);

  $('reg-step-email').classList.add('hidden');
  $('reg-step-code').classList.remove('hidden');
  const msg = result.data.devCode
    ? 'SMTP не настроен — используйте код: ' + result.data.devCode
    : (isResend ? 'Новый код отправлен на почту.' : 'Код отправлен. Проверьте почту.');
  setMsg('reg-message', msg, false);
  startCooldown();
}

$('btn-reg-request').addEventListener('click', () => requestCode(false));
$('btn-reg-resend').addEventListener('click', () => requestCode(true));

$('btn-reg-change-email').addEventListener('click', () => {
  clearInterval(cooldownTimer);
  $('reg-step-code').classList.add('hidden');
  $('reg-step-email').classList.remove('hidden');
  $('reg-code').value = '';
  setMsg('reg-message', '', false);
});

$('btn-reg-verify').addEventListener('click', async () => {
  const result = await api('POST', '/api/auth/verify-email', {
    email: $('reg-email').value.trim(),
    code: $('reg-code').value.trim(),
  });
  if (!result.ok) return setMsg('reg-message', result.data.error, true);

  registrationToken = result.data.registrationToken;
  clearInterval(cooldownTimer);
  $('reg-step-code').classList.add('hidden');
  $('reg-step-profile').classList.remove('hidden');
  setMsg('reg-message', 'Почта подтверждена. Заполните анкету сотрудника.', false);
});

$('btn-reg-finish').addEventListener('click', async () => {
  const password = $('reg-password').value;
  if (password !== $('reg-password2').value) {
    return setMsg('reg-message', 'Пароли не совпадают', true);
  }

  const result = await api('POST', '/api/auth/register', {
    registrationToken,
    fullName: $('reg-fullname').value.trim(),
    birthDate: $('reg-birth').value,
    department: $('reg-department').value,
    position: $('reg-position').value.trim(),
    password,
  });
  if (!result.ok) return setMsg('reg-message', result.data.error, true);

  localStorage.setItem('token', result.data.token);
  localStorage.setItem('user', JSON.stringify(result.data.user));
  showApp(result.data.user);
});

$('btn-reg-back').addEventListener('click', () => {
  clearAuthForms();
  showAuthCard('login-box');
});

// ---------- Восстановление доступа ----------
function openForgotMenu() {
  $('forgot-menu').classList.remove('hidden');
  $('forgot-login-info').classList.add('hidden');
  $('forgot-password-form').classList.add('hidden');
  setMsg('forgot-message', '', false);
}

$('btn-forgot-login').addEventListener('click', () => {
  $('forgot-menu').classList.add('hidden');
  $('forgot-login-info').classList.remove('hidden');
});
$('btn-forgot-password').addEventListener('click', () => {
  $('forgot-menu').classList.add('hidden');
  $('forgot-password-form').classList.remove('hidden');
});
$('btn-forgot-login-back').addEventListener('click', openForgotMenu);
$('btn-forgot-password-back').addEventListener('click', openForgotMenu);
$('btn-forgot-back').addEventListener('click', () => {
  clearAuthForms();
  showAuthCard('login-box');
});

$('btn-send-temp').addEventListener('click', async () => {
  const result = await api('POST', '/api/auth/forgot-password', {
    email: $('forgot-email').value.trim(),
  });
  if (!result.ok) return setMsg('forgot-message', result.data.error, true);
  const msg = result.data.devTempPassword
    ? 'SMTP не настроен — временный пароль: ' + result.data.devTempPassword
    : 'Если такая почта зарегистрирована, мы отправили на неё временный пароль.';
  setMsg('forgot-message', msg, false);
});

// ---------- Смена временного пароля ----------
$('btn-keep-password').addEventListener('click', async () => {
  const result = await api('POST', '/api/auth/keep-password');
  if (!result.ok) return setMsg('change-message', result.data.error, true);
  localStorage.removeItem('mustChange');
  showApp(App.me);
});

$('btn-set-password').addEventListener('click', async () => {
  const result = await api('POST', '/api/auth/change-password', {
    newPassword: $('new-password').value,
  });
  if (!result.ok) return setMsg('change-message', result.data.error, true);
  localStorage.removeItem('mustChange');
  $('new-password').value = '';
  showApp(App.me);
});

// ---------- Вход в рабочее пространство и выход ----------
function refreshProfileSummary() {
  if (!App.me) return;
  $('welcome-user').textContent = App.me.name || App.me.email;
  const stKey = App.me.presence_status || 'available';
  const stLabel = PRESENCE_LABELS[stKey] || 'Доступен';
  const statusEl = $('welcome-status');
  statusEl.textContent = stKey === 'on_call' ? stLabel : (App.me.status_text || stLabel);
  statusEl.style.color = stKey === 'on_call' ? 'var(--red)' : stKey === 'vacation' ? '#7c3aed' : '';

  const slot = $('rail-avatar-slot');
  slot.textContent = '';
  slot.appendChild(createAvatar({ ...App.me, is_online: true }, 'sm', true));
}

function showApp(user) {
  App.me = user;
  $('auth-view').classList.add('hidden');
  $('chat-app').classList.remove('hidden');
  refreshProfileSummary();

  socket.auth = { token: localStorage.getItem('token') };
  if (!socket.connected) socket.connect();

  api('GET', '/api/profile/me').then((r) => {
    if (!r.ok || !r.data || !r.data.id) return;
    App.me = Object.assign({}, App.me, r.data);
    localStorage.setItem('user', JSON.stringify(App.me));
    refreshProfileSummary();
  });

  App.onLogin.forEach((fn) => fn(App.me));
}

function logout(skipRemote) {
  const token = localStorage.getItem('token');
  if (!skipRemote && token) {
    fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    }).catch(() => {});
  }
  socket.disconnect();
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('mustChange');
  App.me = null;
  App.currentRoomId = null;
  App.rooms = [];
  App.chatFolders = [];
  App.users = [];
  App.meetings = [];
  App.tasks = [];
  App.boards = [];
  $('messages').textContent = '';
  showMainView('empty');
  $('chat-app').classList.remove('show-chat');
  clearAuthForms();
  showAuthCard('login-box');
  App.onLogout.forEach((fn) => fn());
}

$('btn-logout').addEventListener('click', () => logout(false));

// Старт при загрузке страницы
const savedUser = localStorage.getItem('user');
if (localStorage.getItem('token') && savedUser) {
  try {
    App.me = JSON.parse(savedUser);
    if (localStorage.getItem('mustChange')) showAuthCard('change-box');
    else showApp(App.me);
  } catch (e) {
    localStorage.clear();
  }
}
