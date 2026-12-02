// ---------- Модуль корпоративных канбан-досок (личные и командные), Excel-метрик, списка и фильтров ----------
const TASK_STATUSES = [
  { key: 'backlog', label: 'Бэклог', dot: '#64748b' },
  { key: 'todo', label: 'К выполнению', dot: '#2563eb' },
  { key: 'in_progress', label: 'В работе', dot: '#d97706' },
  { key: 'review', label: 'На проверке', dot: '#7c3aed' },
  { key: 'done', label: 'Готово', dot: '#16a34a' },
];

const PRIO_META = {
  critical: { label: 'P0 · Критический', weight: 0, autoColor: 'red' },
  high: { label: 'P1 · Высокий', weight: 1, autoColor: 'amber' },
  normal: { label: 'P2 · Средний', weight: 2, autoColor: 'blue' },
  low: { label: 'P3 · Низкий', weight: 3, autoColor: 'slate' },
};

const COLOR_OPTIONS = [
  { key: 'auto', label: 'Авто', dot: 'linear-gradient(135deg, #dc2626 50%, #2563eb 50%)' },
  { key: 'red', label: 'Красный', dot: '#dc2626' },
  { key: 'amber', label: 'Янтарный', dot: '#d97706' },
  { key: 'blue', label: 'Синий', dot: '#2563eb' },
  { key: 'purple', label: 'Фиолетовый', dot: '#7c3aed' },
  { key: 'teal', label: 'Зелёный', dot: '#16a34a' },
  { key: 'slate', label: 'Графит', dot: '#64748b' },
];

const METRIC_VARS_HELP = [
  { key: 'TOTAL', desc: 'Все задачи доски' },
  { key: 'OPEN', desc: 'Незавершённые' },
  { key: 'DONE', desc: 'Готовые' },
  { key: 'IN_PROGRESS', desc: 'В работе' },
  { key: 'TODO', desc: 'К выполнению' },
  { key: 'BACKLOG', desc: 'Бэклог' },
  { key: 'REVIEW', desc: 'На проверке' },
  { key: 'BLOCKED', desc: 'В стопе' },
  { key: 'OVERDUE', desc: 'Просроченные' },
  { key: 'DUE_TODAY', desc: 'Срок сегодня' },
  { key: 'CRITICAL', desc: 'Критичные P0' },
  { key: 'HIGH', desc: 'Высокие P1' },
  { key: 'CHECKLIST_PCT', desc: '% подзадач' },
];

const METRIC_FUNCS_HELP = [
  { snippet: '=PCT(DONE, TOTAL)', label: 'PCT(a, b)' },
  { snippet: '=IF(CRITICAL>0, CRITICAL, 0)', label: 'IF(усл, да, нет)' },
  { snippet: '=ROUND(AVG(1, 2), 1)', label: 'ROUND(x, n)' },
  { snippet: '=COUNT("in_progress")', label: 'COUNT("этап")' },
  { snippet: '=SUM(CRITICAL, HIGH)', label: 'SUM(...)' },
];

const DEFAULT_BOARD_METRICS = [
  { id: 'm-total', name: 'Всего задач', formula: '=TOTAL', format: 'number', tone: 'blue' },
  { id: 'm-done-pct', name: 'Выполнение', formula: '=PCT(DONE, TOTAL)', format: 'percent', tone: 'green' },
  { id: 'm-blocked', name: 'В стопе', formula: '=BLOCKED', format: 'number', tone: 'red' },
  { id: 'm-overdue', name: 'Просрочено', formula: '=OVERDUE', format: 'number', tone: 'amber' },
];

const TaskFilterState = {
  viewMode: 'kanban', // 'kanban' | 'list'
  query: '',
  assignee: 'all', // 'all' | 'unassigned' | userId
  deadline: 'all', // 'all' | 'overdue' | 'today' | 'week' | 'none'
  stage: 'all',
  priority: 'all',
  blockedOnly: false,
  sortBy: 'priority', // 'priority' | 'blocked' | 'due'
  draggingId: null,
  editingTaskId: null,
  modalColor: 'auto',
  modalChecklist: [],
};

// ---------- Безопасный Excel-парсер формул (без eval/Function) ----------
function getTodayIso() {
  return dayStr(new Date());
}

function getPlusDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dayStr(d);
}

function buildFormulaContext(tasksList) {
  const today = getTodayIso();
  const list = Array.isArray(tasksList) ? tasksList : [];
  let clTotal = 0;
  let clDone = 0;

  list.forEach((t) => {
    if (Array.isArray(t.checklist)) {
      clTotal += t.checklist.length;
      clDone += t.checklist.filter((c) => c.done).length;
    }
  });

  const isOverdue = (t) => Boolean(t.due_date && t.due_date < today && t.status !== 'done');
  const isDueToday = (t) => Boolean(t.due_date && t.due_date === today && t.status !== 'done');

  const vars = {
    TOTAL: list.length,
    OPEN: list.filter((t) => t.status !== 'done').length,
    BACKLOG: list.filter((t) => t.status === 'backlog').length,
    TODO: list.filter((t) => t.status === 'todo').length,
    IN_PROGRESS: list.filter((t) => t.status === 'in_progress').length,
    REVIEW: list.filter((t) => t.status === 'review').length,
    DONE: list.filter((t) => t.status === 'done').length,
    BLOCKED: list.filter((t) => Boolean(t.is_blocked)).length,
    OVERDUE: list.filter(isOverdue).length,
    DUE_TODAY: list.filter(isDueToday).length,
    CRITICAL: list.filter((t) => (t.priority || 'normal') === 'critical').length,
    HIGH: list.filter((t) => (t.priority || 'normal') === 'high').length,
    NORMAL: list.filter((t) => (t.priority || 'normal') === 'normal').length,
    LOW: list.filter((t) => (t.priority || 'normal') === 'low').length,
    CHECKLIST_TOTAL: clTotal,
    CHECKLIST_DONE: clDone,
    CHECKLIST_PCT: clTotal > 0 ? Math.round((clDone / clTotal) * 100) : 0,
  };

  return { vars, list, isOverdue, isDueToday };
}

function tokenizeFormula(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let str = '';
      while (i < src.length && src[i] !== quote) {
        str += src[i++];
      }
      if (src[i] !== quote) throw new Error('Не закрыта кавычка в строке');
      i++;
      tokens.push({ type: 'str', value: str });
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] || ''))) {
      let numStr = '';
      while (i < src.length && /[\d.]/.test(src[i])) numStr += src[i++];
      const num = Number(numStr);
      if (!Number.isFinite(num)) throw new Error('Некорректное число: ' + numStr);
      tokens.push({ type: 'num', value: num });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = '';
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      tokens.push({ type: 'id', value: id.toUpperCase() });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '=='].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/=<>(),;!'.includes(ch)) {
      tokens.push({ type: ch === ';' ? ',' : ch, value: ch });
      i++;
      continue;
    }
    throw new Error(`Недопустимый символ «${ch}»`);
  }
  return tokens;
}

