const crypto = require('crypto');

function hashDemoPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

function createMockPool() {
  const now = Date.now();
  const min = (m) => new Date(now - m * 60000);
  const plusHrs = (h) => new Date(now + h * 3600000);
  const demoPass = hashDemoPassword('demo12345');

  const state = {
    nextUserId: 5,
    nextCodeId: 1,
    nextRoomId: 4,
    nextMessageId: 14,
    nextMeetingId: 3,
    nextPollId: 2,
    nextOptionId: 4,
    nextTaskId: 7,
    nextBoardId: 3,
    nextApprovalId: 4,
    users: [
      {
        id: 1,
        email: 'anna.ivanova@company.local',
        name: 'Иванова Анна Сергеевна',
        password_hash: demoPass,
        avatar_url: null,
        must_change_password: false,
        registered: true,
        is_online: false,
        presence_status: 'available',
        status_text: 'Открыта к вопросам по онбордингу',
        work_start: '09:00',
        work_end: '18:00',
        work_days: [1, 2, 3, 4, 5],
        auto_schedule: true,
        logged_out: false,
        auto_leave_active: false,
        chat_folders: null,
        last_seen: min(5),
        birth_date: '1993-05-14',
        department: 'HR',
        position: 'Руководитель HR-отдела',
        about: 'Подбор персонала, адаптация и корпоративная культура.',
        created_at: min(1440),
      },
      {
        id: 2,
        email: 'ivan.petrov@company.local',
        name: 'Петров Иван Алексеевич',
        password_hash: demoPass,
        avatar_url: null,
        must_change_password: false,
        registered: true,
        is_online: true,
        presence_status: 'available',
        status_text: 'Готовлю релиз v2.4',
        work_start: '09:00',
        work_end: '18:00',
        work_days: [1, 2, 3, 4, 5],
        auto_schedule: true,
        logged_out: false,
        auto_leave_active: false,
        chat_folders: null,
        last_seen: new Date(),
        birth_date: '1990-11-22',
        department: 'Разработка',
        position: 'Ведущий разработчик',
        about: 'Backend, архитектура и производительность.',
        created_at: min(1440),
      },
      {
        id: 3,
        email: 'elena.smirnova@company.local',
        name: 'Смирнова Елена Викторовна',
        password_hash: demoPass,
        avatar_url: null,
        must_change_password: false,
        registered: true,
        is_online: true,
        presence_status: 'meeting',
        status_text: 'На регресс-тестировании',
        work_start: '09:00',
        work_end: '18:00',
        work_days: [1, 2, 3, 4, 5],
        auto_schedule: true,
        logged_out: false,
        auto_leave_active: false,
        chat_folders: null,
        last_seen: new Date(),
        birth_date: '1995-03-08',
        department: 'QA',
        position: 'Ведущий инженер QA',
        about: 'Автоматизация тестов и контроль качества релизов.',
        created_at: min(1440),
      },
      {
        id: 4,
        email: 'dmitry.volkov@company.local',
        name: 'Волков Дмитрий Андреевич',
        password_hash: demoPass,
        avatar_url: null,
        must_change_password: false,
        registered: true,
        is_online: false,
        presence_status: 'busy',
        status_text: 'Сводка бюджета Q4',
        work_start: '09:00',
        work_end: '18:00',
        work_days: [1, 2, 3, 4, 5],
        auto_schedule: true,
        logged_out: false,
        auto_leave_active: false,
        chat_folders: null,
        last_seen: min(35),
        birth_date: '1988-09-19',
        department: 'Финансовый отдел',
        position: 'Финансовый директор',
        about: 'Финансовое планирование и бюджетирование.',
        created_at: min(1440),
      },
    ],
    login_codes: [],
    rooms: [
      {
        id: 1,
        name: 'Общий чат компании',
        type: 'group',
        pinned_message_id: 1,
        created_at: min(600),
      },
      {
        id: 2,
        name: 'Разработка и релизы',
        type: 'group',
        pinned_message_id: null,
        created_at: min(300),
      },
      {
        id: 3,
        name: null,
        type: 'direct',
        pinned_message_id: null,
        created_at: min(120),
      },
    ],
    room_members: [
      { room_id: 1, user_id: 1, last_read_message_id: 4, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(600) },
      { room_id: 1, user_id: 2, last_read_message_id: 4, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(600) },
      { room_id: 1, user_id: 3, last_read_message_id: 4, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(600) },
      { room_id: 1, user_id: 4, last_read_message_id: 3, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(600) },
      { room_id: 2, user_id: 1, last_read_message_id: 5, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(300) },
      { room_id: 2, user_id: 2, last_read_message_id: 6, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(300) },
      { room_id: 2, user_id: 3, last_read_message_id: 6, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(300) },
      { room_id: 3, user_id: 1, last_read_message_id: 7, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(120) },
      { room_id: 3, user_id: 2, last_read_message_id: 7, my_pinned_message_id: null, is_pinned: false, pinned_at: null, joined_at: min(120) },
    ],
    messages: [
      {
        id: 1,
        room_id: 1,
        user_id: 1,
        text: 'Коллеги, добро пожаловать в обновлённый корпоративный мессенджер! Здесь можно общаться, ставить задачи прямо из сообщений, проводить опросы и планировать встречи.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(180),
      },
      {
        id: 2,
        room_id: 1,
        user_id: 2,
        text: 'Отлично! Мы уже подключили доску задач и быстрые реакции на сообщения.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: 1,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(150),
      },
      {
        id: 3,
        room_id: 1,
        user_id: 3,
        text: 'Проверила уведомления и календарь встреч — всё синхронизируется мгновенно.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(110),
      },
      {
        id: 4,
        room_id: 1,
        user_id: 1,
        text: '📊 В какое время удобнее проводить еженедельный синк команды?',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: 1,
        created_at: min(90),
      },
      {
        id: 5,
        room_id: 2,
        user_id: 2,
        text: 'Сборка релиз-кандидата готова. Елена, сможешь прогнать smoke-тесты до 17:00?',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(60),
      },
      {
        id: 6,
        room_id: 2,
        user_id: 3,
        text: 'Да, уже взяла в работу! Завела задачу на проверку авторизации и вложений.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: 5,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(45),
      },
      {
        id: 7,
        room_id: 3,
        user_id: 2,
        text: 'Анна, привет! Отправил материалы по онбордингу новых разработчиков, посмотри, пожалуйста, когда будет минутка.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(25),
      },
      {
        id: 8,
        room_id: 2,
        user_id: 3,
        text: '@Иван уточни, пожалуйста, стенд staging-2 уже обновлён под новую миграцию?',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: 5,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(55),
      },
      {
        id: 9,
        room_id: 2,
        user_id: 2,
        text: '@Елена да, миграции накатили, тестовые учётки активны. Можно проверять!',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: 5,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        created_at: min(50),
      },
      {
        id: 10,
        room_id: 1,
        user_id: 4,
        text: '@Анна спасибо, финансовый отдел тоже подключился — очень удобно вести задачи в одном окне.',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: 1,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        approval_id: null,
        created_at: min(140),
      },
      {
        id: 11,
        room_id: 3,
        user_id: 2,
        text: '📋 Заявка на согласование: Ежегодный отпуск (7 дней)',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        approval_id: 1,
        created_at: min(18),
      },
      {
        id: 12,
        room_id: 1,
        user_id: 3,
        text: '📋 Заявка на согласование: Лицензии мониторинга и стенда QA',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        approval_id: 2,
        created_at: min(35),
      },
      {
        id: 13,
        room_id: 2,
        user_id: 1,
        text: '📋 Заявка на согласование: Доступ к дашборду аналитики найма',
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        approval_id: 3,
        created_at: min(80),
      },
    ],
    message_reactions: [
      { message_id: 1, user_id: 2, emoji: '🔥', created_at: min(170) },
      { message_id: 1, user_id: 3, emoji: '👍', created_at: min(165) },
      { message_id: 1, user_id: 4, emoji: '👍', created_at: min(160) },
      { message_id: 2, user_id: 1, emoji: '✅', created_at: min(140) },
    ],
    meetings: [
      {
        id: 1,
        organizer_id: 2,
        topic: 'Планирование релиза v2.4',
        description: 'Обсуждаем чек-лист запуска, статус QA и план деплоя.',
        location: 'Переговорная №2 / Видеозвонок',
        starts_at: plusHrs(3).toISOString(),
        duration_minutes: 60,
        status: 'pending',
        created_at: min(90),
        updated_at: min(90),
      },
      {
        id: 2,
        organizer_id: 1,
        topic: 'Синк по адаптации новых сотрудников',
        description: 'Согласуем чек-лист первого дня и доступы.',
        location: 'Онлайн',
        starts_at: plusHrs(26).toISOString(),
        duration_minutes: 45,
        status: 'pending',
        created_at: min(50),
        updated_at: min(50),
      },
    ],
    meeting_guests: [
      { meeting_id: 1, user_id: 1, status: 'pending' },
      { meeting_id: 1, user_id: 3, status: 'accepted' },
      { meeting_id: 2, user_id: 2, status: 'accepted' },
      { meeting_id: 2, user_id: 4, status: 'pending' },
    ],
    polls: [
      {
        id: 1,
        room_id: 1,
        created_by: 1,
        question: 'В какое время удобнее проводить еженедельный синк команды?',
        multiple: false,
        anonymous: false,
        closed: false,
        created_at: min(90),
      },
    ],
    poll_options: [
      { id: 1, poll_id: 1, text: 'Понедельник, 10:00', position: 0 },
      { id: 2, poll_id: 1, text: 'Вторник, 11:00', position: 1 },
      { id: 3, poll_id: 1, text: 'Среда, 15:00', position: 2 },
    ],
    poll_votes: [
      { poll_id: 1, option_id: 2, user_id: 2, created_at: min(85) },
      { poll_id: 1, option_id: 2, user_id: 3, created_at: min(80) },
    ],
    task_boards: [
      {
        id: 1,
        name: 'Основная командная доска',
        description: 'Общий бэклог разработки, QA и релизных задач команды',
        scope: 'team',
        owner_id: 2,
        metrics_config: [
          { id: 'm1', name: 'Всего задач', formula: '=TOTAL', format: 'number', tone: 'blue' },
          { id: 'm2', name: 'Выполнение', formula: '=PCT(DONE, TOTAL)', format: 'percent', tone: 'green' },
          { id: 'm3', name: 'Задачи в стопе', formula: '=BLOCKED', format: 'number', tone: 'red' },
          { id: 'm4', name: 'Критичные P0', formula: '=CRITICAL', format: 'number', tone: 'amber' },
        ],
        created_at: min(600),
        updated_at: min(600),
      },
      {
        id: 2,
        name: 'Личный план онбординга',
        description: 'Персональная доска задач по адаптации сотрудников',
        scope: 'personal',
        owner_id: 1,
        metrics_config: [
          { id: 'mp1', name: 'Задач в плане', formula: '=TOTAL', format: 'number', tone: 'blue' },
          { id: 'mp2', name: 'Готово %', formula: '=PCT(DONE, TOTAL)', format: 'percent', tone: 'green' },
        ],
        created_at: min(300),
        updated_at: min(300),
      },
    ],
    task_board_members: [
      { board_id: 1, user_id: 1 },
      { board_id: 1, user_id: 2 },
      { board_id: 1, user_id: 3 },
      { board_id: 1, user_id: 4 },
      { board_id: 2, user_id: 1 },
    ],
    tasks: [
      {
        id: 1,
        board_id: 1,
        title: 'Прогнать smoke-тесты релиза v2.4',
        description: 'Проверить регистрацию, отправку файлов и работу календаря встреч.',
        status: 'in_progress',
        priority: 'critical',
        is_blocked: false,
        blocked_reason: null,
        blocked_by_task_id: null,
        color_tag: 'auto',
        checklist: [
          { id: 'c1', text: 'Проверить вход и регистрацию', done: true },
          { id: 'c2', text: 'Проверить видеозвонки WebRTC', done: false },
        ],
        room_id: 2,
        source_message_id: 5,
        creator_id: 2,
        assignee_id: 3,
        due_date: new Date(now + 86400000).toISOString().slice(0, 10),
        created_at: min(44),
        updated_at: min(40),
      },
      {
        id: 2,
        board_id: 1,
        title: 'Обновить памятку по онбордингу для новых сотрудников',
        description: 'Добавить раздел с инструкцией по корпоративному мессенджеру.',
        status: 'todo',
        priority: 'normal',
        is_blocked: false,
        blocked_reason: null,
        blocked_by_task_id: null,
        color_tag: 'auto',
        checklist: [],
        room_id: 3,
        source_message_id: 7,
        creator_id: 2,
        assignee_id: 1,
        due_date: new Date(now + 3 * 86400000).toISOString().slice(0, 10),
        created_at: min(20),
        updated_at: min(20),
      },
      {
        id: 3,
        board_id: 1,
        title: 'Утвердить бюджет Q4 на корпоративную инфраструктуру',
        description: 'Свести расходы на серверы и резервное копирование.',
        status: 'done',
        priority: 'normal',
        is_blocked: false,
        blocked_reason: null,
        blocked_by_task_id: null,
        color_tag: 'auto',
        checklist: [
          { id: 'c3', text: 'Сверить счета за облако', done: true },
        ],
        room_id: 1,
        source_message_id: null,
        creator_id: 4,
        assignee_id: 4,
        due_date: new Date(now).toISOString().slice(0, 10),
        created_at: min(200),
        updated_at: min(100),
      },
      {
        id: 4,
        board_id: 1,
        title: 'Настроить единый SSO-вход для новых отделов',
        description: 'Собрать требования от команд безопасности и разработки.',
        status: 'backlog',
        priority: 'low',
        is_blocked: false,
        blocked_reason: null,
        blocked_by_task_id: null,
        color_tag: 'auto',
        checklist: [],
        room_id: 2,
        source_message_id: null,
        creator_id: 2,
        assignee_id: 2,
        due_date: new Date(now + 10 * 86400000).toISOString().slice(0, 10),
        created_at: min(300),
        updated_at: min(300),
      },
      {
        id: 5,
        board_id: 1,
        title: 'Согласовать доступ к платёжному шлюзу в релизе',
        description: 'Задача столкнулась со стопом до завершения проверки безопасности.',
        status: 'review',
        priority: 'high',
        is_blocked: true,
        blocked_reason: 'Ожидается подпись от отдела информационной безопасности',
        blocked_by_task_id: 1,
        color_tag: 'auto',
        checklist: [
          { id: 'c4', text: 'Передать сертификаты на аудит', done: true },
          { id: 'c5', text: 'Получить подтверждение ИБ', done: false },
        ],
        room_id: 1,
        source_message_id: null,
        creator_id: 3,
        assignee_id: 2,
        due_date: new Date(now + 2 * 86400000).toISOString().slice(0, 10),
        created_at: min(70),
        updated_at: min(30),
      },
      {
        id: 6,
        board_id: 2,
        title: 'Подготовить приветственную встречу для стажёров',
        description: 'Сформировать список наставников и график вводных созвонов.',
        status: 'todo',
        priority: 'high',
        is_blocked: false,
        blocked_reason: null,
        blocked_by_task_id: null,
        color_tag: 'purple',
        checklist: [
          { id: 'c6', text: 'Согласовать список наставников', done: true },
          { id: 'c7', text: 'Отправить приглашения в календарь', done: false },
        ],
        room_id: null,
        source_message_id: null,
        creator_id: 1,
        assignee_id: 1,
        due_date: new Date(now + 86400000).toISOString().slice(0, 10),
        created_at: min(90),
        updated_at: min(90),
      },
    ],
    approvals: [
      {
        id: 1,
        type: 'vacation',
        title: 'Ежегодный отпуск (7 дней)',
        description: 'Плановый отпуск после релиза v2.4. Заместителем на время отсутствия остаётся Елена Смирнова.',
        amount: null,
        date_from: new Date(now + 14 * 86400000).toISOString().slice(0, 10),
        date_to: new Date(now + 21 * 86400000).toISOString().slice(0, 10),
        requester_id: 2,
        approver_id: 1,
        room_id: 3,
        status: 'pending',
        decision_comment: null,
        decided_at: null,
        created_at: min(18),
        updated_at: min(18),
      },
      {
        id: 2,
        type: 'purchase',
        title: 'Лицензии мониторинга и стенда QA',
        description: 'Продление годового пакета нагрузочного тестирования и мониторинга ошибок перед запуском.',
        amount: '28 000 ₽',
        date_from: null,
        date_to: null,
        requester_id: 3,
        approver_id: 4,
        room_id: 1,
        status: 'pending',
        decision_comment: null,
        decided_at: null,
        created_at: min(35),
        updated_at: min(35),
      },
      {
        id: 3,
        type: 'access',
        title: 'Доступ к дашборду аналитики найма',
        description: 'Нужны права на чтение отчётов по воронке кандидатов для HR-команды.',
        amount: null,
        date_from: null,
        date_to: null,
        requester_id: 1,
        approver_id: 2,
        room_id: 2,
        status: 'approved',
        decision_comment: 'Права выданы, доступ открыт по корпоративной учётке.',
        decided_at: min(65),
        created_at: min(80),
        updated_at: min(65),
      },
    ],
  };

  function res(rows) {
    return { rows, rowCount: rows.length };
  }

  function findUser(id) {
    return state.users.find((u) => u.id === Number(id));
  }

  function findMsg(id) {
    return state.messages.find((m) => m.id === Number(id));
  }

  function getMessageReactions(messageId, myUserId) {
    const grouped = new Map();
    state.message_reactions
      .filter((r) => r.message_id === Number(messageId))
      .forEach((r) => {
        if (!grouped.has(r.emoji)) {
          grouped.set(r.emoji, { emoji: r.emoji, count: 0, mine: false, users: [] });
        }
        const entry = grouped.get(r.emoji);
        entry.count += 1;
        if (r.user_id === Number(myUserId)) entry.mine = true;
        const u = findUser(r.user_id);
        if (u) entry.users.push(u.name);
      });
    return [...grouped.values()];
  }

  function getThreadSummary(rootId) {
    const replies = state.messages.filter((m) => m.thread_root_id === Number(rootId) && !m.deleted_at);
    const seen = new Set();
    const participants = [];
    for (let i = replies.length - 1; i >= 0; i -= 1) {
      const uid = replies[i].user_id;
      if (!seen.has(uid)) {
        seen.add(uid);
        const u = findUser(uid);
        if (u) participants.push({ id: u.id, name: u.name, avatar_url: u.avatar_url });
      }
      if (participants.length >= 3) break;
    }
    const lastAt = replies.length ? replies[replies.length - 1].created_at : null;
    return {
      thread_count: replies.length,
      thread_last_at: lastAt,
      thread_participants: participants,
    };
  }

  function formatMeeting(m) {
    const org = findUser(m.organizer_id);
    const guests = state.meeting_guests
      .filter((g) => g.meeting_id === m.id)
      .map((g) => {
        const u = findUser(g.user_id);
        return { id: g.user_id, name: u ? u.name : 'Сотрудник', status: g.status };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

    return {
      id: m.id,
      topic: m.topic,
      description: m.description,
      location: m.location,
      starts_at: m.starts_at,
      duration_minutes: m.duration_minutes,
      status: m.status,
      organizer_id: m.organizer_id,
      organizer_name: org ? org.name : 'Сотрудник',
      guests,
    };
  }

  function formatTask(t) {
    const creator = findUser(t.creator_id);
    const assignee = t.assignee_id ? findUser(t.assignee_id) : null;
    const room = t.room_id ? state.rooms.find((r) => r.id === t.room_id) : null;
    const board = t.board_id ? state.task_boards.find((b) => b.id === Number(t.board_id)) : null;
    const blocker = t.blocked_by_task_id ? state.tasks.find((x) => x.id === Number(t.blocked_by_task_id)) : null;
    return {
      ...t,
      board_id: t.board_id ? Number(t.board_id) : 1,
      board_name: board ? board.name : 'Основная командная доска',
      is_blocked: Boolean(t.is_blocked),
      blocked_reason: t.blocked_reason || null,
      blocked_by_task_id: t.blocked_by_task_id || null,
      blocked_by_title: blocker ? blocker.title : null,
      color_tag: t.color_tag || 'auto',
      checklist: Array.isArray(t.checklist) ? t.checklist : [],
      creator_name: creator ? creator.name : 'Сотрудник',
      assignee_name: assignee ? assignee.name : null,
      assignee_department: assignee ? assignee.department : null,
      room_name: room ? room.name || 'Личный чат' : null,
    };
  }

  function formatBoard(b) {
    const owner = findUser(b.owner_id);
    const memberIds = state.task_board_members
      .filter((m) => m.board_id === b.id)
      .map((m) => Number(m.user_id));
    return {
      ...b,
      owner_name: owner ? owner.name : 'Сотрудник',
      member_ids: memberIds,
      metrics_config: Array.isArray(b.metrics_config) ? b.metrics_config : [],
    };
  }

  function formatApproval(a, reqUserId) {
    const req = findUser(a.requester_id);
    const app = findUser(a.approver_id);
    const room = a.room_id ? state.rooms.find((r) => r.id === a.room_id) : null;
    let roomName = room ? room.name : null;
    if (room && room.type === 'direct') {
      const other = state.room_members.find((m) => m.room_id === room.id && m.user_id !== Number(reqUserId));
      const ou = other ? findUser(other.user_id) : null;
      roomName = ou ? ou.name : 'Личный чат';
    }
    return {
      ...a,
      requester_name: req ? req.name : 'Сотрудник',
      requester_avatar: req ? req.avatar_url : null,
      requester_department: req ? req.department : null,
      requester_position: req ? req.position : null,
      approver_name: app ? app.name : 'Руководитель',
      approver_avatar: app ? app.avatar_url : null,
      approver_department: app ? app.department : null,
      approver_position: app ? app.position : null,
      room_name: roomName,
    };
  }

  async function query(sqlText, params = []) {
    const q = sqlText.replace(/\s+/g, ' ').trim();

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      return res([]);
    }

    if (q === 'SELECT NOW() AS now') {
      return res([{ now: new Date() }]);
    }

    // --- USERS & PROFILE ---
    if (q === 'SELECT registered FROM users WHERE email = $1') {
      const u = state.users.find((x) => x.email === params[0]);
      return res(u ? [{ registered: u.registered }] : []);
    }

    if (q.startsWith('INSERT INTO users (email, name, password_hash, registered, birth_date')) {
      const [email, name, password_hash, birth_date, department, position, about] = params;
      let u = state.users.find((x) => x.email === email);
      if (u) {
        Object.assign(u, {
          name,
          password_hash,
          registered: true,
          must_change_password: false,
          birth_date,
          department,
          position,
          about,
        });
      } else {
        u = {
          id: state.nextUserId++,
          email,
          name,
          password_hash,
          avatar_url: null,
          must_change_password: false,
          registered: true,
          is_online: false,
          presence_status: 'available',
          status_text: null,
          work_start: '09:00',
          work_end: '18:00',
          work_days: [1, 2, 3, 4, 5],
          auto_schedule: true,
          logged_out: false,
          auto_leave_active: false,
          chat_folders: null,
          last_seen: new Date(),
          birth_date,
          department,
          position,
          about,
          created_at: new Date(),
        };
        state.users.push(u);
        state.room_members.push({
          room_id: 1,
          user_id: u.id,
          last_read_message_id: 0,
          my_pinned_message_id: null,
          is_pinned: false,
          pinned_at: null,
          joined_at: new Date(),
        });
        state.task_board_members.push({ board_id: 1, user_id: u.id });
      }
      return res([
        {
          id: u.id,
          email: u.email,
          name: u.name,
          avatar_url: u.avatar_url,
          department: u.department,
          position: u.position,
        },
      ]);
    }

    if (q.startsWith('INSERT INTO users (email, name, password_hash, registered)')) {
      const [email, name, password_hash] = params;
      let u = state.users.find((x) => x.email === email);
      if (u) {
        Object.assign(u, { name, password_hash, registered: true, must_change_password: false });
      } else {
        u = {
          id: state.nextUserId++,
          email,
          name,
          password_hash,
          avatar_url: null,
          must_change_password: false,
          registered: true,
          is_online: false,
          presence_status: 'available',
          status_text: null,
          work_start: '09:00',
          work_end: '18:00',
          work_days: [1, 2, 3, 4, 5],
          auto_schedule: true,
          logged_out: false,
          auto_leave_active: false,
          chat_folders: null,
          last_seen: new Date(),
          birth_date: null,
          department: null,
          position: null,
          about: null,
          created_at: new Date(),
        };
        state.users.push(u);
        state.room_members.push({
          room_id: 1,
          user_id: u.id,
          last_read_message_id: 0,
          my_pinned_message_id: null,
          is_pinned: false,
          pinned_at: null,
          joined_at: new Date(),
        });
        state.task_board_members.push({ board_id: 1, user_id: u.id });
      }
      return res([{ id: u.id, email: u.email, name: u.name, avatar_url: u.avatar_url }]);
    }

    if (q.startsWith('SELECT id, email, name, avatar_url, password_hash, must_change_password, registered FROM users WHERE email = $1')) {
      const u = state.users.find((x) => x.email === params[0]);
      return res(
        u
          ? [
              {
                id: u.id,
                email: u.email,
                name: u.name,
                avatar_url: u.avatar_url,
                password_hash: u.password_hash,
                must_change_password: u.must_change_password,
                registered: u.registered,
              },
            ]
          : []
      );
    }

    if (q === 'SELECT id FROM users WHERE email = $1 AND registered = TRUE') {
      const u = state.users.find((x) => x.email === params[0] && x.registered);
      return res(u ? [{ id: u.id }] : []);
    }

    if (q === 'UPDATE users SET password_hash = $1, must_change_password = TRUE WHERE id = $2') {
      const u = findUser(params[1]);
      if (u) {
        u.password_hash = params[0];
        u.must_change_password = true;
      }
      return res([]);
    }

    if (q === 'UPDATE users SET password_hash = $1, must_change_password = FALSE WHERE id = $2') {
      const u = findUser(params[1]);
      if (u) {
        u.password_hash = params[0];
        u.must_change_password = false;
      }
      return res([]);
    }

    if (q === 'UPDATE users SET must_change_password = FALSE WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) u.must_change_password = false;
      return res([]);
    }

    if (q.startsWith('SELECT id, email, name, avatar_url, department, position') && q.includes('FROM users WHERE id = $1')) {
      const u = findUser(params[0]);
      return res(
        u
          ? [
              {
                id: u.id,
                email: u.email,
                name: u.name,
                avatar_url: u.avatar_url,
                department: u.department,
                position: u.position,
                about: u.about,
                presence_status: u.presence_status,
                status_text: u.status_text,
                work_start: u.work_start || '09:00',
                work_end: u.work_end || '18:00',
                work_days: Array.isArray(u.work_days) ? u.work_days : [1, 2, 3, 4, 5],
                auto_schedule: u.auto_schedule !== false,
                logged_out: Boolean(u.logged_out),
                auto_leave_active: Boolean(u.auto_leave_active),
                chat_folders: u.chat_folders || null,
              },
            ]
          : []
      );
    }

    if (q.startsWith('SELECT id, email, name, avatar_url, department, position') && q.includes('FROM users WHERE registered = TRUE')) {
      return res(
        state.users
          .filter((u) => u.registered)
          .map((u) => ({
            id: u.id,
            email: u.email,
            name: u.name,
            avatar_url: u.avatar_url,
            department: u.department,
            position: u.position,
            about: u.about,
            presence_status: u.presence_status,
            status_text: u.status_text,
            work_start: u.work_start || '09:00',
            work_end: u.work_end || '18:00',
            work_days: Array.isArray(u.work_days) ? u.work_days : [1, 2, 3, 4, 5],
            auto_schedule: u.auto_schedule !== false,
            logged_out: Boolean(u.logged_out),
            auto_leave_active: Boolean(u.auto_leave_active),
          }))
      );
    }

    if (q.startsWith('UPDATE users SET name = $1, department = $2, position = $3, about = $4, presence_status = $5, status_text = $6')) {
      const u = findUser(params[10] !== undefined ? params[10] : params[6]);
      if (!u) return res([]);
      u.name = params[0];
      u.department = params[1];
      u.position = params[2];
      u.about = params[3];
      u.presence_status = params[4];
      u.status_text = params[5];
      if (params[6] !== undefined && params[10] !== undefined) {
        u.work_start = params[6];
        u.work_end = params[7];
        try {
          u.work_days = typeof params[8] === 'string' ? JSON.parse(params[8]) : params[8];
        } catch (e) {}
        u.auto_schedule = Boolean(params[9]);
      }
      return res([
        {
          id: u.id,
          email: u.email,
          name: u.name,
          avatar_url: u.avatar_url,
          department: u.department,
          position: u.position,
          about: u.about,
          presence_status: u.presence_status,
          status_text: u.status_text,
          work_start: u.work_start || '09:00',
          work_end: u.work_end || '18:00',
          work_days: Array.isArray(u.work_days) ? u.work_days : [1, 2, 3, 4, 5],
          auto_schedule: u.auto_schedule !== false,
          auto_leave_active: Boolean(u.auto_leave_active),
          chat_folders: u.chat_folders || null,
        },
      ]);
    }

    if (q === 'UPDATE users SET presence_status = $1, status_text = $2, auto_leave_active = $3 WHERE id = $4') {
      const u = findUser(params[3]);
      if (u) {
        u.presence_status = params[0];
        u.status_text = params[1];
        u.auto_leave_active = Boolean(params[2]);
      }
      return res([]);
    }

    if (q === 'UPDATE users SET presence_status = $1, status_text = $2 WHERE id = $3') {
      const u = findUser(params[2]);
      if (u) {
        u.presence_status = params[0];
        u.status_text = params[1];
      }
      return res([]);
    }

    if (q === 'UPDATE users SET avatar_url = $1 WHERE id = $2') {
      const u = findUser(params[1]);
      if (u) u.avatar_url = params[0];
      return res([]);
    }

    if (q === 'SELECT chat_folders FROM users WHERE id = $1') {
      const u = findUser(params[0]);
      return res(u ? [{ chat_folders: u.chat_folders || null }] : []);
    }

    if (q.startsWith('UPDATE users SET chat_folders = $1')) {
      const u = findUser(params[1]);
      if (u) {
        try {
          u.chat_folders = typeof params[0] === 'string' ? JSON.parse(params[0]) : params[0];
        } catch (e) {}
      }
      return res([]);
    }

    if (q === "UPDATE users SET presence_status = 'available', status_text = NULL WHERE presence_status = 'on_call'") {
      state.users.forEach((u) => {
        if (u.presence_status === 'on_call') {
          u.presence_status = 'available';
          u.status_text = null;
        }
      });
      return res([]);
    }

    if (q === 'UPDATE users SET is_online = FALSE') {
      state.users.forEach((u) => {
        u.is_online = false;
      });
      return res([]);
    }

    if (q === 'UPDATE users SET logged_out = FALSE WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) u.logged_out = false;
      return res([]);
    }

    if (q === 'UPDATE users SET is_online = TRUE, logged_out = FALSE WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) {
        u.is_online = true;
        u.logged_out = false;
      }
      return res([]);
    }

    if (q === 'UPDATE users SET is_online = TRUE WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) u.is_online = true;
      return res([]);
    }

    if (q === 'UPDATE users SET logged_out = TRUE, is_online = FALSE, last_seen = NOW() WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) {
        u.logged_out = true;
        u.is_online = false;
        u.last_seen = new Date();
      }
      return res([]);
    }

    if (q === 'UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1') {
      const u = findUser(params[0]);
      if (u) {
        u.is_online = false;
        u.last_seen = new Date();
      }
      return res([]);
    }

    if (q.startsWith('SELECT id, name, email, is_online, last_seen, avatar_url, department, position') && q.includes('(id = $1) AS is_me FROM users')) {
      const myId = Number(params[0]);
      const rows = state.users
        .filter((u) => u.registered)
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          is_online: u.is_online,
          last_seen: u.last_seen,
          avatar_url: u.avatar_url,
          department: u.department,
          position: u.position,
          about: u.about,
          presence_status: u.presence_status || 'available',
          status_text: u.status_text || null,
          work_start: u.work_start || '09:00',
          work_end: u.work_end || '18:00',
          work_days: Array.isArray(u.work_days) ? u.work_days : [1, 2, 3, 4, 5],
          auto_schedule: u.auto_schedule !== false,
          is_me: u.id === myId,
        }));
      return res(rows);
    }

    if (q === 'SELECT name FROM users WHERE id = $1') {
      const u = findUser(params[0]);
      return res(u ? [{ name: u.name }] : []);
    }

    if (q === 'SELECT id FROM users WHERE id = ANY($1::int[]) AND registered = TRUE') {
      const ids = (params[0] || []).map(Number);
      const rows = state.users.filter((u) => u.registered && ids.includes(u.id)).map((u) => ({ id: u.id }));
      return res(rows);
    }

    // --- LOGIN CODES ---
    if (q.startsWith('SELECT 1 FROM login_codes WHERE email = $1 AND created_at > NOW()')) {
      const cutoff = Date.now() - 60 * 1000;
      const found = state.login_codes.some((c) => c.email === params[0] && c.created_at.getTime() > cutoff);
      return res(found ? [{ '?column?': 1 }] : []);
    }

    if (q.startsWith('INSERT INTO login_codes (email, code, expires_at)')) {
      state.login_codes.push({
        id: state.nextCodeId++,
        email: params[0],
        code: params[1],
        expires_at: new Date(Date.now() + 10 * 60 * 1000),
        used: false,
        created_at: new Date(),
      });
      return res([]);
    }

    if (q.startsWith('SELECT id FROM login_codes WHERE email = $1 AND code = $2')) {
      const nowMs = Date.now();
      const matches = state.login_codes
        .filter((c) => c.email === params[0] && c.code === params[1] && !c.used && c.expires_at.getTime() > nowMs)
        .sort((a, b) => b.id - a.id);
      return res(matches.length ? [{ id: matches[0].id }] : []);
    }

    if (q === 'UPDATE login_codes SET used = TRUE WHERE id = $1') {
      const c = state.login_codes.find((x) => x.id === Number(params[0]));
      if (c) c.used = true;
      return res([]);
    }

    // --- ROOMS & MEMBERS ---
    if (q === 'SELECT room_id FROM room_members WHERE user_id = $1') {
      const userId = Number(params[0]);
      return res(state.room_members.filter((m) => m.user_id === userId).map((m) => ({ room_id: m.room_id })));
    }

    if (q === 'SELECT user_id FROM room_members WHERE room_id = $1') {
      const roomId = Number(params[0]);
      return res(state.room_members.filter((m) => m.room_id === roomId).map((m) => ({ user_id: m.user_id })));
    }

    if (q === 'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2') {
      const found = state.room_members.some(
        (m) => m.room_id === Number(params[0]) && m.user_id === Number(params[1])
      );
      return res(found ? [{ '?column?': 1 }] : []);
    }

    if (q.startsWith('SELECT u.id, u.name, u.email, u.avatar_url, u.department, u.position, u.is_online')) {
      const roomId = Number(params[0]);
      const memberIds = state.room_members.filter((m) => m.room_id === roomId).map((m) => m.user_id);
      const rows = state.users
        .filter((u) => memberIds.includes(u.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          avatar_url: u.avatar_url,
          department: u.department,
          position: u.position,
          is_online: u.is_online,
          last_seen: u.last_seen,
          presence_status: u.presence_status || 'available',
          status_text: u.status_text || null,
        }));
      return res(rows);
    }

    if (q === 'SELECT type FROM rooms WHERE id = $1') {
      const r = state.rooms.find((x) => x.id === Number(params[0]));
      return res(r ? [{ type: r.type }] : []);
    }

    if (q === 'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING') {
      const roomId = Number(params[0]);
      const userId = Number(params[1]);
      if (!state.room_members.some((m) => m.room_id === roomId && m.user_id === userId)) {
        state.room_members.push({
          room_id: roomId,
          user_id: userId,
          last_read_message_id: 0,
          my_pinned_message_id: null,
          joined_at: new Date(),
        });
      }
      return res([]);
    }

    if (q.startsWith('SELECT r.id, r.type, CASE WHEN r.type = \'direct\'')) {
      const userId = Number(params[0]);
      const myMemberships = state.room_members.filter((m) => m.user_id === userId);
      const rows = myMemberships
        .map((me) => {
          const r = state.rooms.find((x) => x.id === me.room_id);
          if (!r) return null;
          let name = r.name;
          let other_user_id = null;
          if (r.type === 'direct') {
            const other = state.room_members.find((m) => m.room_id === r.id && m.user_id !== userId);
            other_user_id = other ? other.user_id : null;
            const u = other ? findUser(other.user_id) : null;
            name = u ? u.name : null;
          }
          const pinnedMsg = r.pinned_message_id ? findMsg(r.pinned_message_id) : null;
          const pinnedAuthor = pinnedMsg ? findUser(pinnedMsg.user_id) : null;
          const myPinnedMsg = me.my_pinned_message_id ? findMsg(me.my_pinned_message_id) : null;
          const myPinnedActive = myPinnedMsg && !myPinnedMsg.deleted_at ? myPinnedMsg : null;
          const myPinnedAuthor = myPinnedMsg ? findUser(myPinnedMsg.user_id) : null;

          const unread = state.messages.filter(
            (msg) =>
              msg.room_id === r.id &&
              msg.id > me.last_read_message_id &&
              !msg.deleted_at &&
              (!msg.thread_root_id || msg.also_in_room) &&
              msg.user_id !== userId
          ).length;

          const roomMsgs = state.messages.filter(
            (msg) => msg.room_id === r.id && !msg.deleted_at && (!msg.thread_root_id || msg.also_in_room)
          );
          const lastMsg = roomMsgs.length ? roomMsgs[roomMsgs.length - 1] : null;
          const lastMsgAuthor = lastMsg ? findUser(lastMsg.user_id) : null;
          const lastAt = roomMsgs.length
            ? Math.max(...roomMsgs.map((msg) => new Date(msg.created_at).getTime()))
            : null;
          const memberCount = state.room_members.filter((m) => m.room_id === r.id).length;

          return {
            id: r.id,
            type: r.type,
            name,
            other_user_id,
            member_count: memberCount,
            pinned_message_id: r.pinned_message_id,
            my_pinned_message_id: me.my_pinned_message_id,
            is_pinned: Boolean(me.is_pinned),
            pinned_at: me.pinned_at || null,
            my_pinned_text: myPinnedActive
              ? myPinnedActive.text || myPinnedActive.file_name || 'Вложение'
              : null,
            my_pinned_author: myPinnedAuthor ? myPinnedAuthor.name : null,
            pinned_text: pinnedMsg ? pinnedMsg.text || pinnedMsg.file_name || 'Вложение' : null,
            pinned_author: pinnedAuthor ? pinnedAuthor.name : null,
            last_message_text: lastMsg ? lastMsg.text || lastMsg.file_name || 'Вложение' : null,
            last_message_author: lastMsgAuthor ? lastMsgAuthor.name : null,
            last_message_at: lastMsg ? lastMsg.created_at : null,
            unread,
            _pinnedAt: me.is_pinned ? new Date(me.pinned_at || 0).getTime() : -1,
            _lastAt: lastAt,
            _createdAt: new Date(r.created_at).getTime(),
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          if (a.is_pinned && b.is_pinned && a._pinnedAt !== b._pinnedAt) return b._pinnedAt - a._pinnedAt;
          if (a._lastAt !== null && b._lastAt !== null) return b._lastAt - a._lastAt;
          if (a._lastAt !== null) return -1;
          if (b._lastAt !== null) return 1;
          return b._createdAt - a._createdAt;
        })
        .map(({ _lastAt, _createdAt, _pinnedAt, ...clean }) => clean);

      return res(rows);
    }

    if (q.startsWith("SELECT r.id FROM rooms r JOIN room_members a ON a.room_id = r.id AND a.user_id = $1 JOIN room_members b")) {
      const [u1, u2] = params.map(Number);
      const found = state.rooms.find(
        (r) =>
          r.type === 'direct' &&
          state.room_members.some((m) => m.room_id === r.id && m.user_id === u1) &&
          state.room_members.some((m) => m.room_id === r.id && m.user_id === u2)
      );
      return res(found ? [{ id: found.id }] : []);
    }

    if (q === "INSERT INTO rooms (type) VALUES ('direct') RETURNING id") {
      const room = {
        id: state.nextRoomId++,
        name: null,
        type: 'direct',
        pinned_message_id: null,
        created_at: new Date(),
      };
      state.rooms.push(room);
      return res([{ id: room.id }]);
    }

    if (q === "INSERT INTO rooms (name, type) VALUES ($1, 'group') RETURNING id") {
      const room = {
        id: state.nextRoomId++,
        name: params[0],
        type: 'group',
        pinned_message_id: null,
        created_at: new Date(),
      };
      state.rooms.push(room);
      return res([{ id: room.id }]);
    }

    if (q === 'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2), ($1, $3)') {
      const [roomId, u1, u2] = params.map(Number);
      state.room_members.push(
        { room_id: roomId, user_id: u1, last_read_message_id: 0, my_pinned_message_id: null, joined_at: new Date() },
        { room_id: roomId, user_id: u2, last_read_message_id: 0, my_pinned_message_id: null, joined_at: new Date() }
      );
      return res([]);
    }

    if (q === 'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)') {
      const [roomId, uId] = params.map(Number);
      state.room_members.push({
        room_id: roomId,
        user_id: uId,
        last_read_message_id: 0,
        my_pinned_message_id: null,
        joined_at: new Date(),
      });
      return res([]);
    }

    if (q.startsWith('UPDATE room_members SET last_read_message_id =')) {
      const roomId = Number(params[0]);
      const userId = Number(params[1]);
      const maxId = state.messages
        .filter((m) => m.room_id === roomId)
        .reduce((acc, m) => Math.max(acc, m.id), 0);
      const rm = state.room_members.find((m) => m.room_id === roomId && m.user_id === userId);
      if (rm) rm.last_read_message_id = maxId;
      return res([]);
    }

    if (q === 'UPDATE room_members SET my_pinned_message_id = $1 WHERE room_id = $2 AND user_id = $3') {
      const rm = state.room_members.find(
        (m) => m.room_id === Number(params[1]) && m.user_id === Number(params[2])
      );
      if (!rm) return res([]);
      rm.my_pinned_message_id = params[0] ? Number(params[0]) : null;
      return res([rm]);
    }

    if (q.startsWith('UPDATE room_members SET is_pinned = $1, pinned_at =')) {
      const rm = state.room_members.find(
        (m) => m.room_id === Number(params[1]) && m.user_id === Number(params[2])
      );
      if (!rm) return res([]);
      rm.is_pinned = Boolean(params[0]);
      rm.pinned_at = rm.is_pinned ? new Date() : null;
      return res([{ is_pinned: rm.is_pinned, pinned_at: rm.pinned_at }]);
    }

    // --- MESSAGES & THREADS & SEARCH & FILES & REACTIONS ---
    if (q.startsWith('SELECT m.id, m.room_id, m.user_id, u.name AS user_name') && q.includes('WHERE m.room_id = $1 AND m.deleted_at IS NULL')) {
      const roomId = Number(params[0]);
      const reqUserId = Number(params[1] || 0);
      const rows = state.messages
        .filter((m) => m.room_id === roomId && !m.deleted_at && (!m.thread_root_id || m.also_in_room))
        .sort((a, b) => b.id - a.id)
        .slice(0, 100)
        .map((m) => {
          const u = findUser(m.user_id);
          const is_read = state.room_members.some(
            (rm) => rm.room_id === m.room_id && rm.user_id !== m.user_id && rm.last_read_message_id >= m.id
          );
          const replyMsg = m.reply_to_id ? findMsg(m.reply_to_id) : null;
          const replyAuthor = replyMsg ? findUser(replyMsg.user_id) : null;
          const threadRoot = m.thread_root_id ? findMsg(m.thread_root_id) : null;
          const summary = getThreadSummary(m.id);
          return {
            id: m.id,
            room_id: m.room_id,
            user_id: m.user_id,
            user_name: u ? u.name : 'Сотрудник',
            user_avatar: u ? u.avatar_url : null,
            user_position: u ? u.position : null,
            text: m.text,
            image_url: m.image_url,
            file_url: m.file_url,
            file_name: m.file_name,
            created_at: m.created_at,
            edited_at: m.edited_at,
            forwarded_from: m.forwarded_from,
            reply_to_id: m.reply_to_id,
            thread_root_id: m.thread_root_id || null,
            also_in_room: Boolean(m.also_in_room),
            thread_root_preview: threadRoot ? threadRoot.text || threadRoot.file_name || 'Вложение' : null,
            thread_count: summary.thread_count,
            thread_last_at: summary.thread_last_at,
            thread_participants: summary.thread_participants,
            poll_id: m.poll_id,
            approval_id: m.approval_id || null,
            is_read,
            reply_text: replyMsg ? replyMsg.text || replyMsg.file_name || 'Вложение' : null,
            reply_author: replyAuthor ? replyAuthor.name : null,
            reactions: getMessageReactions(m.id, reqUserId),
          };
        });
      return res(rows);
    }

    if (q === 'SELECT id, room_id, thread_root_id FROM messages WHERE id = $1 AND deleted_at IS NULL') {
      const m = state.messages.find((x) => x.id === Number(params[0]) && !x.deleted_at);
      return res(m ? [{ id: m.id, room_id: m.room_id, thread_root_id: m.thread_root_id || null }] : []);
    }

    if (q.startsWith('SELECT m.id, m.room_id, m.user_id, u.name AS user_name') && q.includes('WHERE m.id = $1 AND m.deleted_at IS NULL')) {
      const m = state.messages.find((x) => x.id === Number(params[0]) && !x.deleted_at);
      if (!m) return res([]);
      const u = findUser(m.user_id);
      return res([{
        id: m.id,
        room_id: m.room_id,
        user_id: m.user_id,
        user_name: u ? u.name : 'Сотрудник',
        user_avatar: u ? u.avatar_url : null,
        user_position: u ? u.position : null,
        text: m.text,
        image_url: m.image_url,
        file_url: m.file_url,
        file_name: m.file_name,
        created_at: m.created_at,
        edited_at: m.edited_at,
        forwarded_from: m.forwarded_from,
        poll_id: m.poll_id,
      }]);
    }

    if (q.startsWith('SELECT m.id, m.room_id, m.user_id, u.name AS user_name') && q.includes('WHERE m.thread_root_id = $1 AND m.deleted_at IS NULL')) {
      const rootId = Number(params[0]);
      const reqUserId = Number(params[1] || 0);
      const rows = state.messages
        .filter((m) => m.thread_root_id === rootId && !m.deleted_at)
        .sort((a, b) => a.id - b.id)
        .map((m) => {
          const u = findUser(m.user_id);
          return {
            id: m.id,
            room_id: m.room_id,
            user_id: m.user_id,
            user_name: u ? u.name : 'Сотрудник',
            user_avatar: u ? u.avatar_url : null,
            user_position: u ? u.position : null,
            text: m.text,
            image_url: m.image_url,
            file_url: m.file_url,
            file_name: m.file_name,
            created_at: m.created_at,
            edited_at: m.edited_at,
            thread_root_id: m.thread_root_id,
            also_in_room: Boolean(m.also_in_room),
            reactions: getMessageReactions(m.id, reqUserId),
          };
        });
      return res(rows);
    }

    if (q.startsWith('SELECT id, room_id, thread_root_id, COALESCE(text')) {
      const m = state.messages.find((x) => x.id === Number(params[0]) && x.room_id === Number(params[1]) && !x.deleted_at);
      if (!m) return res([]);
      return res([{
        id: m.id,
        room_id: m.room_id,
        thread_root_id: m.thread_root_id || null,
        preview: m.text || m.file_name || 'Вложение',
      }]);
    }

    if (q.startsWith('SELECT COALESCE(text, file_name') && q.includes('WHERE id = $1 AND room_id = $2')) {
      const m = state.messages.find((x) => x.id === Number(params[0]) && x.room_id === Number(params[1]));
      return res(m ? [{ preview: m.text || m.file_name || 'Вложение' }] : []);
    }

    if (q.startsWith('SELECT COUNT(*)::int AS thread_count, MAX(created_at) AS thread_last_at FROM messages')) {
      const summary = getThreadSummary(params[0]);
      return res([{ thread_count: summary.thread_count, thread_last_at: summary.thread_last_at }]);
    }

    if (q.startsWith('SELECT DISTINCT ON (u.id) u.id, u.name, u.avatar_url FROM messages m')) {
      const summary = getThreadSummary(params[0]);
      return res(summary.thread_participants);
    }

    if (q.startsWith('SELECT m.id, m.room_id, m.text, m.file_name, m.created_at, u.name AS user_name, r.type AS room_type')) {
      const userId = Number(params[0]);
      const term = String(params[1] || '').replace(/^%|%$/g, '').toLowerCase();
      const myRooms = new Set(state.room_members.filter((m) => m.user_id === userId).map((m) => m.room_id));
      const rows = state.messages
        .filter(
          (m) =>
            myRooms.has(m.room_id) &&
            !m.deleted_at &&
            ((m.text && m.text.toLowerCase().includes(term)) ||
              (m.file_name && m.file_name.toLowerCase().includes(term)))
        )
        .sort((a, b) => b.id - a.id)
        .slice(0, 30)
        .map((m) => {
          const r = state.rooms.find((x) => x.id === m.room_id);
          const u = findUser(m.user_id);
          let roomName = r ? r.name : 'Чат';
          if (r && r.type === 'direct') {
            const other = state.room_members.find((rm) => rm.room_id === r.id && rm.user_id !== userId);
            const ou = other ? findUser(other.user_id) : null;
            roomName = ou ? ou.name : 'Личный чат';
          }
          return {
            id: m.id,
            room_id: m.room_id,
            room_name: roomName,
            room_type: r ? r.type : 'group',
            user_name: u ? u.name : 'Сотрудник',
            text: m.text,
            file_name: m.file_name,
            created_at: m.created_at,
          };
        });
      return res(rows);
    }

    if (q.startsWith('SELECT m.id, m.image_url, m.file_url, m.file_name, m.created_at, u.name AS user_name FROM messages m')) {
      const roomId = Number(params[0]);
      const rows = state.messages
        .filter((m) => m.room_id === roomId && !m.deleted_at && (m.image_url || m.file_url))
        .sort((a, b) => b.id - a.id)
        .map((m) => {
          const u = findUser(m.user_id);
          return {
            id: m.id,
            image_url: m.image_url,
            file_url: m.file_url,
            file_name: m.file_name,
            created_at: m.created_at,
            user_name: u ? u.name : 'Сотрудник',
          };
        });
      return res(rows);
    }

    if (q.startsWith('INSERT INTO messages (room_id, user_id, text, image_url')) {
      const [roomId, userId, text, imageUrl, fileUrl, fileName, replyToId, forwardedFrom, threadRootId, alsoInRoom] = params;
      const validReply = replyToId
        ? state.messages.find((m) => m.id === Number(replyToId) && m.room_id === Number(roomId))
        : null;
      const msg = {
        id: state.nextMessageId++,
        room_id: Number(roomId),
        user_id: Number(userId),
        text,
        image_url: imageUrl,
        file_url: fileUrl,
        file_name: fileName,
        reply_to_id: validReply ? validReply.id : null,
        thread_root_id: threadRootId ? Number(threadRootId) : null,
        also_in_room: Boolean(alsoInRoom),
        edited_at: null,
        deleted_at: null,
        forwarded_from: forwardedFrom,
        poll_id: null,
        created_at: new Date(),
      };
      state.messages.push(msg);
      return res([{ id: msg.id, created_at: msg.created_at }]);
    }

    if (q.startsWith('INSERT INTO messages (room_id, user_id, text, poll_id)')) {
      const [roomId, userId, text, pollId] = params;
      const msg = {
        id: state.nextMessageId++,
        room_id: Number(roomId),
        user_id: Number(userId),
        text,
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: Number(pollId),
        created_at: new Date(),
      };
      state.messages.push(msg);
      return res([{ id: msg.id, created_at: msg.created_at }]);
    }

    if (q.startsWith('SELECT m.room_id FROM messages m JOIN room_members rm ON rm.room_id = m.room_id WHERE m.id = $1 AND rm.user_id = $2 AND m.deleted_at IS NULL')) {
      const msg = findMsg(params[0]);
      if (!msg || msg.deleted_at) return res([]);
      const isMem = state.room_members.some((rm) => rm.room_id === msg.room_id && rm.user_id === Number(params[1]));
      return res(isMem ? [{ room_id: msg.room_id }] : []);
    }

    if (q === 'SELECT 1 FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3') {
      const exists = state.message_reactions.some(
        (r) => r.message_id === Number(params[0]) && r.user_id === Number(params[1]) && r.emoji === params[2]
      );
      return res(exists ? [{ '?column?': 1 }] : []);
    }

    if (q === 'DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3') {
      state.message_reactions = state.message_reactions.filter(
        (r) => !(r.message_id === Number(params[0]) && r.user_id === Number(params[1]) && r.emoji === params[2])
      );
      return res([]);
    }

    if (q === 'INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING') {
      const msgId = Number(params[0]);
      const userId = Number(params[1]);
      const emoji = params[2];
      if (!state.message_reactions.some((r) => r.message_id === msgId && r.user_id === userId && r.emoji === emoji)) {
        state.message_reactions.push({ message_id: msgId, user_id: userId, emoji, created_at: new Date() });
      }
      return res([]);
    }

    if (q.startsWith('SELECT r.emoji, r.user_id, u.name FROM message_reactions r JOIN users u')) {
      const msgId = Number(params[0]);
      const rows = state.message_reactions
        .filter((r) => r.message_id === msgId)
        .map((r) => {
          const u = findUser(r.user_id);
          return { emoji: r.emoji, user_id: r.user_id, name: u ? u.name : 'Сотрудник' };
        });
      return res(rows);
    }

    if (q.startsWith('SELECT m.id, m.text, m.file_name, u.name FROM messages m JOIN users u')) {
      const m = state.messages.find((x) => x.id === Number(params[0]) && x.room_id === Number(params[1]));
      if (!m) return res([]);
      const u = findUser(m.user_id);
      return res([{ id: m.id, text: m.text, file_name: m.file_name, name: u ? u.name : 'Сотрудник' }]);
    }

    if (q.startsWith('SELECT m.text, m.image_url, m.file_name, u.name FROM messages m JOIN users u')) {
      const m = state.messages.find(
        (x) => x.id === Number(params[0]) && x.room_id === Number(params[1]) && !x.deleted_at
      );
      if (!m) return res([]);
      const u = findUser(m.user_id);
      return res([
        { text: m.text, image_url: m.image_url, file_name: m.file_name, name: u ? u.name : 'Сотрудник' },
      ]);
    }

    if (q.startsWith("SELECT COALESCE(m.text, m.file_name, 'Вложение') AS text, u.name FROM messages m")) {
      const m = state.messages.find(
        (x) => x.id === Number(params[0]) && x.room_id === Number(params[1]) && !x.deleted_at
      );
      if (!m) return res([]);
      const u = findUser(m.user_id);
      return res([{ text: m.text || m.file_name || 'Вложение', name: u ? u.name : 'Сотрудник' }]);
    }

    if (q.startsWith('UPDATE messages SET text = $1, edited_at = NOW()')) {
      const [text, id, userId] = params;
      const m = state.messages.find(
        (x) => x.id === Number(id) && x.user_id === Number(userId) && !x.deleted_at
      );
      if (!m) return res([]);
      m.text = text;
      m.edited_at = new Date();
      return res([{ room_id: m.room_id, edited_at: m.edited_at }]);
    }

    if (q.startsWith('UPDATE messages SET deleted_at = NOW()')) {
      const ids = (params[0] || []).map(Number);
      const userId = Number(params[1]);
      const deleted = [];
      state.messages.forEach((m) => {
        if (ids.includes(m.id) && m.user_id === userId && !m.deleted_at) {
          m.deleted_at = new Date();
          deleted.push({ id: m.id, room_id: m.room_id });
        }
      });
      return res(deleted);
    }

    if (q.startsWith('UPDATE rooms SET pinned_message_id = NULL WHERE pinned_message_id = ANY')) {
      const ids = (params[0] || []).map(Number);
      const affected = [];
      state.rooms.forEach((r) => {
        if (r.pinned_message_id && ids.includes(r.pinned_message_id)) {
          r.pinned_message_id = null;
          affected.push({ id: r.id });
        }
      });
      return res(affected);
    }

    if (q === 'UPDATE rooms SET pinned_message_id = $1 WHERE id = $2') {
      const r = state.rooms.find((x) => x.id === Number(params[1]));
      if (r) r.pinned_message_id = params[0] ? Number(params[0]) : null;
      return res([]);
    }

    // --- MEETINGS ---
    if (q.startsWith('SELECT m.id, m.topic, m.description')) {
      if (q.includes('WHERE m.id = $1')) {
        const m = state.meetings.find((x) => x.id === Number(params[0]));
        return res(m ? [formatMeeting(m)] : []);
      }
      const userId = Number(params[0]);
      const rows = state.meetings
        .filter(
          (m) =>
            m.organizer_id === userId ||
            state.meeting_guests.some((g) => g.meeting_id === m.id && g.user_id === userId)
        )
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
        .map(formatMeeting);
      return res(rows);
    }

    if (q.startsWith('SELECT DISTINCT u.name FROM users u WHERE u.id = ANY')) {
      const userIds = (params[0] || []).map(Number);
      const startMs = new Date(params[1]).getTime();
      const endMs = startMs + Number(params[2]) * 60 * 1000;
      const busyUsers = [];
      for (const uid of userIds) {
        const conflict = state.meetings.some((m) => {
          if (m.status === 'cancelled') return false;
          const mStart = new Date(m.starts_at).getTime();
          const mEnd = mStart + m.duration_minutes * 60 * 1000;
          if (!(mStart < endMs && mEnd > startMs)) return false;
          if (m.organizer_id === uid) return true;
          return state.meeting_guests.some(
            (g) => g.meeting_id === m.id && g.user_id === uid && g.status === 'accepted'
          );
        });
        if (conflict) {
          const u = findUser(uid);
          if (u) busyUsers.push({ name: u.name });
        }
      }
      return res(busyUsers);
    }

    if (q.startsWith('INSERT INTO meetings (organizer_id, topic')) {
      const [organizer_id, topic, description, location, starts_at, duration_minutes] = params;
      const m = {
        id: state.nextMeetingId++,
        organizer_id: Number(organizer_id),
        topic,
        description,
        location,
        starts_at,
        duration_minutes: Number(duration_minutes),
        status: 'pending',
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.meetings.push(m);
      return res([{ id: m.id }]);
    }

    if (q.startsWith('INSERT INTO meeting_guests (meeting_id, user_id)')) {
      const meetingId = Number(params[0]);
      const guestIds = (params[1] || []).map(Number);
      guestIds.forEach((uid) => {
        state.meeting_guests.push({ meeting_id: meetingId, user_id: uid, status: 'pending' });
      });
      return res([]);
    }

    if (q === 'UPDATE meeting_guests SET status = $1 WHERE meeting_id = $2 AND user_id = $3') {
      const g = state.meeting_guests.find(
        (x) => x.meeting_id === Number(params[1]) && x.user_id === Number(params[2])
      );
      if (g) g.status = params[0];
      return res([]);
    }

    if (q === "UPDATE meeting_guests SET status = 'declined' WHERE meeting_id = $1 AND user_id = $2") {
      const g = state.meeting_guests.find(
        (x) => x.meeting_id === Number(params[0]) && x.user_id === Number(params[1])
      );
      if (g) g.status = 'declined';
      return res([]);
    }

    if (q === "UPDATE meetings SET status = 'cancelled', updated_at = NOW() WHERE id = $1") {
      const m = state.meetings.find((x) => x.id === Number(params[0]));
      if (m) {
        m.status = 'cancelled';
        m.updated_at = new Date();
      }
      return res([]);
    }

    // --- POLLS ---
    if (q.startsWith('SELECT p.id, p.room_id, p.created_by, p.question')) {
      const p = state.polls.find((x) => x.id === Number(params[0]));
      if (!p) return res([]);
      const author = findUser(p.created_by);
      return res([
        {
          id: p.id,
          room_id: p.room_id,
          created_by: p.created_by,
          question: p.question,
          multiple: p.multiple,
          anonymous: p.anonymous,
          closed: p.closed,
          author: author ? author.name : 'Сотрудник',
        },
      ]);
    }

    if (q.startsWith('SELECT o.id, o.text, COUNT(v.user_id)::int AS votes')) {
      const pollId = Number(params[0]);
      const userId = Number(params[1]);
      const opts = state.poll_options
        .filter((o) => o.poll_id === pollId)
        .sort((a, b) => a.position - b.position)
        .map((o) => {
          const votes = state.poll_votes.filter((v) => v.option_id === o.id);
          return {
            id: o.id,
            text: o.text,
            votes: votes.length,
            mine: votes.some((v) => v.user_id === userId),
          };
        });
      return res(opts);
    }

    if (q === 'SELECT COUNT(DISTINCT user_id)::int AS n FROM poll_votes WHERE poll_id = $1') {
      const pollId = Number(params[0]);
      const voters = new Set(state.poll_votes.filter((v) => v.poll_id === pollId).map((v) => v.user_id));
      return res([{ n: voters.size }]);
    }

    if (q.startsWith('SELECT v.option_id, u.name FROM poll_votes v JOIN users u')) {
      const pollId = Number(params[0]);
      const rows = state.poll_votes
        .filter((v) => v.poll_id === pollId)
        .sort((a, b) => a.created_at - b.created_at)
        .map((v) => {
          const u = findUser(v.user_id);
          return { option_id: v.option_id, name: u ? u.name : 'Сотрудник' };
        });
      return res(rows);
    }

    if (q === 'SELECT id FROM polls WHERE room_id = $1 ORDER BY id') {
      const roomId = Number(params[0]);
      return res(
        state.polls
          .filter((p) => p.room_id === roomId)
          .sort((a, b) => a.id - b.id)
          .map((p) => ({ id: p.id }))
      );
    }

    if (q.startsWith('INSERT INTO polls (room_id, created_by, question')) {
      const [room_id, created_by, question, multiple, anonymous] = params;
      const p = {
        id: state.nextPollId++,
        room_id: Number(room_id),
        created_by: Number(created_by),
        question,
        multiple: Boolean(multiple),
        anonymous: Boolean(anonymous),
        closed: false,
        created_at: new Date(),
      };
      state.polls.push(p);
      return res([{ id: p.id }]);
    }

    if (q === 'INSERT INTO poll_options (poll_id, text, position) VALUES ($1, $2, $3)') {
      state.poll_options.push({
        id: state.nextOptionId++,
        poll_id: Number(params[0]),
        text: params[1],
        position: Number(params[2]),
      });
      return res([]);
    }

    if (q === 'SELECT room_id, multiple, closed FROM polls WHERE id = $1') {
      const p = state.polls.find((x) => x.id === Number(params[0]));
      return res(p ? [{ room_id: p.room_id, multiple: p.multiple, closed: p.closed }] : []);
    }

    if (q === 'SELECT id FROM poll_options WHERE poll_id = $1 AND id = ANY($2::int[])') {
      const pollId = Number(params[0]);
      const ids = (params[1] || []).map(Number);
      return res(
        state.poll_options
          .filter((o) => o.poll_id === pollId && ids.includes(o.id))
          .map((o) => ({ id: o.id }))
      );
    }

    if (q === 'DELETE FROM poll_votes WHERE poll_id = $1 AND user_id = $2') {
      const pollId = Number(params[0]);
      const userId = Number(params[1]);
      state.poll_votes = state.poll_votes.filter((v) => !(v.poll_id === pollId && v.user_id === userId));
      return res([]);
    }

    if (q === 'INSERT INTO poll_votes (poll_id, option_id, user_id) VALUES ($1, $2, $3)') {
      state.poll_votes.push({
        poll_id: Number(params[0]),
        option_id: Number(params[1]),
        user_id: Number(params[2]),
        created_at: new Date(),
      });
      return res([]);
    }

    if (q === 'UPDATE polls SET closed = TRUE WHERE id = $1 AND created_by = $2 RETURNING room_id') {
      const p = state.polls.find((x) => x.id === Number(params[0]) && x.created_by === Number(params[1]));
      if (!p) return res([]);
      p.closed = true;
      return res([{ room_id: p.room_id }]);
    }

    // --- TASK BOARDS & TASKS ---
    if (q.startsWith('SELECT b.id, b.name, b.description, b.scope, b.owner_id, b.metrics_config')) {
      const userId = Number(params[0]);
      const rows = state.task_boards
        .filter((b) => {
          if (b.owner_id === userId) return true;
          if (b.scope === 'team') {
            return state.task_board_members.some((m) => m.board_id === b.id && m.user_id === userId);
          }
          return false;
        })
        .sort((a, b) => {
          if (a.scope !== b.scope) return a.scope === 'team' ? -1 : 1;
          return a.id - b.id;
        })
        .map(formatBoard);
      return res(rows);
    }

    if (q.startsWith('INSERT INTO task_boards (name, description, scope, owner_id, metrics_config)')) {
      const [name, description, scope, owner_id, metricsJson] = params;
      let metrics_config = [];
      try {
        metrics_config = typeof metricsJson === 'string' ? JSON.parse(metricsJson) : (metricsJson || []);
      } catch (e) {}
      const b = {
        id: state.nextBoardId++,
        name,
        description,
        scope,
        owner_id: Number(owner_id),
        metrics_config,
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.task_boards.push(b);
      return res([b]);
    }

    if (q === 'INSERT INTO task_board_members (board_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING') {
      const boardId = Number(params[0]);
      const userId = Number(params[1]);
      if (!state.task_board_members.some((m) => m.board_id === boardId && m.user_id === userId)) {
        state.task_board_members.push({ board_id: boardId, user_id: userId });
      }
      return res([]);
    }

    if (q.startsWith('SELECT b.*, EXISTS (SELECT 1 FROM task_board_members')) {
      const boardId = Number(params[0]);
      const userId = Number(params[1]);
      const b = state.task_boards.find((x) => x.id === boardId);
      if (!b) return res([]);
      const is_member = state.task_board_members.some((m) => m.board_id === boardId && m.user_id === userId);
      return res([{ ...b, is_member }]);
    }

    if (q.startsWith('UPDATE task_boards SET name = $1, description = $2, scope = $3, metrics_config = $4')) {
      const b = state.task_boards.find((x) => x.id === Number(params[4]));
      if (!b) return res([]);
      let metrics_config = [];
      try {
        metrics_config = typeof params[3] === 'string' ? JSON.parse(params[3]) : (params[3] || []);
      } catch (e) {}
      b.name = params[0];
      b.description = params[1];
      b.scope = params[2];
      b.metrics_config = metrics_config;
      b.updated_at = new Date();
      return res([b]);
    }

    if (q === 'DELETE FROM task_board_members WHERE board_id = $1') {
      const boardId = Number(params[0]);
      state.task_board_members = state.task_board_members.filter((m) => m.board_id !== boardId);
      return res([]);
    }

    if (q === 'SELECT user_id FROM task_board_members WHERE board_id = $1') {
      const boardId = Number(params[0]);
      return res(state.task_board_members.filter((m) => m.board_id === boardId).map((m) => ({ user_id: m.user_id })));
    }

    if (q === 'DELETE FROM task_boards WHERE id = $1 AND owner_id = $2 RETURNING id') {
      const boardId = Number(params[0]);
      const ownerId = Number(params[1]);
      const idx = state.task_boards.findIndex((b) => b.id === boardId && b.owner_id === ownerId);
      if (idx === -1) return res([]);
      state.task_boards.splice(idx, 1);
      state.task_board_members = state.task_board_members.filter((m) => m.board_id !== boardId);
      state.tasks.forEach((t) => {
        if (Number(t.board_id) === boardId) t.board_id = null;
      });
      return res([{ id: boardId }]);
    }

    if (q.startsWith('SELECT t.*, c.name AS creator_name')) {
      const userId = Number(params[0]);
      const myRoomIds = new Set(state.room_members.filter((rm) => rm.user_id === userId).map((rm) => rm.room_id));
      const myBoardIds = new Set(
        state.task_boards
          .filter((b) => b.owner_id === userId || (b.scope === 'team' && state.task_board_members.some((m) => m.board_id === b.id && m.user_id === userId)))
          .map((b) => b.id)
      );
      const rows = state.tasks
        .filter((t) => t.creator_id === userId || t.assignee_id === userId || (t.room_id && myRoomIds.has(t.room_id)) || (t.board_id && myBoardIds.has(Number(t.board_id))))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map(formatTask);
      return res(rows);
    }

    if (q.startsWith('INSERT INTO tasks (title, description, status, priority')) {
      const [
        title,
        description,
        status,
        priority,
        room_id,
        board_id,
        source_message_id,
        creator_id,
        assignee_id,
        due_date,
        is_blocked,
        blocked_reason,
        blocked_by_task_id,
        color_tag,
        checklistJson,
      ] = params;
      let checklist = [];
      try {
        checklist = typeof checklistJson === 'string' ? JSON.parse(checklistJson) : (checklistJson || []);
      } catch (e) {}
      const t = {
        id: state.nextTaskId++,
        title,
        description,
        status: status || 'todo',
        priority: priority || 'normal',
        room_id: room_id ? Number(room_id) : null,
        board_id: board_id ? Number(board_id) : 1,
        source_message_id: source_message_id ? Number(source_message_id) : null,
        creator_id: Number(creator_id),
        assignee_id: assignee_id ? Number(assignee_id) : null,
        due_date: due_date || null,
        is_blocked: Boolean(is_blocked),
        blocked_reason: blocked_reason || null,
        blocked_by_task_id: blocked_by_task_id ? Number(blocked_by_task_id) : null,
        color_tag: color_tag || 'auto',
        checklist,
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.tasks.push(t);
      return res([formatTask(t)]);
    }

    if (q.startsWith('SELECT * FROM tasks WHERE id = $1')) {
      const t = state.tasks.find((x) => x.id === Number(params[0]));
      return res(t ? [formatTask(t)] : []);
    }

    if (q.startsWith('UPDATE tasks SET title = $1, description = $2')) {
      const t = state.tasks.find((x) => x.id === Number(params[13]));
      if (!t) return res([]);
      let checklist = [];
      try {
        checklist = typeof params[12] === 'string' ? JSON.parse(params[12]) : (params[12] || []);
      } catch (e) {}
      t.title = params[0];
      t.description = params[1];
      t.status = params[2];
      t.priority = params[3];
      t.assignee_id = params[4] ? Number(params[4]) : null;
      t.due_date = params[5] || null;
      t.room_id = params[6] ? Number(params[6]) : null;
      t.board_id = params[7] ? Number(params[7]) : 1;
      t.is_blocked = Boolean(params[8]);
      t.blocked_reason = params[9] || null;
      t.blocked_by_task_id = params[10] ? Number(params[10]) : null;
      t.color_tag = params[11] || 'auto';
      t.checklist = checklist;
      t.updated_at = new Date();
      return res([formatTask(t)]);
    }

    if (q === 'DELETE FROM tasks WHERE id = $1 AND creator_id = $2 RETURNING id') {
      const idx = state.tasks.findIndex((x) => x.id === Number(params[0]) && x.creator_id === Number(params[1]));
      if (idx === -1) return res([]);
      const [removed] = state.tasks.splice(idx, 1);
      return res([{ id: removed.id }]);
    }

    // --- APPROVALS ---
    if (q.startsWith('SELECT a.id, a.type, a.title, a.description') && q.includes('WHERE a.id = $2') && !q.includes('EXISTS')) {
      const a = state.approvals.find((x) => x.id === Number(params[1]));
      return res(a ? [formatApproval(a, params[0])] : []);
    }

    if (q.startsWith('SELECT a.id, a.type, a.title, a.description') && q.includes('WHERE a.id = $2')) {
      const userId = Number(params[0]);
      const id = Number(params[1]);
      const myRooms = new Set(state.room_members.filter((m) => m.user_id === userId).map((m) => m.room_id));
      const a = state.approvals.find(
        (x) => x.id === id && (x.requester_id === userId || x.approver_id === userId || (x.room_id && myRooms.has(x.room_id)))
      );
      return res(a ? [formatApproval(a, userId)] : []);
    }

    if (q.startsWith('SELECT a.id, a.type, a.title, a.description')) {
      const userId = Number(params[0]);
      const myRooms = new Set(state.room_members.filter((m) => m.user_id === userId).map((m) => m.room_id));
      const rows = state.approvals
        .filter((x) => x.requester_id === userId || x.approver_id === userId || (x.room_id && myRooms.has(x.room_id)))
        .sort((a, b) => b.id - a.id)
        .map((x) => formatApproval(x, userId));
      return res(rows);
    }

    if (q === 'SELECT id, name FROM users WHERE id = $1 AND registered = TRUE') {
      const u = state.users.find((x) => x.id === Number(params[0]) && x.registered);
      return res(u ? [{ id: u.id, name: u.name }] : []);
    }

    if (q.startsWith('INSERT INTO approvals (type, title, description')) {
      const [type, title, description, amount, date_from, date_to, requester_id, approver_id, room_id] = params;
      const a = {
        id: state.nextApprovalId++,
        type,
        title,
        description,
        amount,
        date_from,
        date_to,
        requester_id: Number(requester_id),
        approver_id: Number(approver_id),
        room_id: room_id ? Number(room_id) : null,
        status: 'pending',
        decision_comment: null,
        decided_at: null,
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.approvals.push(a);
      return res([{ id: a.id }]);
    }

    if (q.startsWith('INSERT INTO messages (room_id, user_id, text, approval_id)')) {
      const [roomId, userId, text, approvalId] = params;
      const msg = {
        id: state.nextMessageId++,
        room_id: Number(roomId),
        user_id: Number(userId),
        text,
        image_url: null,
        file_url: null,
        file_name: null,
        reply_to_id: null,
        thread_root_id: null,
        also_in_room: false,
        edited_at: null,
        deleted_at: null,
        forwarded_from: null,
        poll_id: null,
        approval_id: Number(approvalId),
        created_at: new Date(),
      };
      state.messages.push(msg);
      return res([{ id: msg.id, created_at: msg.created_at }]);
    }

    if (q.startsWith('SELECT id, type, date_from, date_to, requester_id, status FROM approvals WHERE requester_id = $1')) {
      const reqId = Number(params[0]);
      const rows = state.approvals.filter(
        (a) => a.requester_id === reqId && a.status === 'approved' && ['vacation', 'day_off', 'business_trip'].includes(a.type)
      );
      return res(rows);
    }

    if (q.startsWith("SELECT id, type, date_from, date_to, requester_id, status FROM approvals WHERE status = 'approved'")) {
      const rows = state.approvals.filter(
        (a) => a.status === 'approved' && ['vacation', 'day_off', 'business_trip'].includes(a.type)
      );
      return res(rows);
    }

    if (q.startsWith('SELECT id, type, title, date_from, date_to, requester_id, approver_id, room_id, status FROM approvals WHERE id = $1')) {
      const a = state.approvals.find((x) => x.id === Number(params[0]));
      return res(a ? [a] : []);
    }

    if (q.startsWith('UPDATE approvals SET status = $1, decision_comment = $2')) {
      const a = state.approvals.find((x) => x.id === Number(params[2]));
      if (a) {
        a.status = params[0];
        a.decision_comment = params[1] || null;
        a.decided_at = new Date();
        a.updated_at = new Date();
      }
      return res([]);
    }

    if (q === "UPDATE users SET presence_status = 'away', status_text = $1 WHERE id = $2") {
      const u = findUser(params[1]);
      if (u) {
        u.presence_status = 'away';
        u.status_text = params[0];
      }
      return res([]);
    }

    console.warn('[AI Studio Mock DB] Unhandled SQL query:', q);
    return res([]);
  }

  return {
    query,
    connect: async () => ({
      query,
      release: () => {},
    }),
    on: () => {},
  };
}

module.exports = { createMockPool };
