const { pool } = require('./db');

const VALID_STATUSES = ['available', 'on_call', 'meeting', 'busy', 'dnd', 'away', 'vacation', 'off_work'];

const DEFAULT_CHAT_FOLDERS = [
  { id: 'all', label: 'Все', builtin: true, visible: true, rule: 'all', roomIds: [] },
  { id: 'unread', label: 'Непрочитанные', builtin: true, visible: true, rule: 'unread', roomIds: [] },
  { id: 'direct', label: 'Личные', builtin: true, visible: true, rule: 'direct', roomIds: [] },
  { id: 'group', label: 'Группы', builtin: true, visible: true, rule: 'group', roomIds: [] },
];

function sanitizeFolders(raw) {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_CHAT_FOLDERS.map((f) => ({ ...f, roomIds: [] }));
  }
  const VALID_RULES = ['all', 'unread', 'direct', 'group', 'pinned', 'custom'];
  const seen = new Set();
  const list = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim().slice(0, 48);
    const label = String(item.label || '').trim().slice(0, 32);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);

    const builtin = ['all', 'unread', 'direct', 'group'].includes(id);
    const rule = builtin
      ? id
      : (VALID_RULES.includes(item.rule) ? item.rule : 'custom');
    const roomIds = Array.isArray(item.roomIds)
      ? [...new Set(item.roomIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
      : [];

    list.push({
      id,
      label,
      builtin,
      visible: item.visible !== false,
      rule,
      roomIds,
    });
  }

  for (const def of DEFAULT_CHAT_FOLDERS) {
    if (!seen.has(def.id)) {
      list.push({ ...def, roomIds: [] });
    }
  }

  if (!list.some((f) => f.visible)) {
    const allFolder = list.find((f) => f.id === 'all') || list[0];
    if (allFolder) allFolder.visible = true;
  }

  return list.slice(0, 20);
}