function evaluateBoardFormula(rawFormula, tasksList) {
  const trimmed = String(rawFormula || '').trim();
  if (!trimmed) return { ok: false, error: 'Пустая формула' };
  const expr = trimmed.startsWith('=') ? trimmed.slice(1).trim() : trimmed;
  if (!expr) return { ok: false, error: 'Введите выражение после =' };

  try {
    const tokens = tokenizeFormula(expr);
    const ctx = buildFormulaContext(tasksList);
    let pos = 0;

    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++] || null;
    const toNum = (v) => {
      if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
      if (typeof v === 'boolean') return v ? 1 : 0;
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    const callFunc = (name, args) => {
      switch (name) {
        case 'SUM':
          return args.reduce((acc, x) => acc + toNum(x), 0);
        case 'AVG':
          return args.length ? args.reduce((acc, x) => acc + toNum(x), 0) / args.length : 0;
        case 'MIN':
          return args.length ? Math.min(...args.map(toNum)) : 0;
        case 'MAX':
          return args.length ? Math.max(...args.map(toNum)) : 0;
        case 'ABS':
          return Math.abs(toNum(args[0] || 0));
        case 'ROUND': {
          const val = toNum(args[0] || 0);
          const dec = Math.max(0, Math.min(4, Math.trunc(toNum(args[1] || 0))));
          const f = Math.pow(10, dec);
          return Math.round(val * f) / f;
        }
        case 'PCT': {
          const part = toNum(args[0] || 0);
          const whole = toNum(args[1] || 0);
          return whole === 0 ? 0 : (part / whole) * 100;
        }
        case 'IF': {
          const cond = Boolean(args[0]);
          return cond ? (args[1] !== undefined ? args[1] : 1) : (args[2] !== undefined ? args[2] : 0);
        }
        case 'AND':
          return args.every(Boolean) ? 1 : 0;
        case 'OR':
          return args.some(Boolean) ? 1 : 0;
        case 'NOT':
          return args[0] ? 0 : 1;
        case 'COUNT': {
          const key = String(args[0] || '').trim().toLowerCase();
          if (!key || key === 'all') return ctx.list.length;
          if (key === 'open') return ctx.vars.OPEN;
          if (key === 'blocked') return ctx.vars.BLOCKED;
          if (key === 'overdue') return ctx.vars.OVERDUE;
          if (key === 'due_today') return ctx.vars.DUE_TODAY;
          return ctx.list.filter(
            (t) => String(t.status || '').toLowerCase() === key || String(t.priority || '').toLowerCase() === key
          ).length;
        }
        default:
          throw new Error(`Неизвестная функция ${name}`);
      }
    };

    const parseComparison = () => {
      let left = parseAddSub();
      while (peek() && (peek().type === 'op' || ['=', '<', '>'].includes(peek().type))) {
        const op = consume().value;
        const right = parseAddSub();
        if (op === '=' || op === '==') left = left === right ? 1 : 0;
        else if (op === '!=' || op === '<>') left = left !== right ? 1 : 0;
        else if (op === '<') left = toNum(left) < toNum(right) ? 1 : 0;
        else if (op === '<=') left = toNum(left) <= toNum(right) ? 1 : 0;
        else if (op === '>') left = toNum(left) > toNum(right) ? 1 : 0;
        else if (op === '>=') left = toNum(left) >= toNum(right) ? 1 : 0;
      }
      return left;
    };

    const parseAddSub = () => {
      let left = parseMulDiv();
      while (peek() && (peek().type === '+' || peek().type === '-')) {
        const op = consume().type;
        const right = parseMulDiv();
        left = op === '+' ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
      }
      return left;
    };

    const parseMulDiv = () => {
      let left = parseUnary();
      while (peek() && (peek().type === '*' || peek().type === '/')) {
        const op = consume().type;
        const right = parseUnary();
        if (op === '*') left = toNum(left) * toNum(right);
        else {
          const denom = toNum(right);
          left = denom === 0 ? 0 : toNum(left) / denom;
        }
      }
      return left;
    };

    const parseUnary = () => {
      const tok = peek();
      if (tok && (tok.type === '-' || tok.type === '+' || tok.type === '!')) {
        consume();
        const val = parseUnary();
        if (tok.type === '-') return -toNum(val);
        if (tok.type === '!') return val ? 0 : 1;
        return toNum(val);
      }
      return parsePrimary();
    };

    const parsePrimary = () => {
      const tok = peek();
      if (!tok) throw new Error('Неожиданный конец формулы');
      if (tok.type === 'num' || tok.type === 'str') {
        consume();
        return tok.value;
      }
      if (tok.type === '(') {
        consume();
        const val = parseComparison();
        if (!peek() || peek().type !== ')') throw new Error('Не хватает закрывающей скобки )');
        consume();
        return val;
      }
      if (tok.type === 'id') {
        consume();
        if (peek() && peek().type === '(') {
          consume();
          const args = [];
          if (peek() && peek().type !== ')') {
            args.push(parseComparison());
            while (peek() && peek().type === ',') {
              consume();
              args.push(parseComparison());
            }
          }
          if (!peek() || peek().type !== ')') throw new Error(`Закройте скобку функции ${tok.value}`);
          consume();
          return callFunc(tok.value, args);
        }
        if (tok.value === 'TRUE') return 1;
        if (tok.value === 'FALSE') return 0;
        if (Object.prototype.hasOwnProperty.call(ctx.vars, tok.value)) {
          return ctx.vars[tok.value];
        }
        throw new Error(`Неизвестная переменная ${tok.value}`);
      }
      throw new Error(`Неожиданный фрагмент: ${tok.value}`);
    };

    const raw = parseComparison();
    if (pos < tokens.length) {
      throw new Error(`Лишний фрагмент в формуле: ${tokens[pos].value}`);
    }
    const num = toNum(raw);
    return { ok: true, value: Number.isFinite(num) ? num : 0 };
  } catch (err) {
    return { ok: false, error: err.message || 'Ошибка формулы' };
  }
}

