// ---------- Треды (ветки обсуждений по конкретному сообщению) ----------
const ThreadState = {
  rootId: null,
  roomId: null,
  rootMsg: null,
  replies: [],
};

function pluralReplies(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} ответ`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} ответа`;
  return `${n} ответов`;
}

function renderThreadBarInto(container, messageId, summary) {
  if (!container) return;
  container.textContent = '';
  const count = Number(summary && summary.thread_count) || 0;
  if (count <= 0) return;

  const btn = el('button', 'msg-thread-bar');
  btn.type = 'button';

  const participants = Array.isArray(summary.thread_participants) ? summary.thread_participants : [];
  if (participants.length) {
    const avStack = el('span', 'thread-avatar-stack');
    participants.slice(0, 3).forEach((p) => {
      avStack.appendChild(createAvatar(p, 'xs', false));
    });
    btn.appendChild(avStack);
  }

  btn.appendChild(el('span', 'thread-bar-count', pluralReplies(count)));
  if (summary.thread_last_at) {
    btn.appendChild(el('span', 'thread-bar-time', '· ' + formatShortTime(summary.thread_last_at)));
  }
  btn.appendChild(el('span', 'thread-bar-arrow', 'Открыть тред →'));

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openThread(messageId);
  });
  container.appendChild(btn);
}

function closeThread() {
  ThreadState.rootId = null;
  ThreadState.roomId = null;
  ThreadState.rootMsg = null;
  ThreadState.replies = [];
  const drawer = $('thread-drawer');
  if (drawer) drawer.classList.add('hidden');
}

$('btn-close-thread').addEventListener('click', closeThread);

async function openThread(messageId) {
  const id = Number(messageId);
  if (!id) return;

  // Скрываем панель информации, чтобы правые панели не конфликтовали
  $('room-drawer').classList.add('hidden');
  const drawer = $('thread-drawer');
  drawer.classList.remove('hidden');

  const room = App.currentRoomId ? findRoomById(App.currentRoomId) : null;
  $('thread-room-name').textContent = room ? room.name || 'Чат' : '';
  $('thread-root-card').textContent = '';
  $('thread-root-card').appendChild(el('div', 'dep-empty', 'Загрузка ветки...'));
  $('thread-messages').textContent = '';
  $('thread-count-divider').textContent = 'Ответы в ветке';

  const r = await api('GET', `/api/chat/messages/${id}/thread`);
  if (!r.ok || !r.data || !r.data.root) {
    toast((r.data && r.data.error) || 'Не удалось открыть тред', 'error');
    closeThread();
    return;
  }

  ThreadState.rootMsg = r.data.root;
  ThreadState.rootId = Number(r.data.root.id);
  ThreadState.roomId = Number(r.data.root.room_id);
  ThreadState.replies = Array.isArray(r.data.replies) ? r.data.replies : [];

  renderThreadRoot();
  renderThreadReplies();
  renderThreadMentionChips();
  $('thread-input').focus();
}

function renderThreadRoot() {
  const card = $('thread-root-card');
  const root = ThreadState.rootMsg;
  if (!card || !root) return;
  card.textContent = '';

  const head = el('div', 'thread-msg-head');
  head.appendChild(createAvatar({ name: root.user_name, avatar_url: root.user_avatar }, 'sm', false));
  const who = el('div', 'thread-msg-who');
  who.appendChild(el('strong', '', root.user_name || 'Сотрудник'));
  const sub = [root.user_position, formatShortTime(root.created_at)].filter(Boolean).join(' · ');
  if (sub) who.appendChild(el('span', 'muted-meta', sub));
  head.appendChild(who);
  card.appendChild(head);

  if (root.image_url) {
    const img = document.createElement('img');
    img.className = 'msg-img';
    img.src = root.image_url;
    img.alt = root.file_name || 'Изображение';
    img.addEventListener('click', () => openLightbox(root.image_url));
    card.appendChild(img);
  }
  if (root.file_url) {
    const a = el('a', 'msg-file');
    a.href = root.file_url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = root.file_name || 'Файл';
    a.appendChild(document.createTextNode('📎 '));
    a.appendChild(el('span', 'msg-file-name', root.file_name || 'Документ'));
    card.appendChild(a);
  }
  if (root.text) {
    const txt = el('div', 'thread-root-text');
    renderRichText(txt, root.text);
    card.appendChild(txt);
  }
}

function createThreadReplyNode(m) {
  const isOwn = App.me && Number(m.user_id) === Number(App.me.id);
  const item = el('div', 'thread-reply-item' + (isOwn ? ' own' : ''));
  item.dataset.id = m.id;

  const head = el('div', 'thread-msg-head');
  head.appendChild(createAvatar({ name: m.user_name, avatar_url: m.user_avatar }, 'xs', false));
  const who = el('div', 'thread-msg-who');
  who.appendChild(el('strong', '', m.user_name || 'Сотрудник'));
  who.appendChild(el('span', 'muted-meta', formatShortTime(m.created_at) + (m.edited_at ? ' · изм.' : '')));
  head.appendChild(who);

  if (isOwn) {
    const delBtn = el('button', 'btn-icon-soft thread-del-btn', '×');
    delBtn.type = 'button';
    delBtn.title = 'Удалить ответ';
    delBtn.addEventListener('click', async () => {
      const ok = await confirmModal('Удалить ответ из треда?', 'Сообщение будет удалено для всех участников.', 'Удалить');
      if (!ok) return;
      socket.emit('delete-messages', { messageIds: [m.id] }, (res) => {
        if (res && res.error) toast(res.error, 'error');
      });
    });
    head.appendChild(delBtn);
  }
  item.appendChild(head);

  if (m.text) {
    const body = el('div', 'thread-reply-text');
    renderRichText(body, m.text);
    item.appendChild(body);
  }

  const reactWrap = el('div', 'msg-reactions');
  if (typeof renderReactionsInto === 'function') {
    renderReactionsInto(reactWrap, m.id, m.reactions || []);
  }
  item.appendChild(reactWrap);

  const foot = el('div', 'thread-reply-foot');
  const likeBtn = el('button', 'thread-mini-act', '👍');
  likeBtn.type = 'button';
  likeBtn.title = 'Реакция';
  likeBtn.addEventListener('click', () => {
    if (typeof toggleReaction === 'function') toggleReaction(m.id, '👍');
  });
  foot.appendChild(likeBtn);

  if (m.also_in_room) {
    foot.appendChild(el('span', 'thread-also-pill', 'Также в чате'));
  }
  item.appendChild(foot);

  return item;
}