function normalizeWorkTime(val, fallback) {
  const s = String(val || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
}

function normalizeWorkDays(val) {
  if (!Array.isArray(val)) return [1, 2, 3, 4, 5];
  const days = [...new Set(val.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
  return days;
}

function parseMinutes(hhmm) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatLocalDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDDMM(isoDate) {
  const s = String(isoDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return `${s.slice(8, 10)}.${s.slice(5, 7)}`;
}

function isWithinWorkSchedule(user, nowDate = new Date()) {
  const workDays = normalizeWorkDays(user.work_days);
  const jsDay = nowDate.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  if (!workDays.includes(isoDay)) return false;

  const startMin = parseMinutes(normalizeWorkTime(user.work_start, '09:00'));
  const endMin = parseMinutes(normalizeWorkTime(user.work_end, '18:00'));
  if (startMin === null || endMin === null) return true;
  if (startMin === endMin) return true;

  const curMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}

function buildLeaveStatus(leave) {
  const fromStr = String(leave.date_from || '').slice(0, 10);
  const toStr = leave.date_to ? String(leave.date_to).slice(0, 10) : fromStr;
  if (leave.type === 'vacation') {
    return { status: 'vacation', text: `В отпуске до ${formatShortDDMM(toStr)}` };
  }
  if (leave.type === 'business_trip') {
    return { status: 'away', text: `В командировке до ${formatShortDDMM(toStr)}` };
  }
  return { status: 'away', text: `Отгул (${formatShortDDMM(fromStr)})` };
}

function computeDesiredPresence(user, activeLeave, options = {}) {
  const nowDate = options.now instanceof Date ? options.now : new Date();
  const autoSchedule = user.auto_schedule !== false;

  if (user.presence_status === 'on_call') {
    return {
      changed: false,
      presence_status: 'on_call',
      status_text: user.status_text || 'На звонке',
      auto_leave_active: Boolean(user.auto_leave_active),
    };
  }

  let nextStatus = user.presence_status || 'available';
  let nextText = user.status_text || null;
  let nextLeaveActive = Boolean(user.auto_leave_active);

  if (activeLeave) {
    const leavePres = buildLeaveStatus(activeLeave);
    nextStatus = leavePres.status;
    nextText = leavePres.text;
    nextLeaveActive = true;
  } else if (nextLeaveActive) {
    nextLeaveActive = false;
    if (user.logged_out || (autoSchedule && !isWithinWorkSchedule(user, nowDate))) {
      nextStatus = 'off_work';
      nextText = 'Не на рабочем месте';
    } else {
      nextStatus = 'available';
      nextText = null;
    }
  } else if (user.logged_out) {
    nextStatus = 'off_work';
    nextText = nextStatus === user.presence_status && user.status_text ? user.status_text : 'Не на рабочем месте';
  } else if (autoSchedule && !isWithinWorkSchedule(user, nowDate)) {
    nextStatus = 'off_work';
    nextText = nextStatus === user.presence_status && user.status_text ? user.status_text : 'Не на рабочем месте';
  } else if (nextStatus === 'off_work' && !options.preserveManualOffWork) {
    nextStatus = 'available';
    if (nextText === 'Не на рабочем месте') nextText = null;
  }

  const changed =
    nextStatus !== (user.presence_status || 'available') ||
    (nextText || null) !== (user.status_text || null) ||
    nextLeaveActive !== Boolean(user.auto_leave_active);

  return {
    changed,
    presence_status: nextStatus,
    status_text: nextText,
    auto_leave_active: nextLeaveActive,
  };
}

function pickActiveLeave(leaves, todayStr) {
  if (!Array.isArray(leaves) || !leaves.length) return null;
  return (
    leaves.find((a) => {
      if (a.status !== 'approved') return false;
      if (!['vacation', 'day_off', 'business_trip'].includes(a.type)) return false;
      if (!a.date_from) return false;
      const fromStr = String(a.date_from).slice(0, 10);
      const toStr = a.date_to ? String(a.date_to).slice(0, 10) : fromStr;
      return fromStr <= todayStr && todayStr <= toStr;
    }) || null
  );
}

async function applyComputedPresence(user, activeLeave, io, options = {}) {
  const desired = computeDesiredPresence(user, activeLeave, options);
  if (desired.changed) {
    await pool.query(
      `UPDATE users SET presence_status = $1, status_text = $2, auto_leave_active = $3 WHERE id = $4`,
      [desired.presence_status, desired.status_text, desired.auto_leave_active, user.id]
    );
    if (io) {
      io.emit('profile-updated', {
        userId: user.id,
        presence_status: desired.presence_status,
        status_text: desired.status_text,
        auto_leave_active: desired.auto_leave_active,
      });
    }
  }
  return {
    ...user,
    presence_status: desired.presence_status,
    status_text: desired.status_text,
    auto_leave_active: desired.auto_leave_active,
  };
}

async function syncUserPresence(userId, io, options = {}) {
  const nowDate = options.now instanceof Date ? options.now : new Date();
  const todayStr = options.today || formatLocalDate(nowDate);

  const userRes = await pool.query(
    `SELECT id, email, name, avatar_url, department, position, about, presence_status, status_text,
            work_start, work_end, work_days, auto_schedule, logged_out, auto_leave_active, chat_folders
     FROM users WHERE id = $1`,
    [Number(userId)]
  );
  const user = userRes.rows[0];
  if (!user) return null;

  const leavesRes = await pool.query(
    `SELECT id, type, date_from, date_to, requester_id, status
     FROM approvals
     WHERE requester_id = $1 AND status = 'approved' AND type IN ('vacation', 'day_off', 'business_trip')`,
    [Number(userId)]
  );
  const activeLeave = pickActiveLeave(leavesRes.rows, todayStr);
  return applyComputedPresence(user, activeLeave, io, { ...options, now: nowDate });
}

async function syncAllPresences(io, options = {}) {
  const nowDate = options.now instanceof Date ? options.now : new Date();
  const todayStr = options.today || formatLocalDate(nowDate);

  const usersRes = await pool.query(
    `SELECT id, email, name, avatar_url, department, position, about, presence_status, status_text,
            work_start, work_end, work_days, auto_schedule, logged_out, auto_leave_active
     FROM users WHERE registered = TRUE`
  );
  const leavesRes = await pool.query(
    `SELECT id, type, date_from, date_to, requester_id, status
     FROM approvals
     WHERE status = 'approved' AND type IN ('vacation', 'day_off', 'business_trip')`
  );

  const byUser = new Map();
  for (const row of leavesRes.rows) {
    const uid = Number(row.requester_id);
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(row);
  }

  for (const user of usersRes.rows) {
    const activeLeave = pickActiveLeave(byUser.get(Number(user.id)) || [], todayStr);
    await applyComputedPresence(user, activeLeave, io, { ...options, now: nowDate });
  }
}

module.exports = {
  VALID_STATUSES,
  DEFAULT_CHAT_FOLDERS,
  sanitizeFolders,
  normalizeWorkTime,
  normalizeWorkDays,
  isWithinWorkSchedule,
  computeDesiredPresence,
  syncUserPresence,
  syncAllPresences,
  formatLocalDate,
};
