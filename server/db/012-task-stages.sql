-- Расширение этапов задач до 5 столбцов (Бэклог, К выполнению, В работе, На проверке, Готово)
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE tasks
  ADD CONSTRAINT tasks_status_check CHECK (status IN ('backlog', 'todo', 'in_progress', 'review', 'done'));