function renderThreadReplies() {
  const list = $('thread-messages');
  const div = $('thread-count-divider');
  if (!list || !div) return;
  list.textContent = '';

  const count = ThreadState.replies.length;
  div.textContent = count > 0
    ? pluralReplies(count)
    : 'Пока нет ответов — напишите первый комментарий по теме';

  ThreadState.replies.forEach((m) => {
    list.appendChild(createThreadReplyNode(m));
  });

  const body = $('thread-body');
  if (body) body.scrollTop = body.scrollHeight;
}

async function renderThreadMentionChips() {
  const bar = $('thread-mention-chips');
  if (!bar || !ThreadState.roomId) return;
  bar.textContent = '';

  const r = await api('GET', `/api/chat/rooms/${ThreadState.roomId}/members`);
  const members = r.ok && Array.isArray(r.data) ? r.data : [];
  const others = members.filter((u) => !App.me || Number(u.id) !== Number(App.me.id)).slice(0, 6);
  if (!others.length) return;

  bar.appendChild(el('span', 'muted-meta', 'Упомянуть:'));
  others.forEach((u) => {
    const firstName = (u.name || '').trim().split(/\s+/)[0] || u.name;
    const chip = el('button', 'thread-mention-chip', '@' + firstName);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      const inp = $('thread-input');
      const prefix = inp.value && !inp.value.endsWith(' ') ? ' ' : '';
      inp.value += `${prefix}@${firstName} `;
      inp.focus();
    });
    bar.appendChild(chip);
  });
}

function sendThreadMessage() {
  if (!ThreadState.rootId || !ThreadState.roomId) return;
  const input = $('thread-input');
  const text = input.value.trim();
  if (!text) return;

  const alsoInRoom = $('thread-also-room').checked;
  socket.emit(
    'send-message',
    {
      roomId: ThreadState.roomId,
      text,
      threadRootId: ThreadState.rootId,
      alsoInRoom,
    },
    (res) => {
      if (res && res.error) return toast(res.error, 'error');
      input.value = '';
      $('thread-also-room').checked = false;
    }
  );
}

$('btn-thread-send').addEventListener('click', sendThreadMessage);
$('thread-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendThreadMessage();
  }
});

// Обновления тредов в реальном времени
socket.on('thread-message', ({ roomId, threadRootId, message, threadSummary }) => {
  if (Number(roomId) === Number(App.currentRoomId)) {
    const parentNode = $('messages').querySelector(`[data-id="${threadRootId}"]`);
    if (parentNode) {
      const slot = parentNode.querySelector('.msg-thread-slot');
      if (slot) renderThreadBarInto(slot, threadRootId, threadSummary);
    }
  }

  if (ThreadState.rootId && Number(ThreadState.rootId) === Number(threadRootId)) {
    if (!ThreadState.replies.some((x) => Number(x.id) === Number(message.id))) {
      ThreadState.replies.push(message);
      renderThreadReplies();
    }
  }
});

socket.on('reaction-updated', ({ messageId, reactions }) => {
  if (!ThreadState.rootId) return;
  const item = ThreadState.replies.find((x) => Number(x.id) === Number(messageId));
  if (!item) return;
  item.reactions = reactions;
  const node = $('thread-messages').querySelector(`[data-id="${messageId}"] .msg-reactions`);
  if (node && typeof renderReactionsInto === 'function') {
    renderReactionsInto(node, messageId, reactions);
  }
});

socket.on('messages-deleted', ({ ids }) => {
  if (!ThreadState.rootId || !Array.isArray(ids)) return;
  if (ids.includes(ThreadState.rootId)) {
    closeThread();
    return;
  }
  const before = ThreadState.replies.length;
  ThreadState.replies = ThreadState.replies.filter((x) => !ids.includes(Number(x.id)));
  if (ThreadState.replies.length !== before) {
    renderThreadReplies();
    const parentNode = $('messages').querySelector(`[data-id="${ThreadState.rootId}"]`);
    const slot = parentNode && parentNode.querySelector('.msg-thread-slot');
    if (slot) {
      const participants = [];
      const seen = new Set();
      ThreadState.replies.forEach((m) => {
        if (!seen.has(m.user_id) && participants.length < 3) {
          seen.add(m.user_id);
          participants.push({ id: m.user_id, name: m.user_name, avatar_url: m.user_avatar });
        }
      });
      renderThreadBarInto(slot, ThreadState.rootId, {
        thread_count: ThreadState.replies.length,
        thread_last_at: ThreadState.replies.length ? ThreadState.replies[ThreadState.replies.length - 1].created_at : null,
        thread_participants: participants,
      });
    }
  }
});
