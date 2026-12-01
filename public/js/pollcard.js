// Голосования в чате: карточка опроса, голосование, обновление
(function () {
  const pollMap = {};

  const css = document.createElement('style');
  css.textContent =
    '.msg.msg-poll{min-width:260px;max-width:340px}' +
    '.poll-q{font-weight:bold;margin-bottom:2px}' +
    '.poll-hint{font-size:12px;color:#8a949e;margin-bottom:8px}' +
    '.poll-opt{margin:8px 0;cursor:pointer}.poll-opt.closed{cursor:default}' +
    '.poll-row{display:flex;align-items:center;gap:8px}' +
    '.poll-dot{flex:none;width:18px;height:18px;border:2px solid #b8c0cc;border-radius:50%;box-sizing:border-box;color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center}' +
    '.poll-opt.mine .poll-dot{background:#3390ec;border-color:#3390ec}' +
    '.poll-text{flex:1;word-break:break-word}.poll-pct{font-weight:bold;font-size:13px}' +
    '.poll-bar{height:6px;border-radius:3px;background:rgba(51,144,236,.15);margin:4px 0 0 26px;overflow:hidden}' +
    '.poll-bar i{display:block;height:100%;background:#3390ec;border-radius:3px}' +
    '.poll-voters{font-size:11px;color:#8a949e;margin:2px 0 0 26px}' +
    '.poll-foot{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#8a949e;margin-top:8px}' +
    '.poll-foot button{width:auto;padding:4px 10px;font-size:12px}';
  document.head.appendChild(css);

  function el(cls, text) {
    const d = document.createElement('div');
    d.className = cls;
    if (text !== undefined) d.textContent = text;
    return d;
  }

  async function vote(poll, option) {
    if (poll.closed) return;
    let ids = poll.options.filter((o) => o.mine).map((o) => o.id);
    if (poll.multiple) {
      ids = ids.includes(option.id) ? ids.filter((i) => i !== option.id) : ids.concat(option.id);
    } else {
      ids = ids.includes(option.id) ? [] : [option.id];
    }
    const r = await api('POST', '/api/polls/' + poll.id + '/vote', { optionIds: ids });
    if (!r.ok) return alert(r.data.error || 'Не удалось проголосовать');
    store(r.data);
  }

  async function closePoll(poll) {
    if (!confirm('Завершить опрос? Голосовать больше будет нельзя.')) return;
    const r = await api('POST', '/api/polls/' + poll.id + '/close');
    if (!r.ok) return alert(r.data.error || 'Не удалось завершить опрос');
    store(r.data);
  }

  function view(poll) {
    const card = el('poll');
    card.appendChild(el('poll-q', poll.question));
    card.appendChild(
      el(
        'poll-hint',
        (poll.anonymous ? 'Анонимный опрос' : 'Открытый опрос') +
          ' · ' + (poll.multiple ? 'Несколько ответов' : 'Один ответ')
      )
    );

    poll.options.forEach((o) => {
      const pct = poll.total_voters ? Math.round((o.votes * 100) / poll.total_voters) : 0;
      const opt = el('poll-opt' + (o.mine ? ' mine' : '') + (poll.closed ? ' closed' : ''));
      const row = el('poll-row');
      row.append(el('poll-dot', o.mine ? '\u2713' : ''), el('poll-text', o.text), el('poll-pct', pct + '%'));
      const bar = el('poll-bar');
      const fill = document.createElement('i');
      fill.style.width = pct + '%';
      bar.appendChild(fill);
      opt.append(row, bar);
      if (!poll.anonymous && o.voters.length) opt.appendChild(el('poll-voters', o.voters.join(', ')));
      opt.addEventListener('click', () => vote(poll, o));
      card.appendChild(opt);
    });

    const foot = el('poll-foot');
    foot.appendChild(el('', poll.closed ? 'Опрос завершён' : 'Проголосовало: ' + poll.total_voters));
    if (!poll.closed && me && poll.created_by === me.id) {
      const b = document.createElement('button');
      b.className = 'secondary';
      b.textContent = 'Завершить опрос';
      b.addEventListener('click', () => closePoll(poll));
      foot.appendChild(b);
    }
    card.appendChild(foot);
    return card;
  }

  function paint(box, poll) {
    const fresh = view(poll);
    const old = box.querySelector('.poll');
    if (old) return old.replaceWith(fresh);
    const anchor = box.querySelector('.msg-meta') || box.querySelector('.msg-time');
    box.insertBefore(fresh, anchor);
  }

  function store(poll) {
    pollMap[poll.id] = poll;
    messagesEl.querySelectorAll('[data-poll="' + poll.id + '"]').forEach((b) => paint(b, poll));
  }

  const addBase = addMessage;
  addMessage = function (m) {
    addBase(m);
    if (!m.poll_id) return;
    const box = messagesEl.lastElementChild;
    if (m.poll) pollMap[m.poll_id] = m.poll;
    const poll = pollMap[m.poll_id];
    if (!box || !poll) return;
    box.classList.add('msg-poll');
    box.dataset.poll = m.poll_id;
    const t = box.querySelector('.msg-text');
    if (t) t.remove();
    paint(box, poll);
  };

  const openBase = openRoom;
  openRoom = async function (id, title) {
    const r = await api('GET', '/api/polls?roomId=' + id);
    if (r.ok) r.data.forEach((p) => (pollMap[p.id] = p));
    await openBase(id, title);
  };

  socket.on('poll-updated', async ({ pollId, roomId }) => {
    if (roomId !== currentRoomId) return;
    const r = await api('GET', '/api/polls/' + pollId);
    if (r.ok) store(r.data);
  });
})();