function formatMetricValue(res, format) {
  if (!res || !res.ok) return 'Ошибка';
  const num = Number(res.value) || 0;
  if (format === 'percent') {
    const rounded = Math.round(num * 10) / 10;
    return `${rounded}%`;
  }
  if (format === 'decimal') {
    return (Math.round(num * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  }
  return Math.round(num).toLocaleString('ru-RU');
}

// ---------- Доски и обогащение задач ----------
function getActiveBoard() {
  if (!Array.isArray(App.boards) || !App.boards.length) {
    return {
      id: 1,
      name: 'Общая командная доска',
      description: 'Основные задачи компании',
      scope: 'team',
      owner_id: App.me ? App.me.id : 1,
      member_ids: [],
      metrics_config: DEFAULT_BOARD_METRICS,
    };
  }
  const found = App.boards.find((b) => Number(b.id) === Number(App.currentBoardId));
  if (found) return found;
  App.currentBoardId = Number(App.boards[0].id);
  return App.boards[0];
}

function selectBoard(boardId) {
  App.currentBoardId = Number(boardId);
  localStorage.setItem('selectedBoardId', String(App.currentBoardId));
  renderTasksSidebarSummary();
  if (App.activeView === 'tasks') renderTasksBoard();
}

function enrichTask(t) {
  const creator = App.users.find((u) => Number(u.id) === Number(t.creator_id));
  const assignee = t.assignee_id ? App.users.find((u) => Number(u.id) === Number(t.assignee_id)) : null;
  const room = t.room_id ? App.rooms.find((r) => Number(r.id) === Number(t.room_id)) : null;
  const blocker = t.blocked_by_task_id ? App.tasks.find((x) => Number(x.id) === Number(t.blocked_by_task_id)) : null;
  const board = App.boards.find((b) => Number(b.id) === Number(t.board_id || 1));
  return {
    ...t,
    board_id: Number(t.board_id || 1),
    board_name: t.board_name || (board ? board.name : 'Общая доска'),
    is_blocked: Boolean(t.is_blocked),
    blocked_reason: t.blocked_reason || null,
    blocked_by_task_id: t.blocked_by_task_id || null,
    blocked_by_title: t.blocked_by_title || (blocker ? blocker.title : null),
    color_tag: t.color_tag || 'auto',
    checklist: Array.isArray(t.checklist) ? t.checklist : [],
    creator_name: t.creator_name || (creator ? creator.name : 'Сотрудник'),
    assignee_name: t.assignee_name || (assignee ? assignee.name : null),
    room_name: t.room_name || (room ? room.name || 'Личный чат' : null),
  };
}

function resolveCardColorClass(t) {
  if (t.is_blocked) return 'task-color-blocked';
  if (t.color_tag && t.color_tag !== 'auto') return 'task-color-' + t.color_tag;
  if (t.status === 'done') return 'task-color-teal';
  const meta = PRIO_META[t.priority || 'normal'] || PRIO_META.normal;
  return 'task-color-' + meta.autoColor;
}

function sortTasksList(list) {
  const mode = TaskFilterState.sortBy || 'priority';
  return [...list].sort((a, b) => {
    if (mode === 'blocked') {
      if (a.is_blocked !== b.is_blocked) return a.is_blocked ? -1 : 1;
    }
    if (mode === 'due') {
      const da = a.due_date || '9999-12-31';
      const db = b.due_date || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
    }
    const wa = (PRIO_META[a.priority || 'normal'] || PRIO_META.normal).weight;
    const wb = (PRIO_META[b.priority || 'normal'] || PRIO_META.normal).weight;
    if (wa !== wb) return wa - wb;
    const da = a.due_date || '9999-12-31';
    const db = b.due_date || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return Number(b.id) - Number(a.id);
  });
}

function filteredTasks(applyBoardFilters = false) {
  const scope = App.taskScope || 'all';
  const activeBoard = getActiveBoard();
  const hasBoards = Array.isArray(App.boards) && App.boards.length > 0;
  const q = (TaskFilterState.query || '').trim().toLowerCase();
  const prio = TaskFilterState.priority || 'all';
  const stage = TaskFilterState.stage || 'all';
  const assignee = TaskFilterState.assignee || 'all';
  const deadline = TaskFilterState.deadline || 'all';
  const today = getTodayIso();
  const weekEnd = getPlusDaysIso(7);

  const items = App.tasks.map(enrichTask).filter((t) => {
    if (hasBoards && Number(t.board_id || 1) !== Number(activeBoard.id)) return false;
    if (App.me) {
      if (scope === 'mine' && Number(t.assignee_id) !== Number(App.me.id)) return false;
      if (scope === 'created' && Number(t.creator_id) !== Number(App.me.id)) return false;
    }
    if (applyBoardFilters) {
      if (TaskFilterState.blockedOnly && !t.is_blocked) return false;
      if (prio !== 'all' && (t.priority || 'normal') !== prio) return false;
      if (stage !== 'all' && t.status !== stage) return false;
      if (assignee === 'unassigned' && t.assignee_id) return false;
      if (assignee !== 'all' && assignee !== 'unassigned' && Number(t.assignee_id) !== Number(assignee)) return false;
      if (deadline === 'overdue' && !(t.due_date && t.due_date < today && t.status !== 'done')) return false;
      if (deadline === 'today' && !(t.due_date && t.due_date === today)) return false;
      if (deadline === 'week' && !(t.due_date && t.due_date >= today && t.due_date <= weekEnd)) return false;
      if (deadline === 'none' && t.due_date) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.description || ''} ${t.blocked_reason || ''} ${t.assignee_name || ''} ${t.room_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
    }
    return true;
  });

  return sortTasksList(items);
}

function hasActiveFilters() {
  return Boolean(
    TaskFilterState.query ||
    TaskFilterState.assignee !== 'all' ||
    TaskFilterState.deadline !== 'all' ||
    TaskFilterState.stage !== 'all' ||
    TaskFilterState.priority !== 'all' ||
    TaskFilterState.blockedOnly
  );
}

function resetTaskFilters() {
  TaskFilterState.query = '';
  TaskFilterState.assignee = 'all';
  TaskFilterState.deadline = 'all';
  TaskFilterState.stage = 'all';
  TaskFilterState.priority = 'all';
  TaskFilterState.blockedOnly = false;
  renderTasksBoard();
}

async function loadTasks() {
  const [bRes, tRes] = await Promise.all([api('GET', '/api/tasks/boards'), api('GET', '/api/tasks')]);
  if (bRes.ok && Array.isArray(bRes.data)) {
    App.boards = bRes.data;
    const savedId = Number(localStorage.getItem('selectedBoardId'));
    if (savedId && App.boards.some((b) => Number(b.id) === savedId)) {
      App.currentBoardId = savedId;
    } else if (!App.boards.some((b) => Number(b.id) === Number(App.currentBoardId)) && App.boards[0]) {
      App.currentBoardId = Number(App.boards[0].id);
    }
  }
  if (tRes.ok && Array.isArray(tRes.data)) {
    App.tasks = tRes.data;
  }
  updateTasksBadge();
  renderTasksSidebarSummary();
  if (App.activeView === 'tasks') renderTasksBoard();
  if (typeof refreshRoomDrawer === 'function') refreshRoomDrawer();
  App.onTasksLoaded.forEach((fn) => fn(App.tasks));
}

function updateTasksBadge() {
  const openCount = App.tasks.filter((t) => t.status !== 'done').length;
  const badge = $('badge-tasks');
  if (badge) {
    badge.textContent = String(openCount);
    badge.classList.toggle('hidden', openCount <= 0);
  }
}

function renderTasksSidebarSummary() {
  const box = $('tasks-sidebar-summary');
  if (!box) return;
  box.textContent = '';

  const boardsHeader = el('div', 'sidebar-section-head');
  boardsHeader.appendChild(el('span', '', 'Доски задач'));
  const addBoardSide = el('button', 'btn-ghost small nowrap', '+ Доска');
  addBoardSide.type = 'button';
  addBoardSide.addEventListener('click', () => openBoardModal(null));
  boardsHeader.appendChild(addBoardSide);
  box.appendChild(boardsHeader);

  const activeBoard = getActiveBoard();
  const teamBoards = App.boards.filter((b) => b.scope === 'team');
  const personalBoards = App.boards.filter((b) => b.scope === 'personal');

  const appendBoardGroup = (title, list) => {
    if (!list.length) return;
    box.appendChild(el('div', 'sidebar-sub-label', title));
    list.forEach((b) => {
      const cnt = App.tasks.filter((t) => Number(t.board_id || 1) === Number(b.id) && t.status !== 'done').length;
      const btn = el('button', 'sidebar-board-btn' + (Number(b.id) === Number(activeBoard.id) ? ' active' : ''));
      btn.type = 'button';
      btn.append(
        el('span', 'sidebar-board-name', b.name),
        el('span', 'muted-meta', String(cnt))
      );
      btn.addEventListener('click', () => {
        selectBoard(b.id);
        switchNav('tasks');
      });
      box.appendChild(btn);
    });
  };

  appendBoardGroup('Командные', teamBoards);
  appendBoardGroup('Личные', personalBoards);

  box.appendChild(el('div', 'sidebar-sub-label', 'По текущей доске'));

  const list = filteredTasks(false);
  const blockedCount = list.filter((t) => t.is_blocked).length;
  const criticalCount = list.filter((t) => t.priority === 'critical' && t.status !== 'done').length;
  const today = getTodayIso();
  const overdueCount = list.filter((t) => t.due_date && t.due_date < today && t.status !== 'done').length;

  const alertRow = el('div', 'summary-row');
  alertRow.append(el('span', '', 'В стопе (блокеры)'), el('strong', 'prio-critical', String(blockedCount)));
  box.appendChild(alertRow);

  const overdueRow = el('div', 'summary-row');
  overdueRow.append(el('span', '', 'Просрочено'), el('strong', overdueCount ? 'prio-critical' : '', String(overdueCount)));
  box.appendChild(overdueRow);

  const critRow = el('div', 'summary-row');
  critRow.append(el('span', '', 'Критичные (P0)'), el('strong', 'prio-high', String(criticalCount)));
  box.appendChild(critRow);

  TASK_STATUSES.forEach((st) => {
    const cnt = list.filter((t) => t.status === st.key).length;
    const row = el('div', 'summary-row');
    const left = el('span', 'summary-stage-label');
    const dot = el('span', 'task-stage-dot');
    dot.style.background = st.dot;
    left.append(dot, document.createTextNode(st.label));
    row.append(left, el('strong', '', String(cnt)));
    box.appendChild(row);
  });
}

function renderMetricsStrip(board, allScoped) {
  const strip = el('div', 'metrics-strip');
  const metrics = Array.isArray(board.metrics_config) && board.metrics_config.length
    ? board.metrics_config
    : DEFAULT_BOARD_METRICS;

  metrics.forEach((m) => {
    const evalRes = evaluateBoardFormula(m.formula, allScoped);
    const toneClass = m.tone && m.tone !== 'default' ? ' tone-' + m.tone : '';
    const card = el('div', 'metric-kpi-card' + toneClass + (!evalRes.ok ? ' is-error' : ''));
    card.title = `Формула: ${m.formula}`;
    card.appendChild(el('span', 'metric-kpi-label', m.name));
    card.appendChild(el('strong', 'metric-kpi-val', formatMetricValue(evalRes, m.format)));
    card.appendChild(el('code', 'metric-kpi-formula', m.formula));
    card.addEventListener('click', () => openMetricsModal(board));
    strip.appendChild(card);
  });

  const cfgBtn = el('button', 'metric-kpi-add', '⚙ Настроить метрики');
  cfgBtn.type = 'button';
  cfgBtn.addEventListener('click', () => openMetricsModal(board));
  strip.appendChild(cfgBtn);

  return strip;
}

function renderTasksBoard() {
  const root = $('tasks-view');
  if (!root) return;
  root.textContent = '';

  const board = getActiveBoard();
  const allScoped = filteredTasks(false);
  const list = filteredTasks(true);
  const blockedCount = allScoped.filter((t) => t.is_blocked).length;

  // 1. Шапка доски и переключатель досок/режимов
  const topbar = el('div', 'tasks-topbar');
  const left = el('div', 'tasks-board-title-group');

  const titleLine = el('div', 'tasks-board-heading-row');
  const boardSel = document.createElement('select');
  boardSel.className = 'tasks-board-select';
  boardSel.title = 'Выбрать канбан-доску';
  const boardsList = App.boards.length ? App.boards : [board];
  boardsList.forEach((b) => {
    const prefix = b.scope === 'personal' ? 'Личная: ' : 'Командная: ';
    const o = el('option', '', prefix + b.name);
    o.value = String(b.id);
    if (Number(b.id) === Number(board.id)) o.selected = true;
    boardSel.appendChild(o);
  });
  boardSel.addEventListener('change', () => selectBoard(boardSel.value));

  const scopeBadge = el(
    'span',
    'board-scope-pill ' + (board.scope === 'personal' ? 'personal' : 'team'),
    board.scope === 'personal' ? 'Личная доска' : `Командная · ${(board.member_ids || []).length || 1} уч.`
  );
  titleLine.append(boardSel, scopeBadge);
  left.appendChild(titleLine);

  const subMeta = board.description ? `${board.description} · ` : '';
  left.appendChild(
    el('div', 'tasks-topbar-meta', `${subMeta}Показано: ${list.length} из ${allScoped.length}`)
  );

  const topActions = el('div', 'tasks-topbar-controls');
  const viewSwitch = el('div', 'view-mode-switch');
  const btnKanban = el('button', 'seg-btn' + (TaskFilterState.viewMode === 'kanban' ? ' active' : ''), 'Канбан');
  btnKanban.type = 'button';
  btnKanban.addEventListener('click', () => {
    TaskFilterState.viewMode = 'kanban';
    renderTasksBoard();
  });
  const btnList = el('button', 'seg-btn' + (TaskFilterState.viewMode === 'list' ? ' active' : ''), 'Список');
  btnList.type = 'button';
  btnList.addEventListener('click', () => {
    TaskFilterState.viewMode = 'list';
    renderTasksBoard();
  });
  viewSwitch.append(btnKanban, btnList);

  const boardEditBtn = el('button', 'btn-secondary small nowrap', 'Настройки доски');
  boardEditBtn.type = 'button';
  boardEditBtn.addEventListener('click', () => openBoardModal(board));

  const newBoardBtn = el('button', 'btn-secondary small nowrap', '+ Доска');
  newBoardBtn.type = 'button';
  newBoardBtn.addEventListener('click', () => openBoardModal(null));

  const addTaskBtn = el('button', 'btn-primary small nowrap', '+ Создать задачу');
  addTaskBtn.type = 'button';
  addTaskBtn.addEventListener('click', () => openTaskModal({ status: 'backlog', boardId: board.id }));

  topActions.append(viewSwitch, boardEditBtn, newBoardBtn, addTaskBtn);
  topbar.append(left, topActions);
  root.appendChild(topbar);

  // 2. Полоса Excel-метрик доски
  root.appendChild(renderMetricsStrip(board, allScoped));

  // 3. Расширенная панель фильтров (исполнитель, дедлайн, этап, приоритет, стоп, поиск)
  const filterBar = el('div', 'tasks-filters-bar');

  const searchIn = document.createElement('input');
  searchIn.type = 'search';
  searchIn.className = 'search-input tasks-search-in';
  searchIn.placeholder = 'Поиск по названию, стопу, чату...';
  searchIn.value = TaskFilterState.query;
  searchIn.addEventListener('input', () => {
    TaskFilterState.query = searchIn.value;
    renderTasksContentOnly();
  });

  const assigneeSel = document.createElement('select');
  assigneeSel.className = 'tasks-prio-filter';
  assigneeSel.title = 'Фильтр по исполнителю';
  const aAll = el('option', '', 'Исполнитель: все');
  aAll.value = 'all';
  const aNone = el('option', '', 'Без исполнителя');
  aNone.value = 'unassigned';
  assigneeSel.append(aAll, aNone);
  App.users.forEach((u) => {
    const o = el('option', '', u.name);
    o.value = String(u.id);
    if (String(TaskFilterState.assignee) === String(u.id)) o.selected = true;
    assigneeSel.appendChild(o);
  });
  assigneeSel.value = String(TaskFilterState.assignee);
  assigneeSel.addEventListener('change', () => {
    TaskFilterState.assignee = assigneeSel.value;
    renderTasksContentOnly();
  });

  const deadlineSel = document.createElement('select');
  deadlineSel.className = 'tasks-prio-filter';
  deadlineSel.title = 'Фильтр по дедлайну';
  [
    ['all', 'Дедлайн: любой'],
    ['overdue', 'Просроченные'],
    ['today', 'Срок сегодня'],
    ['week', 'На ближайшие 7 дней'],
    ['none', 'Без дедлайна'],
  ].forEach(([val, lbl]) => {
    const o = el('option', '', lbl);
    o.value = val;
    if (TaskFilterState.deadline === val) o.selected = true;
    deadlineSel.appendChild(o);
  });
  deadlineSel.addEventListener('change', () => {
    TaskFilterState.deadline = deadlineSel.value;
    renderTasksContentOnly();
  });

  const stageSel = document.createElement('select');
  stageSel.className = 'tasks-prio-filter';
  stageSel.title = 'Фильтр по этапу';
  const sAll = el('option', '', 'Этап: все');
  sAll.value = 'all';
  stageSel.appendChild(sAll);
  TASK_STATUSES.forEach((st) => {
    const o = el('option', '', st.label);
    o.value = st.key;
    if (TaskFilterState.stage === st.key) o.selected = true;
    stageSel.appendChild(o);
  });
  stageSel.addEventListener('change', () => {
    TaskFilterState.stage = stageSel.value;
    renderTasksContentOnly();
  });

  const prioSel = document.createElement('select');
  prioSel.className = 'tasks-prio-filter';
  [
    ['all', 'Приоритет: все'],
    ['critical', 'P0 · Критический'],
    ['high', 'P1 · Высокий'],
    ['normal', 'P2 · Средний'],
    ['low', 'P3 · Низкий'],
  ].forEach(([val, lbl]) => {
    const o = el('option', '', lbl);
    o.value = val;
    if (TaskFilterState.priority === val) o.selected = true;
    prioSel.appendChild(o);
  });
  prioSel.addEventListener('change', () => {
    TaskFilterState.priority = prioSel.value;
    renderTasksContentOnly();
  });

  const sortSel = document.createElement('select');
  sortSel.className = 'tasks-prio-filter';
  [
    ['priority', 'Сначала приоритетные'],
    ['blocked', 'Сначала в стопе'],
    ['due', 'По ближайшему сроку'],
  ].forEach(([val, lbl]) => {
    const o = el('option', '', lbl);
    o.value = val;
    if (TaskFilterState.sortBy === val) o.selected = true;
    sortSel.appendChild(o);
  });
  sortSel.addEventListener('change', () => {
    TaskFilterState.sortBy = sortSel.value;
    renderTasksContentOnly();
  });

  const stopBtn = el(
    'button',
    (TaskFilterState.blockedOnly ? 'btn-danger' : 'btn-secondary') + ' small nowrap',
    `В стопе (${blockedCount})`
  );
  stopBtn.type = 'button';
  stopBtn.addEventListener('click', () => {
    TaskFilterState.blockedOnly = !TaskFilterState.blockedOnly;
    renderTasksBoard();
  });

  filterBar.append(searchIn, assigneeSel, deadlineSel, stageSel, prioSel, sortSel, stopBtn);

  if (hasActiveFilters()) {
    const resetBtn = el('button', 'btn-ghost small nowrap', 'Сбросить');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', resetTaskFilters);
    filterBar.appendChild(resetBtn);
  }

  root.appendChild(filterBar);

  // 4. Контент: Канбан или Список
  const contentContainer = el('div', 'tasks-content-host');
  contentContainer.id = 'tasks-content-host';
  root.appendChild(contentContainer);
  renderTasksContentInto(contentContainer, list);
}

function renderTasksContentOnly() {
  const host = $('tasks-content-host');
  if (!host) return renderTasksBoard();
  renderTasksContentInto(host, filteredTasks(true));
}

function renderTasksContentInto(host, list) {
  host.textContent = '';
  if (TaskFilterState.viewMode === 'list') {
    host.appendChild(buildTasksListView(list));
  } else {
    const boardGrid = el('div', 'tasks-board');
    boardGrid.id = 'tasks-board-grid';
    host.appendChild(boardGrid);
    populateBoardColumns(boardGrid, list);
  }
}

function buildTasksListView(list) {
  const wrap = el('div', 'tasks-list-wrap');
  if (!list.length) {
    wrap.appendChild(el('div', 'dep-empty', 'По выбранным фильтрам задач не найдено'));
    return wrap;
  }

  const today = getTodayIso();
  const table = document.createElement('table');
  table.className = 'tasks-list-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['Задача', 'Этап', 'Приоритет', 'Исполнитель', 'Дедлайн', 'Подзадачи', 'Действия'].forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  list.forEach((t) => {
    const tr = document.createElement('tr');
    if (t.is_blocked) tr.classList.add('row-blocked');

    // Задача
    const tdTitle = document.createElement('td');
    const titleWrap = el('div', 'list-task-title-cell');
    const titleLink = el('button', 'list-task-title-btn', `#${t.id} · ${t.title}`);
    titleLink.type = 'button';
    titleLink.addEventListener('click', () => openTaskModal(t, true));
    titleWrap.appendChild(titleLink);
    if (t.is_blocked) {
      titleWrap.appendChild(el('span', 'list-stop-pill', `Стоп${t.blocked_reason ? ': ' + t.blocked_reason : ''}`));
    }
    if (t.room_name) {
      titleWrap.appendChild(el('span', 'muted-meta', `Чат: ${t.room_name}`));
    }
    tdTitle.appendChild(titleWrap);
    tr.appendChild(tdTitle);

    // Этап
    const tdStage = document.createElement('td');
    const stageSel = document.createElement('select');
    stageSel.className = 'task-stage-select';
    TASK_STATUSES.forEach((st) => {
      const o = el('option', '', st.label);
      o.value = st.key;
      if (st.key === t.status) o.selected = true;
      stageSel.appendChild(o);
    });
    stageSel.addEventListener('change', () => {
      if (stageSel.value !== t.status) patchTask(t.id, { status: stageSel.value });
    });
    tdStage.appendChild(stageSel);
    tr.appendChild(tdStage);

    // Приоритет
    const tdPrio = document.createElement('td');
    const prioSel = document.createElement('select');
    prioSel.className = 'task-prio-inline prio-' + (t.priority || 'normal');
    Object.entries(PRIO_META).forEach(([k, info]) => {
      const o = el('option', '', info.label);
      o.value = k;
      if (k === (t.priority || 'normal')) o.selected = true;
      prioSel.appendChild(o);
    });
    prioSel.addEventListener('change', () => {
      if (prioSel.value !== (t.priority || 'normal')) patchTask(t.id, { priority: prioSel.value });
    });
    tdPrio.appendChild(prioSel);
    tr.appendChild(tdPrio);

    // Исполнитель
    const tdAssignee = document.createElement('td');
    tdAssignee.textContent = t.assignee_name || 'Не назначен';
    tr.appendChild(tdAssignee);

    // Дедлайн
    const tdDue = document.createElement('td');
    if (t.due_date) {
      const isOverdue = t.due_date < today && t.status !== 'done';
      const dueStr = new Date(t.due_date + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
      const span = el('span', isOverdue ? 'due-overdue' : '', isOverdue ? `${dueStr} (просрочено)` : dueStr);
      tdDue.appendChild(span);
    } else {
      tdDue.appendChild(el('span', 'muted-meta', '—'));
    }
    tr.appendChild(tdDue);

    // Подзадачи
    const tdCl = document.createElement('td');
    if (Array.isArray(t.checklist) && t.checklist.length) {
      const doneCnt = t.checklist.filter((c) => c.done).length;
      tdCl.textContent = `${doneCnt}/${t.checklist.length}`;
    } else {
      tdCl.appendChild(el('span', 'muted-meta', '—'));
    }
    tr.appendChild(tdCl);

    // Действия
    const tdAct = document.createElement('td');
    const actRow = el('div', 'list-actions-cell');
    const stopBtn = el(
      'button',
      (t.is_blocked ? 'btn-secondary' : 'btn-danger') + ' small nowrap',
      t.is_blocked ? 'Снять стоп' : 'В стоп'
    );
    stopBtn.type = 'button';
    stopBtn.addEventListener('click', () => {
      if (t.is_blocked) patchTask(t.id, { isBlocked: false, blockedReason: null, blockedByTaskId: null });
      else openStopReasonModal(t);
    });
    const editBtn = el('button', 'btn-ghost small nowrap', 'Изм.');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => openTaskModal(t, true));
    actRow.append(stopBtn, editBtn);

    if (App.me && Number(t.creator_id) === Number(App.me.id)) {
      const delBtn = el('button', 'btn-ghost small nowrap', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        const ok = await confirmModal('Удалить задачу?', `Задача «${t.title}» будет удалена.`, 'Удалить');
        if (!ok) return;
        const r = await api('DELETE', `/api/tasks/${t.id}`);
        if (!r.ok) return toast(r.data.error || 'Не удалось удалить задачу', 'error');
        await loadTasks();
      });
      actRow.appendChild(delBtn);
    }
    tdAct.appendChild(actRow);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function populateBoardColumns(board, list) {
  board.textContent = '';
  const visibleStages = TaskFilterState.stage && TaskFilterState.stage !== 'all'
    ? TASK_STATUSES.filter((s) => s.key === TaskFilterState.stage)
    : TASK_STATUSES;

  visibleStages.forEach((colDef) => {
    const colTasks = list.filter((t) => t.status === colDef.key);
    const col = el('section', 'task-col');
    col.dataset.stage = colDef.key;

    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => {
      col.classList.remove('drag-over');
    });
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const taskId = Number(e.dataTransfer.getData('text/plain') || TaskFilterState.draggingId);
      TaskFilterState.draggingId = null;
      if (taskId) patchTask(taskId, { status: colDef.key });
    });

    const head = el('div', 'task-col-head');
    const titleWrap = el('div', 'task-col-title-wrap');
    const dot = el('span', 'task-stage-dot');
    dot.style.background = colDef.dot;
    titleWrap.append(dot, el('span', '', colDef.label), el('span', 'muted-meta', String(colTasks.length)));

    const addStageBtn = el('button', 'btn-icon-soft task-col-add', '+');
    addStageBtn.type = 'button';
    addStageBtn.title = `Добавить в «${colDef.label}»`;
    addStageBtn.addEventListener('click', () => openTaskModal({ status: colDef.key, boardId: getActiveBoard().id }));

    head.append(titleWrap, addStageBtn);
    col.appendChild(head);

    const body = el('div', 'task-col-body');
    if (!colTasks.length) {
      body.appendChild(el('div', 'dep-empty', 'Пусто'));
    } else {
      colTasks.forEach((t) => body.appendChild(buildTaskCard(t)));
    }
    col.appendChild(body);
    board.appendChild(col);
  });
}

