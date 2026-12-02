-- Автоматические статусы (отпуск, график работы, не на рабочем месте), папки чатов и закрепление чатов

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS work_start VARCHAR(5) NOT NULL DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS work_end VARCHAR(5) NOT NULL DEFAULT '18:00',
  ADD COLUMN IF NOT EXISTS work_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  ADD COLUMN IF NOT EXISTS auto_schedule BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS logged_out BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS auto_leave_active BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS chat_folders JSONB;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_presence_status_check;
ALTER TABLE users
  ADD CONSTRAINT users_presence_status_check
  CHECK (presence_status IN ('available', 'on_call', 'meeting', 'busy', 'dnd', 'away', 'vacation', 'off_work'));

ALTER TABLE room_members
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_room_members_pinned ON room_members (user_id, is_pinned, pinned_at DESC);
