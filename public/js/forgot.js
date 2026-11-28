// Забыли пароль: временный пароль вводится на том же экране

(function () {
  const form = $('forgot-password-form');

  // Заменяем кнопку на копию, чтобы убрать старый обработчик
  const oldButton = $('btn-send-temp');
  const sendButton = oldButton.cloneNode(true);
  oldButton.replaceWith(sendButton);

  // Прямая кнопка ко входу на шаге с почтой
  const backFromEmail = document.createElement('button');
  backFromEmail.className = 'secondary';
  backFromEmail.textContent = 'Назад ко входу';
  form.appendChild(backFromEmail);

  // Второй шаг: ввод временного пароля из письма
  const step = document.createElement('div');
  step.className = 'hidden';
  step.innerHTML =
    '<p id="forgot-sent-text"></p>' +
    '<input type="password" id="forgot-temp" placeholder="Временный пароль из письма" ' +
    'autocomplete="off" spellcheck="false">' +
    '<button id="btn-temp-login">Войти</button>' +
    '<button id="btn-temp-resend" class="secondary">Отправить пароль ещё раз</button>' +
    '<button id="btn-temp-back" class="secondary">Назад ко входу</button>';
  form.appendChild(step);

  let tempEmail = '';

  function showEmailStep() {
    Array.from(form.children).forEach((el) => el.classList.toggle('hidden', el === step));
  }

  function showCodeStep() {
    Array.from(form.children).forEach((el) => el.classList.toggle('hidden', el !== step));
    $('forgot-sent-text').textContent =
      'Мы отправили временный пароль на ' + tempEmail + '. Введите его ниже.';
    $('forgot-temp').focus();
  }

  function toLogin() {
    showScreen('login-box');
    clearForms();
    showEmailStep();
  }

  // Отправить временный пароль на почту
  async function sendTemp(isResend) {
    if (!isResend) tempEmail = $('forgot-email').value.trim();

    const result = await api('POST', '/api/auth/forgot-password', { email: tempEmail });
    if (!result.ok) return setMsg('forgot-message', result.data.error, true);

    if (isResend) {
      setMsg('forgot-message', 'Новый временный пароль отправлен.', false);
    } else {
      setMsg('forgot-message', '', false);
      showCodeStep();
    }
  }

  sendButton.addEventListener('click', () => sendTemp(false));
  $('btn-temp-resend').addEventListener('click', () => sendTemp(true));
  backFromEmail.addEventListener('click', toLogin);
  $('btn-temp-back').addEventListener('click', toLogin);

  // Вход по временному паролю
  $('btn-temp-login').addEventListener('click', async () => {
    const result = await api('POST', '/api/auth/login', {
      email: tempEmail,
      password: $('forgot-temp').value,
    });
    if (!result.ok) return setMsg('forgot-message', result.data.error, true);

    localStorage.setItem('token', result.data.token);
    localStorage.setItem('user', JSON.stringify(result.data.user));
    me = result.data.user;
    $('forgot-temp').value = '';
    setMsg('forgot-message', '', false);

    if (result.data.mustChangePassword) {
      localStorage.setItem('mustChange', '1');
      showScreen('change-box');
    } else {
      showApp(me);
    }
  });

  // При каждом открытии "Забыли" начинаем с шага с почтой
  ['btn-go-forgot', 'btn-forgot-password'].forEach((id) => {
    $(id).addEventListener('click', showEmailStep);
  });
})();