function buildTaskCard(t) {
  const today = getTodayIso();
  const card = el('article', 'task-card ' + resolveCardColorClass(t));
  card.draggable = true;
  card.addEventListener('dragstart', (e) => {
    TaskFilterState.draggingId = t.id;
    e.dataTransfer.setData('text/plain', String(t.id));
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => {
    TaskFilterState.draggingId = null;
    card.classList.remove('dragging');
    document.querySelectorAll('.task-col.drag-over').forEach((c) => c.classList.remove('drag-over'));
  });

  const topRow = el('div', 'task-card-top');
  const prioInline = document.createElement('select');
  prioInline.className = 'task-prio-inline prio-' + (t.priority || 'normal');
  prioInline.title = 'Изменить приоритет и цвет задачи';
  Object.entries(PRIO_META).forEach(([k, info]) => {
    const o = el('option', '', info.label);
    o.value = k;
    if (k === (t.priority || 'normal')) o.selected = true;
    prioInline.appendChild(o);
  });
  prioInline.addEventListener('change', () => {
    if (prioInline.value !== (t.priority || 'normal')) {
      patchTask(t.id, { priority: prioInline.value });
    }
  });

  const editBtn = el('button', 'btn-ghost small nowrap', 'Изм.');
  editBtn.type = 'button';
  editBtn.title = 'Редактировать, выбрать цвет, подзадачи или причину стопа';
  editBtn.addEventListener('click', () => openTaskModal(t, true));

  topRow.append(prioInline, editBtn);
  card.appendChild(topRow);

  const titleEl = el('div', 'task-card-title', t.title);
  titleEl.addEventListener('click', () => openTaskModal(t, true));
  card.appendChild(titleEl);

  if (t.description) card.appendChild(el('div', 'task-card-desc', t.description));

  if (t.is_blocked) {
    const stopBox = el('div', 'task-stop-box');
    stopBox.appendChild(el('strong', '', 'ЗАДАЧА В СТОПЕ'));
    if (t.blocked_reason) stopBox.appendChild(el('span', '', t.blocked_reason));
    if (t.blocked_by_title) stopBox.appendChild(el('span', '', `Столкнулась с задачей: ${t.blocked_by_title}`));
    card.appendChild(stopBox);
  }

  if (Array.isArray(t.checklist) && t.checklist.length) {
    const doneCnt = t.checklist.filter((c) => c.done).length;
    const totalCnt = t.checklist.length;
    const clWrap = el('div', 'task-checklist-mini');
    clWrap.appendChild(el('div', 'muted-meta', `Подзадачи: ${doneCnt} из ${totalCnt}`));
    const bar = el('div', 'task-checklist-bar');
    const fill = document.createElement('i');
    fill.style.width = `${Math.round((doneCnt / totalCnt) * 100)}%`;
    bar.appendChild(fill);
    clWrap.appendChild(bar);
    card.appendChild(clWrap);
  }

  const meta = el('div', 'task-card-meta');
  meta.appendChild(el('span', '', `#${t.id}`));
  if (t.assignee_name) meta.appendChild(el('span', '', t.assignee_name));
  if (t.due_date) {
    const isOverdue = t.due_date < today && t.status !== 'done';
    const dueStr = new Date(t.due_date + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    meta.appendChild(el('span', isOverdue ? 'due-overdue' : '', `до ${dueStr}`));
  }
  if (t.room_name) meta.appendChild(el('span', '', t.room_name));
  card.appendChild(meta);

  const actions = el('div', 'task-card-actions');

  const stageSel = document.createElement('select');
  stageSel.className = 'task-stage-select';
  stageSel.title = 'Переместить в столбец';
  TASK_STATUSES.forEach((st) => {
    const o = el('option', '', st.label);
    o.value = st.key;
    if (st.key === t.status) o.selected = true;
    stageSel.appendChild(o);
  });
  stageSel.addEventListener('change', () => {
    if (stageSel.value !== t.status) patchTask(t.id, { status: stageSel.value });
  });
  actions.appendChild(stageSel);

  const curIdx = TASK_STATUSES.findIndex((s) => s.key === t.status);
  if (curIdx >= 0 && curIdx < TASK_STATUSES.length - 1) {
    const nextStage = TASK_STATUSES[curIdx + 1];
    const nextBtn = el('button', 'btn-secondary small nowrap', '→ ' + nextStage.label);
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => patchTask(t.id, { status: nextStage.key }));
    actions.appendChild(nextBtn);
  }

  const stopToggleBtn = el(
    'button',
    (t.is_blocked ? 'btn-secondary' : 'btn-danger') + ' small nowrap',
    t.is_blocked ? 'Снять стоп' : 'В стоп'
  );
  stopToggleBtn.type = 'button';
  stopToggleBtn.addEventListener('click', () => {
    if (t.is_blocked) {
      patchTask(t.id, { isBlocked: false, blockedReason: null, blockedByTaskId: null });
    } else {
      openStopReasonModal(t);
    }
  });
  actions.appendChild(stopToggleBtn);

  if (t.room_id && typeof openRoom === 'function') {
    const goRoom = el('button', 'btn-ghost small nowrap', 'В чат');
    goRoom.type = 'button';
    goRoom.addEventListener('click', () => {
      switchNav('chats');
      openRoom(t.room_id, t.room_name);
    });
    actions.appendChild(goRoom);
  }
  if (App.me && Number(t.creator_id) === Number(App.me.id)) {
    const delBtn = el('button', 'btn-ghost small nowrap', 'Удалить');
    delBtn.type = 'button';
    delBtn.addEventListener('click', async () => {
      const ok = await confirmModal('Удалить задачу?', `Задача «${t.title}» будет удалена.`, 'Удалить');
      if (!ok) return;
      const r = await api('DELETE', `/api/tasks/${t.id}`);
      if (!r.ok) return toast(r.data.error || 'Не удалось удалить задачу', 'error');
      await loadTasks();
    });
    actions.appendChild(delBtn);
  }
  card.appendChild(actions);
  return card;
}

async function patchTask(id, changes) {
  const r = await api('PATCH', `/api/tasks/${id}`, changes);
  if (!r.ok) return toast(r.data.error || 'Не удалось обновить задачу', 'error');
  await loadTasks();
}

// ---------- Модальное окно создания / редактирования канбан-доски ----------
function openBoardModal(existingBoard = null) {
  let modal = $('board-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'board-modal';
    const box = el('div', 'modal-box wide');

    const head = el('div', 'modal-head');
    const heading = el('h2', '', 'Новая канбан-доска');
    heading.id = 'board-modal-heading';
    head.appendChild(heading);
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);

    const fName = el('div', 'form-field');
    fName.appendChild(el('label', '', 'Название доски'));
    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.id = 'board-name-in';
    nameIn.maxLength = 120;
    nameIn.placeholder = 'Например, Релиз Q4 или Личный спринт';
    fName.appendChild(nameIn);
    box.appendChild(fName);

    const fDesc = el('div', 'form-field');
    fDesc.appendChild(el('label', '', 'Описание (необязательно)'));
    const descIn = document.createElement('input');
    descIn.type = 'text';
    descIn.id = 'board-desc-in';
    descIn.maxLength = 500;
    descIn.placeholder = 'Цель доски или область задач';
    fDesc.appendChild(descIn);
    box.appendChild(fDesc);

    const fScope = el('div', 'form-field');
    fScope.appendChild(el('label', '', 'Тип доски'));
    const scopeSel = document.createElement('select');
    scopeSel.id = 'board-scope-sel';
    [
      ['team', 'Командная доска (доступна выбранным участникам)'],
      ['personal', 'Личная доска (видна только мне)'],
    ].forEach(([val, lbl]) => {
      const o = el('option', '', lbl);
      o.value = val;
      scopeSel.appendChild(o);
    });
    fScope.appendChild(scopeSel);
    box.appendChild(fScope);

    const fMembers = el('div', 'form-field');
    fMembers.id = 'board-members-field';
    fMembers.appendChild(el('label', '', 'Участники командной доски'));
    const mList = el('div', 'members-checklist');
    mList.id = 'board-members-list';
    fMembers.appendChild(mList);
    box.appendChild(fMembers);

    scopeSel.addEventListener('change', () => {
      fMembers.classList.toggle('hidden', scopeSel.value === 'personal');
    });

    const msg = el('p', 'form-feedback');
    msg.id = 'board-modal-msg';
    box.appendChild(msg);

    const actions = el('div', 'modal-actions');
    const delBtn = el('button', 'btn-danger hidden', 'Удалить доску');
    delBtn.type = 'button';
    delBtn.id = 'board-modal-del-btn';
    const cancelBtn = el('button', 'btn-secondary', 'Отмена');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
    const saveBtn = el('button', 'btn-primary', 'Сохранить доску');
    saveBtn.type = 'button';
    saveBtn.id = 'board-modal-save-btn';
    actions.append(delBtn, cancelBtn, saveBtn);
    box.appendChild(actions);

    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  const isEdit = Boolean(existingBoard && existingBoard.id);
  $('board-modal-heading').textContent = isEdit ? `Настройки доски «${existingBoard.name}»` : 'Новая канбан-доска';
  $('board-name-in').value = isEdit ? existingBoard.name || '' : '';
  $('board-desc-in').value = isEdit ? existingBoard.description || '' : '';
  $('board-scope-sel').value = isEdit ? (existingBoard.scope || 'team') : 'team';
  $('board-members-field').classList.toggle('hidden', $('board-scope-sel').value === 'personal');
  setMsg('board-modal-msg', '', false);

  const selectedMembers = new Set(
    isEdit && Array.isArray(existingBoard.member_ids)
      ? existingBoard.member_ids.map(Number)
      : (App.me ? [Number(App.me.id)] : [])
  );
  const mList = $('board-members-list');
  mList.textContent = '';
  App.users.forEach((u) => {
    const lbl = el('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = String(u.id);
    const isOwner = isEdit
      ? Number(u.id) === Number(existingBoard.owner_id)
      : (App.me && Number(u.id) === Number(App.me.id));
    cb.checked = selectedMembers.has(Number(u.id)) || isOwner;
    if (isOwner) cb.disabled = true;
    lbl.append(cb, document.createTextNode(u.name + (u.department ? ` (${u.department})` : '') + (isOwner ? ' · владелец' : '')));
    mList.appendChild(lbl);
  });

  const delBtn = $('board-modal-del-btn');
  const canDelete = isEdit && Number(existingBoard.id) !== 1 && App.me && Number(existingBoard.owner_id) === Number(App.me.id);
  delBtn.classList.toggle('hidden', !canDelete);
  delBtn.onclick = async () => {
    const ok = await confirmModal('Удалить доску?', `Доска «${existingBoard.name}» будет удалена, задачи останутся в архиве.`, 'Удалить');
    if (!ok) return;
    const r = await api('DELETE', `/api/tasks/boards/${existingBoard.id}`);
    if (!r.ok) return setMsg('board-modal-msg', r.data.error || 'Не удалось удалить доску', true);
    modal.classList.add('hidden');
    toast('Доска удалена');
    await loadTasks();
  };

  $('board-modal-save-btn').onclick = async () => {
    const scope = $('board-scope-sel').value;
    const memberIds = [...mList.querySelectorAll('input:checked')].map((c) => Number(c.value));
    const payload = {
      name: $('board-name-in').value.trim(),
      description: $('board-desc-in').value.trim(),
      scope,
      memberIds,
    };
    const r = isEdit
      ? await api('PATCH', `/api/tasks/boards/${existingBoard.id}`, payload)
      : await api('POST', '/api/tasks/boards', payload);
    if (!r.ok) return setMsg('board-modal-msg', r.data.error || 'Не удалось сохранить доску', true);
    modal.classList.add('hidden');
    if (r.data && r.data.id) {
      App.currentBoardId = Number(r.data.id);
      localStorage.setItem('selectedBoardId', String(App.currentBoardId));
    }
    toast(isEdit ? 'Настройки доски обновлены' : 'Новая доска создана', 'ok');
    await loadTasks();
  };

  modal.classList.remove('hidden');
  $('board-name-in').focus();
}

// ---------- Конструктор Excel-метрик доски ----------
function openMetricsModal(board) {
  let modal = $('metrics-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'metrics-modal';
    const box = el('div', 'modal-box wide');

    const head = el('div', 'modal-head');
    const heading = el('h2', '', 'Метрики доски (Excel-формулы)');
    heading.id = 'metrics-modal-heading';
    head.appendChild(heading);
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);

    box.appendChild(
      el('p', 'modal-desc', 'Задайте название и формулу как в Excel (например, =PCT(DONE, TOTAL) или =IF(BLOCKED>0, BLOCKED, 0)). Результат рассчитывается в реальном времени.')
    );

    const helpBox = el('div', 'metrics-help-box');
    helpBox.appendChild(el('div', 'field-label', 'Быстрая вставка переменных и функций (нажмите на чип):'));
    const chipsWrap = el('div', 'formula-chips-row');
    chipsWrap.id = 'metrics-help-chips';
    helpBox.appendChild(chipsWrap);
    box.appendChild(helpBox);

    const rowsHost = el('div', 'metrics-cfg-list');
    rowsHost.id = 'metrics-cfg-list';
    box.appendChild(rowsHost);

    const addBtn = el('button', 'btn-secondary small', '+ Добавить метрику');
    addBtn.type = 'button';
    addBtn.id = 'btn-add-metric-row';
    box.appendChild(addBtn);

    const msg = el('p', 'form-feedback');
    msg.id = 'metrics-modal-msg';
    box.appendChild(msg);

    const actions = el('div', 'modal-actions');
    const resetBtn = el('button', 'btn-ghost', 'Стандартные');
    resetBtn.type = 'button';
    resetBtn.id = 'btn-metrics-reset';
    const cancelBtn = el('button', 'btn-secondary', 'Отмена');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
    const saveBtn = el('button', 'btn-primary', 'Сохранить метрики');
    saveBtn.type = 'button';
    saveBtn.id = 'btn-metrics-save';
    actions.append(resetBtn, cancelBtn, saveBtn);
    box.appendChild(actions);

    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  $('metrics-modal-heading').textContent = `Метрики доски «${board.name}»`;
  setMsg('metrics-modal-msg', '', false);

  const boardTasks = App.tasks.map(enrichTask).filter((t) => Number(t.board_id || 1) === Number(board.id));
  let draft = (Array.isArray(board.metrics_config) && board.metrics_config.length
    ? board.metrics_config
    : DEFAULT_BOARD_METRICS).map((m) => ({ ...m }));
  let focusedFormulaInput = null;

  const chipsWrap = $('metrics-help-chips');
  chipsWrap.textContent = '';
  METRIC_VARS_HELP.forEach((v) => {
    const chip = el('button', 'formula-chip', v.key);
    chip.type = 'button';
    chip.title = v.desc;
    chip.addEventListener('click', () => {
      if (!focusedFormulaInput) return;
      const cur = focusedFormulaInput.value;
      focusedFormulaInput.value = cur ? (cur + v.key) : ('=' + v.key);
      focusedFormulaInput.dispatchEvent(new Event('input'));
      focusedFormulaInput.focus();
    });
    chipsWrap.appendChild(chip);
  });
  METRIC_FUNCS_HELP.forEach((f) => {
    const chip = el('button', 'formula-chip func', f.label);
    chip.type = 'button';
    chip.title = `Вставить пример: ${f.snippet}`;
    chip.addEventListener('click', () => {
      if (!focusedFormulaInput) return;
      focusedFormulaInput.value = f.snippet;
      focusedFormulaInput.dispatchEvent(new Event('input'));
      focusedFormulaInput.focus();
    });
    chipsWrap.appendChild(chip);
  });

  const renderRows = () => {
    const host = $('metrics-cfg-list');
    host.textContent = '';

    draft.forEach((metric, idx) => {
      const card = el('div', 'metric-editor-card');

      const rowTop = el('div', 'metric-editor-top');
      const nameIn = document.createElement('input');
      nameIn.type = 'text';
      nameIn.maxLength = 60;
      nameIn.value = metric.name || '';
      nameIn.placeholder = 'Название метрики';
      nameIn.addEventListener('input', () => {
        metric.name = nameIn.value;
      });

      const fmtSel = document.createElement('select');
      fmtSel.className = 'tasks-prio-filter';
      [
        ['number', 'Число'],
        ['percent', 'Процент %'],
        ['decimal', 'Дробное'],
      ].forEach(([v, l]) => {
        const o = el('option', '', l);
        o.value = v;
        if ((metric.format || 'number') === v) o.selected = true;
        fmtSel.appendChild(o);
      });

      const toneSel = document.createElement('select');
      toneSel.className = 'tasks-prio-filter';
      [
        ['default', 'Нейтральный'],
        ['blue', 'Синий'],
        ['green', 'Зелёный'],
        ['amber', 'Янтарный'],
        ['red', 'Красный'],
      ].forEach(([v, l]) => {
        const o = el('option', '', l);
        o.value = v;
        if ((metric.tone || 'default') === v) o.selected = true;
        toneSel.appendChild(o);
      });

      const rmBtn = el('button', 'btn-icon-soft', '×');
      rmBtn.type = 'button';
      rmBtn.title = 'Удалить метрику';
      rmBtn.addEventListener('click', () => {
        draft.splice(idx, 1);
        renderRows();
      });

      rowTop.append(nameIn, fmtSel, toneSel, rmBtn);

      const rowFormula = el('div', 'metric-editor-formula-row');
      const formulaIn = document.createElement('input');
      formulaIn.type = 'text';
      formulaIn.maxLength = 240;
      formulaIn.className = 'mono';
      formulaIn.value = metric.formula || '=';
      formulaIn.placeholder = '=PCT(DONE, TOTAL)';

      const preview = el('span', 'metric-live-preview');
      const updatePreview = () => {
        metric.formula = formulaIn.value;
        metric.format = fmtSel.value;
        metric.tone = toneSel.value;
        const res = evaluateBoardFormula(metric.formula, boardTasks);
        if (res.ok) {
          preview.textContent = 'Результат: ' + formatMetricValue(res, metric.format);
          preview.className = 'metric-live-preview ok';
        } else {
          preview.textContent = res.error;
          preview.className = 'metric-live-preview error';
        }
      };

      formulaIn.addEventListener('focus', () => {
        focusedFormulaInput = formulaIn;
      });
      formulaIn.addEventListener('input', updatePreview);
      fmtSel.addEventListener('change', updatePreview);
      toneSel.addEventListener('change', updatePreview);
      updatePreview();

      if (idx === draft.length - 1 && !focusedFormulaInput) focusedFormulaInput = formulaIn;

      rowFormula.append(formulaIn, preview);
      card.append(rowTop, rowFormula);
      host.appendChild(card);
    });
  };

  renderRows();

  $('btn-add-metric-row').onclick = () => {
    draft.push({
      id: 'm-' + Date.now().toString(36),
      name: 'Новая метрика',
      formula: '=PCT(IN_PROGRESS, TOTAL)',
      format: 'percent',
      tone: 'blue',
    });
    focusedFormulaInput = null;
    renderRows();
  };

  $('btn-metrics-reset').onclick = () => {
    draft = DEFAULT_BOARD_METRICS.map((m) => ({ ...m }));
    focusedFormulaInput = null;
    renderRows();
  };

  $('btn-metrics-save').onclick = async () => {
    const cleaned = draft
      .map((m) => ({
        ...m,
        name: String(m.name || '').trim(),
        formula: String(m.formula || '').trim(),
      }))
      .filter((m) => m.name && m.formula);

    if (!cleaned.length) {
      return setMsg('metrics-modal-msg', 'Добавьте хотя бы одну метрику с формулой', true);
    }

    const r = await api('PATCH', `/api/tasks/boards/${board.id}`, { metricsConfig: cleaned });
    if (!r.ok) return setMsg('metrics-modal-msg', r.data.error || 'Не удалось сохранить метрики', true);
    modal.classList.add('hidden');
    toast('Метрики доски сохранены', 'ok');
    await loadTasks();
  };

  modal.classList.remove('hidden');
}

// ---------- Быстрое окно перевода задачи в стоп ----------
function openStopReasonModal(task) {
  let modal = $('stop-reason-modal');
  if (!modal) {
    modal = el('div', 'modal hidden');
    modal.id = 'stop-reason-modal';
    const box = el('div', 'modal-box');

    const head = el('div', 'modal-head');
    head.appendChild(el('h2', '', 'Поставить задачу в стоп'));
    const xBtn = el('button', 'btn-icon-soft', '×');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => modal.classList.add('hidden'));
    head.appendChild(xBtn);
    box.appendChild(head);

    const rField = el('div', 'form-field');
    rField.append(el('label', '', 'Причина стопа / с чем столкнулась задача'));
    const rIn = document.createElement('input');
    rIn.type = 'text';
    rIn.id = 'stop-reason-input';
    rIn.maxLength = 300;
    rIn.placeholder = 'Например, ждём согласование ИБ или правки API';
    rField.appendChild(rIn);
    box.appendChild(rField);

    const bField = el('div', 'form-field');
    bField.append(el('label', '', 'Блокирующая задача (необязательно)'));
    const bSel = document.createElement('select');
    bSel.id = 'stop-blocker-task-sel';
    bField.appendChild(bSel);
    box.appendChild(bField);

    const actions = el('div', 'modal-actions');
    const cBtn = el('button', 'btn-secondary', 'Отмена');
    cBtn.type = 'button';
    cBtn.addEventListener('click', () => modal.classList.add('hidden'));
    const okBtn = el('button', 'btn-danger', 'Перевести в стоп');
    okBtn.type = 'button';
    okBtn.id = 'btn-confirm-stop';
    actions.append(cBtn, okBtn);
    box.appendChild(actions);
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  $('stop-reason-input').value = task.blocked_reason || '';
  const bSel = $('stop-blocker-task-sel');
  bSel.textContent = '';
  const noneOpt = el('option', '', 'Нет привязанной задачи');
  noneOpt.value = '';
  bSel.appendChild(noneOpt);
  App.tasks
    .filter((other) => Number(other.id) !== Number(task.id))
    .forEach((other) => {
      const o = el('option', '', `#${other.id} · ${other.title}`);
      o.value = other.id;
      bSel.appendChild(o);
    });
  bSel.value = task.blocked_by_task_id ? String(task.blocked_by_task_id) : '';

  const btnConfirm = $('btn-confirm-stop');
  btnConfirm.onclick = async () => {
    await patchTask(task.id, {
      isBlocked: true,
      blockedReason: $('stop-reason-input').value.trim() || 'Требуется разблокировка',
      blockedByTaskId: bSel.value ? Number(bSel.value) : null,
    });
    modal.classList.add('hidden');
  };

  modal.classList.remove('hidden');
  $('stop-reason-input').focus();
}

// ---------- Модальное окно создания / полного редактирования задачи ----------
function ensureTaskModal() {
  let modal = $('task-modal');
  if (modal) return modal;

  modal = el('div', 'modal hidden');
  modal.id = 'task-modal';
  const box = el('div', 'modal-box wide');

  const head = el('div', 'modal-head');
  const hTitle = el('h2', '', 'Новая задача');
  hTitle.id = 'task-modal-heading';
  head.appendChild(hTitle);
  const xBtn = el('button', 'btn-icon-soft', '×');
  xBtn.type = 'button';
  xBtn.addEventListener('click', () => modal.classList.add('hidden'));
  head.appendChild(xBtn);
  box.appendChild(head);

  const fTitle = el('div', 'form-field');
  fTitle.appendChild(el('label', '', 'Название задачи'));
  const titleIn = document.createElement('input');
  titleIn.type = 'text';
  titleIn.id = 'task-title-in';
  titleIn.maxLength = 200;
  titleIn.placeholder = 'Например, Подготовить презентацию к пятнице';
  fTitle.appendChild(titleIn);
  box.appendChild(fTitle);

  const fDesc = el('div', 'form-field');
  fDesc.appendChild(el('label', '', 'Описание'));
  const descIn = document.createElement('textarea');
  descIn.id = 'task-desc-in';
  descIn.rows = 2;
  descIn.maxLength = 1500;
  descIn.placeholder = 'Контекст, критерии готовности...';
  fDesc.appendChild(descIn);
  box.appendChild(fDesc);

  const fBoard = el('div', 'form-field');
  fBoard.appendChild(el('label', '', 'Канбан-доска'));
  const boardSel = document.createElement('select');
  boardSel.id = 'task-board-sel';
  fBoard.appendChild(boardSel);
  box.appendChild(fBoard);

  const rowStage = el('div', 'form-row-2');
  const fStage = el('div', 'form-field');
  fStage.appendChild(el('label', '', 'Этап (столбец)'));
  const stageSel = document.createElement('select');
  stageSel.id = 'task-stage-sel';
  TASK_STATUSES.forEach((st) => {
    const o = el('option', '', st.label);
    o.value = st.key;
    stageSel.appendChild(o);
  });
  fStage.appendChild(stageSel);

  const fPrio = el('div', 'form-field');
  fPrio.appendChild(el('label', '', 'Приоритет'));
  const prioSel = document.createElement('select');
  prioSel.id = 'task-prio-sel';
  Object.entries(PRIO_META).forEach(([val, info]) => {
    const o = el('option', '', info.label);
    o.value = val;
    prioSel.appendChild(o);
  });
  fPrio.appendChild(prioSel);
  rowStage.append(fStage, fPrio);
  box.appendChild(rowStage);

  const fColor = el('div', 'form-field');
  fColor.appendChild(el('label', '', 'Цвет задачи'));
  const swatches = el('div', 'color-swatches');
  swatches.id = 'task-color-swatches';
  fColor.appendChild(swatches);
  box.appendChild(fColor);

  const stopFlagWrap = el('div', 'members-checklist');
  const stopLbl = el('label');
  const stopCb = document.createElement('input');
  stopCb.type = 'checkbox';
  stopCb.id = 'task-blocked-cb';
  stopCb.addEventListener('change', () => {
    $('task-blocked-details').classList.toggle('hidden', !stopCb.checked);
  });
  stopLbl.append(stopCb, document.createTextNode('Задача в стопе (заблокирована)'));
  stopFlagWrap.appendChild(stopLbl);
  box.appendChild(stopFlagWrap);

  const stopDetails = el('div', 'hidden');
  stopDetails.id = 'task-blocked-details';
  const fReason = el('div', 'form-field');
  fReason.appendChild(el('label', '', 'Причина стопа'));
  const reasonIn = document.createElement('input');
  reasonIn.type = 'text';
  reasonIn.id = 'task-blocked-reason-in';
  reasonIn.maxLength = 300;
  reasonIn.placeholder = 'Что блокирует выполнение задачи?';
  fReason.appendChild(reasonIn);

  const fBlockerTask = el('div', 'form-field');
  fBlockerTask.appendChild(el('label', '', 'Зависит от задачи'));
  const blockerSel = document.createElement('select');
  blockerSel.id = 'task-blocked-by-sel';
  fBlockerTask.appendChild(blockerSel);
  stopDetails.append(fReason, fBlockerTask);
  box.appendChild(stopDetails);

  const fCl = el('div', 'form-field');
  fCl.appendChild(el('label', '', 'Подзадачи (чек-лист)'));
  const clList = el('div', 'checklist-editor');
  clList.id = 'task-checklist-editor';
  const clAddRow = el('div');
  clAddRow.style.display = 'flex';
  clAddRow.style.gap = '6px';
  const clIn = document.createElement('input');
  clIn.type = 'text';
  clIn.id = 'task-checklist-new-in';
  clIn.placeholder = 'Добавить шаг и нажать +';
  clIn.maxLength = 200;
  const clAddBtn = el('button', 'btn-secondary small nowrap', '+');
  clAddBtn.type = 'button';
  const addSubItem = () => {
    const txt = clIn.value.trim();
    if (!txt) return;
    TaskFilterState.modalChecklist.push({ id: 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), text: txt, done: false });
    clIn.value = '';
    renderModalChecklist();
  };
  clAddBtn.addEventListener('click', addSubItem);
  clIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSubItem();
    }
  });
  clAddRow.append(clIn, clAddBtn);
  fCl.append(clList, clAddRow);
  box.appendChild(fCl);

  const row1 = el('div', 'form-row-2');
  const fAssignee = el('div', 'form-field');
  fAssignee.appendChild(el('label', '', 'Исполнитель'));
  const assigneeSel = document.createElement('select');
  assigneeSel.id = 'task-assignee-sel';
  fAssignee.appendChild(assigneeSel);

  const fDue = el('div', 'form-field');
  fDue.appendChild(el('label', '', 'Срок выполнения'));
  const dueIn = document.createElement('input');
  dueIn.type = 'date';
  dueIn.id = 'task-due-in';
  fDue.appendChild(dueIn);
  row1.append(fAssignee, fDue);
  box.appendChild(row1);

  const fRoom = el('div', 'form-field');
  fRoom.appendChild(el('label', '', 'Связанный чат'));
  const roomSel = document.createElement('select');
  roomSel.id = 'task-room-sel';
  fRoom.appendChild(roomSel);
  box.appendChild(fRoom);

  const sourceIn = document.createElement('input');
  sourceIn.type = 'hidden';
  sourceIn.id = 'task-source-msg-id';
  box.appendChild(sourceIn);

  const msg = el('p', 'form-feedback');
  msg.id = 'task-msg';
  box.appendChild(msg);

  const actions = el('div', 'modal-actions');
  const btnCancel = el('button', 'btn-secondary', 'Отмена');
  btnCancel.type = 'button';
  btnCancel.addEventListener('click', () => modal.classList.add('hidden'));
  const btnSave = el('button', 'btn-primary', 'Сохранить задачу');
  btnSave.type = 'button';
  btnSave.id = 'task-modal-save-btn';
  btnSave.addEventListener('click', submitTaskModal);
  actions.append(btnCancel, btnSave);
  box.appendChild(actions);

  modal.appendChild(box);
  document.body.appendChild(modal);
  return modal;
}

