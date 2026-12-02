// ---------- Модуль опросов и голосований в реальном времени ----------
const pollCache = new Map();

function ensurePollModal() {
  let modal = $('poll-modal');
  if (modal) return modal;

  modal = el('div', 'modal hidden');
  modal.id = 'poll-modal';
  const box = el('div', 'modal-box');

  const head = el('div', 'modal-head');
  head.appendChild(el('h2', '', 'Новый опрос'));
  const xBtn = el('button', 'btn-icon-soft', '×');
  xBtn.type = 'button';
  xBtn.addEventListener('click', () => modal.classList.add('hidden'));
  head.appendChild(xBtn);
  box.appendChild(head);

  const qField = el('div', 'form-field');
  const qLabel = el('label', '', 'Вопрос');
  qLabel.htmlFor = 'poll-question-input';
  const qInput = document.createElement('input');
  qInput.type = 'text';
  qInput.id = 'poll-question-input';
  qInput.maxLength = 300;
  qInput.placeholder = 'Например, Когда проводим командный синк?';
  qField.append(qLabel, qInput);
  box.appendChild(qField);

  const optsLabel = el('label', 'field-label', 'Варианты ответа');
  box.appendChild(optsLabel);

  const optsWrap = el('div');
  optsWrap.id = 'poll-options-wrap';
  optsWrap.style.display = 'flex';
  optsWrap.style.flexDirection = 'column';
  optsWrap.style.gap = '8px';
  optsWrap.style.marginBottom = '10px';
  box.appendChild(optsWrap);

  const addOptBtn = el('button', 'btn-secondary small', '+ Добавить вариант');
  addOptBtn.type = 'button';
  addOptBtn.id = 'btn-poll-add-opt';
  addOptBtn.addEventListener('click', () => {
    if (optsWrap.children.length >= 10) return toast('Максимум 10 вариантов ответа');
    addPollOptionInput(optsWrap, '');
  });
  box.appendChild(addOptBtn);

  const flags = el('div', 'members-checklist');
  flags.style.marginTop = '12px';
  const lMulti = el('label');
  const cbMulti = document.createElement('input');
  cbMulti.type = 'checkbox';
  cbMulti.id = 'poll-multiple';
  lMulti.append(cbMulti, document.createTextNode('Можно выбрать несколько вариантов'));

  const lAnon = el('label');
  const cbAnon = document.createElement('input');
  cbAnon.type = 'checkbox';
  cbAnon.id = 'poll-anonymous';
  lAnon.append(cbAnon, document.createTextNode('Анонимное голосование'));
  flags.append(lMulti, lAnon);
  box.appendChild(flags);

  const msg = el('p', 'form-feedback');
  msg.id = 'poll-msg';
  box.appendChild(msg);

  const actions = el('div', 'modal-actions');
  const cancelBtn = el('button', 'btn-secondary', 'Отмена');
  cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
  const createBtn = el('button', 'btn-primary', 'Опубликовать опрос');
  createBtn.type = 'button';
  createBtn.addEventListener('click', submitPollCreate);
  actions.append(cancelBtn, createBtn);
  box.appendChild(actions);

  modal.appendChild(box);
  document.body.appendChild(modal);
  return modal;
}

function addPollOptionInput(wrap, value) {
  const row = el('div');
  row.style.display = 'flex';
  row.style.gap = '6px';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 200;
  input.placeholder = `Вариант ${wrap.children.length + 1}`;
  input.value = value || '';
  row.appendChild(input);

  if (wrap.children.length >= 2) {
    const rm = el('button', 'btn-icon-soft', '×');
    rm.type = 'button';
    rm.addEventListener('click', () => row.remove());
    row.appendChild(rm);
  }
  wrap.appendChild(row);
}

function openPollModal() {
  if (!App.currentRoomId) return toast('Сначала откройте чат', 'error');
  const modal = ensurePollModal();
  $('poll-question-input').value = '';
  $('poll-multiple').checked = false;
  $('poll-anonymous').checked = false;
  setMsg('poll-msg', '', false);

  const wrap = $('poll-options-wrap');
  wrap.textContent = '';
  addPollOptionInput(wrap, '');
  addPollOptionInput(wrap, '');
  modal.classList.remove('hidden');
  $('poll-question-input').focus();
}

async function submitPollCreate() {
  const question = $('poll-question-input').value.trim();
  const options = [...$('poll-options-wrap').querySelectorAll('input')]
    .map((i) => i.value.trim())
    .filter(Boolean);

  if (question.length < 2) return setMsg('poll-msg', 'Напишите вопрос опроса', true);
  if (options.length < 2) return setMsg('poll-msg', 'Нужно минимум 2 варианта ответа', true);

  const r = await api('POST', '/api/polls', {
    roomId: App.currentRoomId,
    question,
    options,
    multiple: $('poll-multiple').checked,
    anonymous: $('poll-anonymous').checked,
  });
  if (!r.ok) return setMsg('poll-msg', r.data.error || 'Не удалось создать опрос', true);
  $('poll-modal').classList.add('hidden');
}

