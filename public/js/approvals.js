// ---------- Центр согласований и заявок (вкладка + карточки прямо в чатах) ----------
const approvalCache = new Map();

const APPROVAL_TYPES = [
  { id: 'vacation', label: 'Отпуск' },
  { id: 'day_off', label: 'Отгул' },
  { id: 'business_trip', label: 'Командировка' },
  { id: 'purchase', label: 'Закупка / бюджет' },
  { id: 'access', label: 'Доступ к сервису' },
  { id: 'other', label: 'Другое согласование' },
];

const APPROVAL_TYPE_MAP = Object.fromEntries(APPROVAL_TYPES.map((t) => [t.id, t.label]));

const APPROVAL_STATUS_MAP = {
  pending: { label: 'Ожидает решения', cls: 'st-pending' },
  approved: { label: 'Согласовано', cls: 'st-approved' },
  rejected: { label: 'Отклонено', cls: 'st-rejected' },
  cancelled: { label: 'Отозвано', cls: 'st-cancelled' },
};

const ApprovalUIState = {
  search: '',
  statusFilter: 'all',
  typeFilter: 'all',
};

function fmtAppDate(d) {
  if (!d) return '';
  const s = String(d).slice(0, 10);
  const dt = new Date(s + 'T00:00:00');
  if (Number.isNaN(dt.getTime())) return s;
  return dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateRange(a) {
  if (!a.date_from && !a.date_to) return '';
  if (a.date_from && a.date_to && a.date_from !== a.date_to) {
    return `${fmtAppDate(a.date_from)} — ${fmtAppDate(a.date_to)}`;
  }
  return fmtAppDate(a.date_from || a.date_to);
}

async function loadApprovals() {
  const r = await api('GET', '/api/approvals');
  if (!r.ok || !Array.isArray(r.data)) return;
  App.approvals = r.data;
  r.data.forEach((a) => approvalCache.set(Number(a.id), a));
  updateApprovalBadge();
  renderApprovalsSidebar();
  if (App.activeView === 'approvals') renderApprovalsBoard();
  App.onApprovalsLoaded.forEach((fn) => fn(App.approvals));
}

function updateApprovalBadge() {
  const badge = $('badge-approvals');
  if (!badge) return;
  const count = App.me
    ? App.approvals.filter((a) => a.status === 'pending' && Number(a.approver_id) === Number(App.me.id)).length
    : 0;
  badge.textContent = count > 99 ? '99+' : String(count);
  badge.classList.toggle('hidden', count <= 0);
}

function getScopedApprovals() {
  const myId = App.me ? Number(App.me.id) : 0;
  return App.approvals.filter((a) => {
    if (App.approvalScope === 'inbox') return Number(a.approver_id) === myId;
    if (App.approvalScope === 'mine') return Number(a.requester_id) === myId;
    return true;
  });
}

function renderApprovalsSidebar() {
  const box = $('approvals-sidebar-summary');
  if (!box) return;
  box.textContent = '';

  const myId = App.me ? Number(App.me.id) : 0;
  const inboxPending = App.approvals.filter((a) => a.status === 'pending' && Number(a.approver_id) === myId).length;
  const myPending = App.approvals.filter((a) => a.status === 'pending' && Number(a.requester_id) === myId).length;
  const approvedCount = App.approvals.filter((a) => a.status === 'approved').length;
  const rejectedCount = App.approvals.filter((a) => a.status === 'rejected').length;

  const rows = [
    { label: 'На подписи у меня', val: inboxPending, warn: inboxPending > 0 },
    { label: 'Мои на рассмотрении', val: myPending },
    { label: 'Согласовано', val: approvedCount },
    { label: 'Отклонено', val: rejectedCount },
    { label: 'Всего заявок', val: App.approvals.length },
  ];

  rows.forEach((r) => {
    const row = el('div', 'summary-row' + (r.warn ? ' warn' : ''));
    row.appendChild(el('span', '', r.label));
    row.appendChild(el('strong', '', String(r.val)));
    box.appendChild(row);
  });
}

async function submitApprovalDecision(approvalId, action, comment) {
  const r = await api('POST', `/api/approvals/${approvalId}/decision`, { action, comment });
  if (!r.ok) {
    toast((r.data && r.data.error) || 'Не удалось обновить заявку', 'error');
    return null;
  }
  const updated = r.data;
  approvalCache.set(Number(updated.id), updated);
  upsertApprovalInState(updated);
  refreshApprovalNodes(updated);
  toast(
    action === 'approve'
      ? 'Заявка согласована'
      : action === 'reject'
        ? 'Заявка отклонена'
        : 'Заявка отозвана',
    action === 'approve' ? 'ok' : ''
  );
  return updated;
}

function upsertApprovalInState(item) {
  const idx = App.approvals.findIndex((x) => Number(x.id) === Number(item.id));
  if (idx >= 0) App.approvals[idx] = item;
  else App.approvals.unshift(item);
  updateApprovalBadge();
  renderApprovalsSidebar();
  if (App.activeView === 'approvals') renderApprovalsBoard();
}

function renderApprovalsBoard() {
  const root = $('approvals-view');
  if (!root) return;
  root.textContent = '';

  const myId = App.me ? Number(App.me.id) : 0;
  const scoped = getScopedApprovals();
  const filtered = scoped.filter((a) => {
    if (ApprovalUIState.statusFilter !== 'all' && a.status !== ApprovalUIState.statusFilter) return false;
    if (ApprovalUIState.typeFilter !== 'all' && a.type !== ApprovalUIState.typeFilter) return false;
    if (ApprovalUIState.search) {
      const q = ApprovalUIState.search.toLowerCase();
      const hay = `${a.title} ${a.description || ''} ${a.requester_name} ${a.approver_name} ${a.amount || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Topbar
  const topbar = el('div', 'tasks-topbar');
  const titleWrap = el('div', '');
  titleWrap.appendChild(el('h2', '', 'Центр согласований'));
  const inboxPending = App.approvals.filter((a) => a.status === 'pending' && Number(a.approver_id) === myId).length;
  const metaText = inboxPending > 0
    ? `Ожидают вашей подписи: ${inboxPending} · Всего в работе: ${scoped.length}`
    : `Заявок по фильтру: ${filtered.length}`;
  titleWrap.appendChild(el('div', 'tasks-topbar-meta', metaText));
  topbar.appendChild(titleWrap);

  const controls = el('div', 'tasks-topbar-controls');
  const searchIn = document.createElement('input');
  searchIn.type = 'search';
  searchIn.className = 'search-input tasks-search-in';
  searchIn.placeholder = 'Поиск заявок...';
  searchIn.value = ApprovalUIState.search;
  searchIn.addEventListener('input', () => {
    ApprovalUIState.search = searchIn.value.trim();
    renderApprovalsBoard();
  });

  const statusSel = document.createElement('select');
  statusSel.className = 'tasks-prio-filter';
  [
    { v: 'all', l: 'Все статусы' },
    { v: 'pending', l: 'Ожидают решения' },
    { v: 'approved', l: 'Согласовано' },
    { v: 'rejected', l: 'Отклонено' },
    { v: 'cancelled', l: 'Отозвано' },
  ].forEach((o) => {
    const opt = el('option', '', o.l);
    opt.value = o.v;
    statusSel.appendChild(opt);
  });
  statusSel.value = ApprovalUIState.statusFilter;
  statusSel.addEventListener('change', () => {
    ApprovalUIState.statusFilter = statusSel.value;
    renderApprovalsBoard();
  });

  const typeSel = document.createElement('select');
  typeSel.className = 'tasks-prio-filter';
  const allTypeOpt = el('option', '', 'Все категории');
  allTypeOpt.value = 'all';
  typeSel.appendChild(allTypeOpt);
  APPROVAL_TYPES.forEach((t) => {
    const opt = el('option', '', t.label);
    opt.value = t.id;
    typeSel.appendChild(opt);
  });
  typeSel.value = ApprovalUIState.typeFilter;
  typeSel.addEventListener('change', () => {
    ApprovalUIState.typeFilter = typeSel.value;
    renderApprovalsBoard();
  });

  const newBtn = el('button', 'btn-primary small nowrap', '+ Подать заявку');
  newBtn.type = 'button';
  newBtn.addEventListener('click', () => openApprovalModal());

  controls.append(searchIn, statusSel, typeSel, newBtn);
  topbar.appendChild(controls);
  root.appendChild(topbar);

  // KPI strip
  const kpiStrip = el('div', 'approvals-kpi-strip');
  const myPending = App.approvals.filter((a) => a.status === 'pending' && Number(a.requester_id) === myId).length;
  const approvedTotal = App.approvals.filter((a) => a.status === 'approved').length;
  const rejectedTotal = App.approvals.filter((a) => a.status === 'rejected').length;

  [
    { label: 'На подписи у меня', val: inboxPending, cls: inboxPending > 0 ? 'kpi-amber' : '' },
    { label: 'Мои на рассмотрении', val: myPending, cls: 'kpi-blue' },
    { label: 'Согласовано', val: approvedTotal, cls: 'kpi-green' },
    { label: 'Отклонено', val: rejectedTotal, cls: 'kpi-red' },
  ].forEach((k) => {
    const card = el('div', 'approval-kpi-card ' + k.cls);
    card.appendChild(el('span', 'approval-kpi-label', k.label));
    card.appendChild(el('strong', 'approval-kpi-val', String(k.val)));
    kpiStrip.appendChild(card);
  });
  root.appendChild(kpiStrip);

  // Body list
  const body = el('div', 'approvals-board-body');
  if (!filtered.length) {
    const empty = el('div', 'empty-card');
    empty.style.margin = '24px auto';
    empty.appendChild(el('h2', '', 'Заявок по текущим фильтрам нет'));
    empty.appendChild(el('p', '', 'Создайте новую заявку на отпуск, закупку или доступ — карточка сразу появится здесь и в чате с согласующим.'));
    const btn = el('button', 'btn-primary small', '+ Создать заявку');
    btn.type = 'button';
    btn.addEventListener('click', () => openApprovalModal());
    empty.appendChild(btn);
    body.appendChild(empty);
    root.appendChild(body);
    return;
  }

  const grid = el('div', 'approvals-grid');
  filtered.forEach((a) => {
    grid.appendChild(buildApprovalBoardCard(a));
  });
  body.appendChild(grid);
  root.appendChild(body);
}

function buildApprovalBoardCard(a) {
  const myId = App.me ? Number(App.me.id) : 0;
  const st = APPROVAL_STATUS_MAP[a.status] || APPROVAL_STATUS_MAP.pending;
  const card = el('div', 'approval-card ' + st.cls);

  const head = el('div', 'approval-card-head');
  head.appendChild(el('span', 'approval-type-pill', APPROVAL_TYPE_MAP[a.type] || 'Заявка'));
  head.appendChild(el('span', 'approval-status-pill ' + st.cls, st.label));
  card.appendChild(head);

  card.appendChild(el('div', 'approval-card-title', a.title));
  if (a.description) {
    card.appendChild(el('div', 'approval-card-desc', a.description));
  }

  const details = el('div', 'approval-meta-row');
  const range = fmtDateRange(a);
  if (range) details.appendChild(el('span', 'approval-detail-chip', '📅 ' + range));
  if (a.amount) details.appendChild(el('span', 'approval-detail-chip mono', '💳 ' + a.amount));
  details.appendChild(el('span', 'muted-meta', 'Создана: ' + formatShortTime(a.created_at)));
  card.appendChild(details);

  const route = el('div', 'approval-route-box');
  const reqBox = el('div', 'approval-person');
  reqBox.appendChild(createAvatar({ name: a.requester_name, avatar_url: a.requester_avatar }, 'xs', false));
  const reqText = el('div', '');
  reqText.appendChild(el('span', 'muted-meta', 'Инициатор'));
  reqText.appendChild(el('strong', '', a.requester_name + (a.requester_department ? ` · ${a.requester_department}` : '')));
  reqBox.appendChild(reqText);

  const arrow = el('span', 'approval-route-arrow', '→');

  const appBox = el('div', 'approval-person');
  appBox.appendChild(createAvatar({ name: a.approver_name, avatar_url: a.approver_avatar }, 'xs', false));
  const appText = el('div', '');
  appText.appendChild(el('span', 'muted-meta', 'Согласующий'));
  appText.appendChild(el('strong', '', a.approver_name + (a.approver_position ? ` · ${a.approver_position}` : '')));
  appBox.appendChild(appText);

  route.append(reqBox, arrow, appBox);
  card.appendChild(route);

  if (a.decision_comment) {
    const note = el('div', 'approval-decision-note ' + st.cls);
    note.appendChild(el('strong', '', 'Комментарий к решению: '));
    note.appendChild(document.createTextNode(a.decision_comment));
    card.appendChild(note);
  }

  const actions = el('div', 'approval-card-actions');
  if (a.status === 'pending' && Number(a.approver_id) === myId) {
    const commentIn = document.createElement('input');
    commentIn.type = 'text';
    commentIn.className = 'approval-comment-in';
    commentIn.placeholder = 'Комментарий к решению (необязательно)...';
    commentIn.maxLength = 300;
    card.appendChild(commentIn);

    const btnApprove = el('button', 'btn-primary small nowrap', '✓ Согласовать');
    btnApprove.type = 'button';
    btnApprove.addEventListener('click', () => submitApprovalDecision(a.id, 'approve', commentIn.value.trim()));

    const btnReject = el('button', 'btn-danger small nowrap', '× Отклонить');
    btnReject.type = 'button';
    btnReject.addEventListener('click', () => submitApprovalDecision(a.id, 'reject', commentIn.value.trim()));

    actions.append(btnApprove, btnReject);
  } else if (a.status === 'pending' && Number(a.requester_id) === myId) {
    const btnCancel = el('button', 'btn-secondary small nowrap', 'Отозвать заявку');
    btnCancel.type = 'button';
    btnCancel.addEventListener('click', () => submitApprovalDecision(a.id, 'cancel', ''));
    actions.appendChild(btnCancel);
  }

  if (a.room_id) {
    const btnChat = el('button', 'btn-ghost small nowrap', 'Открыть в чате →');
    btnChat.type = 'button';
    btnChat.addEventListener('click', () => {
      switchNav('chats');
      if (typeof openRoom === 'function') openRoom(a.room_id, a.room_name || 'Чат');
    });
    actions.appendChild(btnChat);
  }

  if (actions.children.length) card.appendChild(actions);
  return card;
}

// ---------- Карточка согласования прямо внутри переписки ----------
function renderApprovalChatCard(container, a) {
  container.textContent = '';
  container.dataset.approvalId = a.id;

  const myId = App.me ? Number(App.me.id) : 0;
  const st = APPROVAL_STATUS_MAP[a.status] || APPROVAL_STATUS_MAP.pending;

  const head = el('div', 'approval-card-head');
  head.appendChild(el('span', 'approval-type-pill', '📋 ' + (APPROVAL_TYPE_MAP[a.type] || 'Заявка')));
  head.appendChild(el('span', 'approval-status-pill ' + st.cls, st.label));
  container.appendChild(head);

  container.appendChild(el('div', 'approval-chat-title', a.title));
  if (a.description) {
    container.appendChild(el('div', 'approval-chat-desc', a.description));
  }

  const meta = el('div', 'approval-meta-row');
  const range = fmtDateRange(a);
  if (range) meta.appendChild(el('span', 'approval-detail-chip', '📅 ' + range));
  if (a.amount) meta.appendChild(el('span', 'approval-detail-chip mono', '💳 ' + a.amount));
  container.appendChild(meta);

  const who = el('div', 'approval-chat-route');
  who.textContent = `От: ${a.requester_name} → Согласует: ${a.approver_name}`;
  container.appendChild(who);

  if (a.decision_comment) {
    const note = el('div', 'approval-decision-note ' + st.cls);
    note.textContent = `Решение: ${a.decision_comment}`;
    container.appendChild(note);
  }

  if (a.status === 'pending' && Number(a.approver_id) === myId) {
    const bar = el('div', 'approval-chat-actions');
    const cIn = document.createElement('input');
    cIn.type = 'text';
    cIn.placeholder = 'Комментарий...';
    cIn.className = 'approval-chat-comment';

    const okBtn = el('button', 'btn-primary small nowrap', '✓ Согласовать');
    okBtn.type = 'button';
    okBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      submitApprovalDecision(a.id, 'approve', cIn.value.trim());
    });

    const noBtn = el('button', 'btn-danger small nowrap', 'Отклонить');
    noBtn.type = 'button';
    noBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      submitApprovalDecision(a.id, 'reject', cIn.value.trim());
    });

    bar.append(cIn, okBtn, noBtn);
    container.appendChild(bar);
  } else if (a.status === 'pending' && Number(a.requester_id) === myId) {
    const bar = el('div', 'approval-chat-actions');
    const cancelBtn = el('button', 'btn-secondary small nowrap', 'Отозвать');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      submitApprovalDecision(a.id, 'cancel', '');
    });
    bar.appendChild(cancelBtn);
    container.appendChild(bar);
  }
}

function renderApprovalIntoMessage(container, msg) {
  if (msg.approval) {
    approvalCache.set(Number(msg.approval.id), msg.approval);
    renderApprovalChatCard(container, msg.approval);
    return;
  }
  const cached = approvalCache.get(Number(msg.approval_id));
  if (cached) {
    renderApprovalChatCard(container, cached);
    return;
  }
  container.textContent = 'Загрузка карточки согласования...';
  api('GET', `/api/approvals/${msg.approval_id}`).then((r) => {
    if (r.ok && r.data) {
      approvalCache.set(Number(r.data.id), r.data);
      renderApprovalChatCard(container, r.data);
    }
  });
}

function refreshApprovalNodes(a) {
  document.querySelectorAll(`[data-approval-id="${a.id}"]`).forEach((node) => {
    renderApprovalChatCard(node, a);
  });
}

// ---------- Модальное окно создания заявки ----------
function ensureApprovalModal() {
  let modal = $('approval-modal');
  if (modal) return modal;

  modal = el('div', 'modal hidden');
  modal.id = 'approval-modal';
  const box = el('div', 'modal-box wide');

  const head = el('div', 'modal-head');
  head.appendChild(el('h2', '', 'Новая заявка на согласование'));
  const xBtn = el('button', 'btn-icon-soft', '×');
  xBtn.type = 'button';
  xBtn.addEventListener('click', () => modal.classList.add('hidden'));
  head.appendChild(xBtn);
  box.appendChild(head);

  const row1 = el('div', 'form-row-2');
  const fType = el('div', 'form-field');
  fType.appendChild(el('label', '', 'Тип заявки'));
  const typeSel = document.createElement('select');
  typeSel.id = 'app-type-in';
  APPROVAL_TYPES.forEach((t) => {
    const opt = el('option', '', t.label);
    opt.value = t.id;
    typeSel.appendChild(opt);
  });
  fType.appendChild(typeSel);

  const fApprover = el('div', 'form-field');
  fApprover.appendChild(el('label', '', 'Кто согласует'));
  const appSel = document.createElement('select');
  appSel.id = 'app-approver-in';
  fApprover.appendChild(appSel);
  row1.append(fType, fApprover);
  box.appendChild(row1);

  const fTitle = el('div', 'form-field');
  fTitle.appendChild(el('label', '', 'Тема заявки'));
  const titleIn = document.createElement('input');
  titleIn.type = 'text';
  titleIn.id = 'app-title-in';
  titleIn.maxLength = 180;
  titleIn.placeholder = 'Например, Отпуск на 7 дней или Закупка ноутбука';
  fTitle.appendChild(titleIn);
  box.appendChild(fTitle);

  const row2 = el('div', 'form-row-2');
  const fFrom = el('div', 'form-field');
  fFrom.appendChild(el('label', '', 'Дата начала (если нужно)'));
  const fromIn = document.createElement('input');
  fromIn.type = 'date';
  fromIn.id = 'app-from-in';
  fFrom.appendChild(fromIn);

  const fTo = el('div', 'form-field');
  fTo.appendChild(el('label', '', 'Дата окончания'));
  const toIn = document.createElement('input');
  toIn.type = 'date';
  toIn.id = 'app-to-in';
  fTo.appendChild(toIn);
  row2.append(fFrom, fTo);
  box.appendChild(row2);

  const row3 = el('div', 'form-row-2');
  const fAmount = el('div', 'form-field');
  fAmount.appendChild(el('label', '', 'Сумма / бюджет (если применимо)'));
  const amountIn = document.createElement('input');
  amountIn.type = 'text';
  amountIn.id = 'app-amount-in';
  amountIn.maxLength = 80;
  amountIn.placeholder = 'Например, 35 000 ₽';
  fAmount.appendChild(amountIn);

  const fRoom = el('div', 'form-field');
  fRoom.appendChild(el('label', '', 'Чат для карточки'));
  const roomSel = document.createElement('select');
  roomSel.id = 'app-room-in';
  fRoom.appendChild(roomSel);
  row3.append(fAmount, fRoom);
  box.appendChild(row3);

  const fDesc = el('div', 'form-field');
  fDesc.appendChild(el('label', '', 'Обоснование и детали'));
  const descIn = document.createElement('textarea');
  descIn.id = 'app-desc-in';
  descIn.rows = 3;
  descIn.maxLength = 2000;
  descIn.placeholder = 'Кто замещает, зачем нужна закупка или какие доступы требуются...';
  fDesc.appendChild(descIn);
  box.appendChild(fDesc);

  const msg = el('p', 'form-feedback');
  msg.id = 'app-modal-msg';
  box.appendChild(msg);

  const actions = el('div', 'modal-actions');
  const cancelBtn = el('button', 'btn-secondary', 'Отмена');
  cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
  const saveBtn = el('button', 'btn-primary', 'Отправить на согласование');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', submitCreateApproval);
  actions.append(cancelBtn, saveBtn);
  box.appendChild(actions);

  modal.appendChild(box);
  document.body.appendChild(modal);
  return modal;
}

function openApprovalModal(preset) {
  const modal = ensureApprovalModal();
  setMsg('app-modal-msg', '', false);

  const appSel = $('app-approver-in');
  appSel.textContent = '';
  const defApp = el('option', '', 'Выберите согласующего...');
  defApp.value = '';
  appSel.appendChild(defApp);
  App.users.forEach((u) => {
    const opt = el('option', '', `${u.name}${u.position ? ' · ' + u.position : ''}`);
    opt.value = u.id;
    appSel.appendChild(opt);
  });

  const roomSel = $('app-room-in');
  roomSel.textContent = '';
  const directOpt = el('option', '', 'Личный чат с согласующим');
  directOpt.value = '__direct__';
  roomSel.appendChild(directOpt);
  const noneOpt = el('option', '', 'Без публикации в чат (только Центр)');
  noneOpt.value = '';
  roomSel.appendChild(noneOpt);
  App.rooms.forEach((r) => {
    const opt = el('option', '', r.name || 'Чат');
    opt.value = r.id;
    roomSel.appendChild(opt);
  });

  $('app-type-in').value = (preset && preset.type) || 'vacation';
  $('app-title-in').value = (preset && preset.title) || '';
  $('app-desc-in').value = (preset && preset.description) || '';
  $('app-amount-in').value = (preset && preset.amount) || '';
  $('app-from-in').value = (preset && preset.dateFrom) || '';
  $('app-to-in').value = (preset && preset.dateTo) || '';
  roomSel.value = preset && preset.roomId ? String(preset.roomId) : '__direct__';

  modal.classList.remove('hidden');
  $('app-title-in').focus();
}

async function submitCreateApproval() {
  const title = $('app-title-in').value.trim();
  const approverId = Number($('app-approver-in').value);
  if (title.length < 3) return setMsg('app-modal-msg', 'Укажите тему заявки (от 3 символов)', true);
  if (!Number.isInteger(approverId) || approverId <= 0) {
    return setMsg('app-modal-msg', 'Выберите сотрудника, который согласует заявку', true);
  }

  const roomVal = $('app-room-in').value;
  const payload = {
    type: $('app-type-in').value,
    title,
    description: $('app-desc-in').value.trim(),
    amount: $('app-amount-in').value.trim(),
    dateFrom: $('app-from-in').value || null,
    dateTo: $('app-to-in').value || null,
    approverId,
    roomId: roomVal && roomVal !== '__direct__' ? Number(roomVal) : null,
    postToDirect: roomVal === '__direct__',
  };

  const r = await api('POST', '/api/approvals', payload);
  if (!r.ok) return setMsg('app-modal-msg', r.data.error || 'Не удалось создать заявку', true);

  $('approval-modal').classList.add('hidden');
  approvalCache.set(Number(r.data.id), r.data);
  upsertApprovalInState(r.data);
  toast('Заявка отправлена на согласование', 'ok');
}

// ---------- Сайдбар-кнопки и сокет-события ----------
$('btn-new-approval-side').addEventListener('click', () => openApprovalModal());

$('approval-scope-filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  App.approvalScope = btn.dataset.ascope;
  $('approval-scope-filters').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderApprovalsBoard();
});

socket.on('approval-updated', (a) => {
  if (!a || !a.id) return;
  approvalCache.set(Number(a.id), a);
  upsertApprovalInState(a);
  refreshApprovalNodes(a);
});

App.onLogin.push(() => {
  loadApprovals();
});

App.onLogout.push(() => {
  App.approvals = [];
  approvalCache.clear();
  updateApprovalBadge();
});