function renderColorSwatches() {
  const wrap = $('task-color-swatches');
  if (!wrap) return;
  wrap.textContent = '';
  COLOR_OPTIONS.forEach((opt) => {
    const btn = el('button', 'color-swatch-btn' + (TaskFilterState.modalColor === opt.key ? ' active' : ''));
    btn.type = 'button';
    const dot = el('span', 'swatch-dot');
    dot.style.background = opt.dot;
    btn.append(dot, document.createTextNode(opt.label));
    btn.addEventListener('click', () => {
      TaskFilterState.modalColor = opt.key;
      renderColorSwatches();
    });
    wrap.appendChild(btn);
  });
}

function renderModalChecklist() {
  const wrap = $('task-checklist-editor');
  if (!wrap) return;
  wrap.textContent = '';
  TaskFilterState.modalChecklist.forEach((item, idx) => {
    const row = el('div', 'checklist-row' + (item.done ? ' done' : ''));
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(item.done);
    cb.addEventListener('change', () => {
      item.done = cb.checked;
      renderModalChecklist();
    });
    const txt = el('span', '', item.text);
    const rm = el('button', 'btn-icon-soft', '×');
    rm.type = 'button';
    rm.addEventListener('click', () => {
      TaskFilterState.modalChecklist.splice(idx, 1);
      renderModalChecklist();
    });
    row.append(cb, txt, rm);
    wrap.appendChild(row);
  });
}