function renderPollCard(container, poll, msg) {
  container.textContent = '';
  container.dataset.pollId = poll.id;

  const isOwn = App.me && Number(poll.created_by) === Number(App.me.id);
  const authorRow = el('div', 'msg-author-row');
  authorRow.appendChild(el('span', 'msg-author', poll.author || msg.user_name || 'Сотрудник'));
  container.appendChild(authorRow);

  container.appendChild(el('div', 'poll-q', poll.question));
  const hints = [];
  if (poll.anonymous) hints.push('Анонимный');
  if (poll.multiple) hints.push('Несколько вариантов');
  else hints.push('Один вариант');
  if (poll.closed) hints.push('Завершён');
  container.appendChild(el('div', 'poll-hint', hints.join(' · ')));

  const totalVotes = (poll.options || []).reduce((acc, o) => acc + (Number(o.votes) || 0), 0);

  (poll.options || []).forEach((opt) => {
    const optDiv = el('div', 'poll-opt' + (opt.mine ? ' mine' : '') + (poll.closed ? ' closed' : ''));
    const row = el('div', 'poll-row');
    const dot = el('span', 'poll-dot', opt.mine ? '✓' : '');
    const txt = el('span', 'poll-text', opt.text);
    const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
    const pctEl = el('span', 'poll-pct', `${pct}%`);
    row.append(dot, txt, pctEl);
    optDiv.appendChild(row);

    const bar = el('div', 'poll-bar');
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    optDiv.appendChild(bar);

    if (!poll.anonymous && Array.isArray(opt.voters) && opt.voters.length) {
      optDiv.appendChild(el('div', 'poll-voters', `${opt.votes}: ${opt.voters.join(', ')}`));
    } else if (opt.votes > 0) {
      optDiv.appendChild(el('div', 'poll-voters', `Голосов: ${opt.votes}`));
    }

    if (!poll.closed) {
      optDiv.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof ChatState !== 'undefined' && ChatState.selecting) return;
        voteOnPoll(poll, opt.id);
      });
    }
    container.appendChild(optDiv);
  });

  const foot = el('div', 'poll-foot');
  foot.appendChild(el('span', '', `Проголосовало: ${poll.total_voters || 0}`));

  if (isOwn && !poll.closed) {
    const closeBtn = el('button', 'btn-ghost small', 'Завершить');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const res = await api('POST', `/api/polls/${poll.id}/close`);
      if (!res.ok) return toast(res.data.error || 'Не удалось завершить опрос', 'error');
      pollCache.set(Number(res.data.id), res.data);
      refreshPollNodes(res.data);
    });
    foot.appendChild(closeBtn);
  }
  container.appendChild(foot);
}

async function voteOnPoll(poll, optionId) {
  let nextIds;
  const currentlyMine = (poll.options || []).filter((o) => o.mine).map((o) => Number(o.id));
  if (poll.multiple) {
    if (currentlyMine.includes(Number(optionId))) {
      nextIds = currentlyMine.filter((id) => id !== Number(optionId));
    } else {
      nextIds = [...currentlyMine, Number(optionId)];
    }
  } else {
    nextIds = currentlyMine.includes(Number(optionId)) ? [] : [Number(optionId)];
  }

  const r = await api('POST', `/api/polls/${poll.id}/vote`, { optionIds: nextIds });
  if (!r.ok) return toast(r.data.error || 'Не удалось проголосовать', 'error');
  pollCache.set(Number(r.data.id), r.data);
  refreshPollNodes(r.data);
}

function renderPollIntoMessage(container, msg) {
  if (msg.poll) {
    pollCache.set(Number(msg.poll.id), msg.poll);
    renderPollCard(container, msg.poll, msg);
    return;
  }
  const cached = pollCache.get(Number(msg.poll_id));
  if (cached) {
    renderPollCard(container, cached, msg);
    return;
  }
  container.textContent = 'Загрузка опроса...';
  api('GET', `/api/polls/${msg.poll_id}`).then((r) => {
    if (r.ok && r.data) {
      pollCache.set(Number(r.data.id), r.data);
      renderPollCard(container, r.data, msg);
    }
  });
}

function refreshPollNodes(poll) {
  document.querySelectorAll(`[data-poll-id="${poll.id}"]`).forEach((node) => {
    renderPollCard(node, poll, { user_name: poll.author });
  });
}

App.onOpenRoom.push(async (roomId) => {
  const r = await api('GET', `/api/polls?roomId=${roomId}`);
  if (r.ok && Array.isArray(r.data)) {
    r.data.forEach((p) => pollCache.set(Number(p.id), p));
  }
});

socket.on('poll-updated', async ({ pollId, roomId }) => {
  if (Number(roomId) !== Number(App.currentRoomId)) return;
  const r = await api('GET', `/api/polls/${pollId}`);
  if (r.ok && r.data) {
    pollCache.set(Number(r.data.id), r.data);
    refreshPollNodes(r.data);
  }
});
