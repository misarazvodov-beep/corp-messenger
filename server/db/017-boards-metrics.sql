-- Пользовательские и командные канбан-доски и настраиваемые метрики по формулам
CREATE TABLE IF NOT EXISTS task_boards (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  scope VARCHAR(20) NOT NULL DEFAULT 'team' CHECK (scope IN ('personal', 'team')),
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  metrics_config JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS task_board_members (
  board_id BIGINT NOT NULL REFERENCES task_boards(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (board_id, user_id)
);

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS board_id BIGINT REFERENCES task_boards(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_board ON tasks (board_id, status);