function openTaskModal(data = {}, isEdit = false) {
  const modal = ensureTaskModal();
  TaskFilterState.editingTaskId = isEdit && data.id ? Number(data.id) : null;
  TaskFilterState.modalColor = data.color_tag || data.colorTag || 'auto';
  TaskFilterState.modalChecklist = Array.isArray(data.checklist)
    ? data.checklist.map((c) => ({ ...c }))
    : [];

  $('task-modal-heading').textContent = isEdit ? `Задача #${data.id}` : 'Новая задача';
  $('task-modal-save-btn').textContent = isEdit ? 'Сохранить изменения' : 'Создать задачу';

  $('task-title-in').value = data.title || '';
  $('task-desc-in').value = data.description || '';
  $('task-stage-sel').value = data.status || 'backlog';
  $('task-prio-sel').value = data.priority || 'normal';
  $('task-due-in').value = data.due_date || data.dueDate || '';
  $('task-source-msg-id').value = data.sourceMessageId || '';
  setMsg('task-msg', '', false);

  const bSel = $('task-board-sel');
  bSel.textContent = '';
  const boards = App.boards.length ? App.boards : [getActiveBoard()];
  boards.forEach((b) => {
    const prefix = b.scope === 'personal' ? 'Личная: ' : 'Командная: ';
    const o = el('option', '', prefix + b.name);
    o.value = String(b.id);
    bSel.appendChild(o);
  });
  const targetBoardId = data.board_id || data.boardId || App.currentBoardId || 1;
  bSel.value = String(targetBoardId);

  const isBlocked = Boolean(data.is_blocked || data.isBlocked);
  $('task-blocked-cb').checked = isBlocked;
  $('task-blocked-details').classList.toggle('hidden', !isBlocked);
  $('task-blocked-reason-in').value = data.blocked_reason || data.blockedReason || '';

  const blockerSel = $('task-blocked-by-sel');
  blockerSel.textContent = '';
  const noBlk = el('option', '', 'Нет привязанной задачи');
  noBlk.value = '';
  blockerSel.appendChild(noBlk);
  App.tasks
    .filter((other) => !TaskFilterState.editingTaskId || Number(other.id) !== TaskFilterState.editingTaskId)
    .forEach((other) => {
      const o = el('option', '', `#${other.id} · ${other.title}`);
      o.value = other.id;
      blockerSel.appendChild(o);
    });
  blockerSel.value = data.blocked_by_task_id ? String(data.blocked_by_task_id) : '';

  const aSel = $('task-assignee-sel');
  aSel.textContent = '';
  App.users.forEach((u) => {
    const o = el('option', '', u.name + (u.department ? ` (${u.department})` : ''));
    o.value = u.id;
    aSel.appendChild(o);
  });
  if (data.assignee_id || data.assigneeId) aSel.value = String(data.assignee_id || data.assigneeId);
  else if (App.me) aSel.value = String(App.me.id);

  const rSel = $('task-room-sel');
  rSel.textContent = '';
  const noneOpt = el('option', '', 'Без привязки к чату');
  noneOpt.value = '';
  rSel.appendChild(noneOpt);
  App.rooms.forEach((r) => {
    const o = el('option', '', r.name || 'Личный чат');
    o.value = r.id;
    rSel.appendChild(o);
  });
  const rid = data.room_id !== undefined ? data.room_id : data.roomId;
  rSel.value = rid ? String(rid) : '';

  renderColorSwatches();
  renderModalChecklist();
  modal.classList.remove('hidden');
  $('task-title-in').focus();
}

async function submitTaskModal() {
  const isBlocked = $('task-blocked-cb').checked;
  const boardId = $('task-board-sel').value ? Number($('task-board-sel').value) : (App.currentBoardId || 1);
  const payload = {
    title: $('task-title-in').value.trim(),
    description: $('task-desc-in').value.trim(),
    boardId,
    status: $('task-stage-sel').value,
    priority: $('task-prio-sel').value,
    colorTag: TaskFilterState.modalColor,
    isBlocked,
    blockedReason: isBlocked ? ($('task-blocked-reason-in').value.trim() || 'Требуется разблокировка') : null,
    blockedByTaskId: isBlocked && $('task-blocked-by-sel').value ? Number($('task-blocked-by-sel').value) : null,
    checklist: TaskFilterState.modalChecklist,
    assigneeId: $('task-assignee-sel').value ? Number($('task-assignee-sel').value) : null,
    dueDate: $('task-due-in').value || null,
    roomId: $('task-room-sel').value ? Number($('task-room-sel').value) : null,
    sourceMessageId: $('task-source-msg-id').value ? Number($('task-source-msg-id').value) : null,
  };

  const isEdit = Boolean(TaskFilterState.editingTaskId);
  const r = isEdit
    ? await api('PATCH', `/api/tasks/${TaskFilterState.editingTaskId}`, payload)
    : await api('POST', '/api/tasks', payload);

  if (!r.ok) return setMsg('task-msg', r.data.error || 'Не удалось сохранить задачу', true);
  $('task-modal').classList.add('hidden');
  if (boardId) {
    App.currentBoardId = boardId;
    localStorage.setItem('selectedBoardId', String(boardId));
  }
  toast(isEdit ? 'Задача обновлена' : 'Задача добавлена на доску', 'ok');
  await loadTasks();
}

$('btn-new-task-side').addEventListener('click', () => openTaskModal({ status: 'backlog', boardId: getActiveBoard().id }));

$('task-scope-filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  App.taskScope = btn.dataset.tscope;
  $('task-scope-filters').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderTasksSidebarSummary();
  if (App.activeView === 'tasks') renderTasksBoard();
});

document.querySelector('[data-nav="tasks"]').addEventListener('click', () => {
  renderTasksBoard();
});
$('empty-open-tasks').addEventListener('click', () => {
  renderTasksBoard();
});

socket.on('task-updated', ({ event, task, byUserId }) => {
  loadTasks();
  if (event === 'created' && task && App.me && Number(byUserId) !== Number(App.me.id) && Number(task.assignee_id) === Number(App.me.id)) {
    beep();
    toast(`Вам назначена задача: ${task.title}`);
    notifyDesktop('Новая задача', task.title, () => switchNav('tasks'));
  }
});

socket.on('board-updated', () => {
  loadTasks();
});

App.onLogin.push(() => {
  loadTasks();
});
App.onUsersLoaded.push(() => {
  if (App.activeView === 'tasks') renderTasksBoard();
});
