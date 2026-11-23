import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

// Ensure directory exists
const dbDir = path.dirname(config.dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new DatabaseSync(config.dbPath);

// Enable WAL mode and foreign keys for optimal performance and safety
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT,
      username TEXT,
      photo_url TEXT,
      pair_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pairs (
      id TEXT PRIMARY KEY,
      user1_id INTEGER NOT NULL,
      user2_id INTEGER,
      invite_code TEXT UNIQUE NOT NULL,
      days_together INTEGER DEFAULT 0,
      current_question_index INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS question_packs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      price_stars INTEGER DEFAULT 0,
      icon TEXT NOT NULL,
      category TEXT NOT NULL,
      badge TEXT,
      is_active BOOLEAN DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pack_id TEXT NOT NULL,
      question_text TEXT NOT NULL,
      order_num INTEGER NOT NULL,
      FOREIGN KEY(pack_id) REFERENCES question_packs(id)
    );

    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      pair_id TEXT NOT NULL,
      question_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      answer_text TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(pair_id) REFERENCES pairs(id),
      FOREIGN KEY(question_id) REFERENCES questions(id)
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      pair_id TEXT NOT NULL,
      item_type TEXT NOT NULL,
      item_id TEXT,
      stars_amount INTEGER NOT NULL,
      telegram_charge_id TEXT UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS custom_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pair_id TEXT NOT NULL,
      creator_user_id INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(pair_id) REFERENCES pairs(id)
    );
  `);

  seedDefaultData();
}

function seedDefaultData() {
  // Check if packs are already seeded
  const existingPacks = db.prepare('SELECT COUNT(*) as count FROM question_packs').get() as { count: number };
  if (existingPacks.count > 0) {
    return;
  }

  const insertPack = db.prepare(`
    INSERT INTO question_packs (id, title, description, price_stars, icon, category, badge, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertPack.run(
    'daily_free',
    'Вопрос дня',
    'Каждый вечер по одному искреннему вопросу, чтобы сблизиться и лучше узнать друг друга.',
    0,
    'Sparkles',
    'free',
    'Базовый'
  );

  insertPack.run(
    'spicy_18',
    '18+ и близость',
    '50 интимных вопросов о желаниях, личных границах и чувственности для максимального сближения.',
    75,
    'Flame',
    'premium',
    'Популярное'
  );

  insertPack.run(
    'future_money',
    'Планы и ценности',
    '40 глубоких тем: совместный бюджет, брак, распределение ролей, доверие и цели.',
    50,
    'Compass',
    'premium',
    'Глубокое'
  );

  insertPack.run(
    'distance',
    'Отношения на расстоянии',
    '35 вопросов для пар в разлуке или путешествиях, сохраняющих тёплую эмоциональную связь.',
    50,
    'Send',
    'premium',
    'В разлуке'
  );

  // Insert questions
  const insertQuestion = db.prepare(`
    INSERT INTO questions (pack_id, question_text, order_num)
    VALUES (?, ?, ?)
  `);

  const freeQuestions = [
    'Какой момент наших первых свиданий ты вспоминаешь с самой теплой улыбкой?',
    'Если бы мы могли прямо завтра сорваться в любую точку мира на 3 дня — куда бы мы поехали?',
    'Какая моя маленькая привычка тебя умиляет больше всего?',
    'За какой поступок или помощь за последний месяц ты больше всего мне благодарен(на)?',
    'Какой наш совместный день ты бы с радостью прожил(а) заново от рассвета до заката?',
    'Что в наших отношениях дает тебе максимальное чувство безопасности и покоя?',
    'Какой фильм, песня или сериал точнее всего передает наш общий вайб?',
    'Какое совместное блюдо, приготовленное дома, тебе запомнилось больше всего?',
    'Если бы о нашей паре написали книгу, как бы звучало название первой главы?',
    'Чему ты научился(лась) у меня за время наших отношений?',
    'В какой момент ты понял(а), что влюбился(лась) по-настоящему?',
    'Какой твой любимый ритуал или традиция, которая появилась только между нами?',
    'Какая черта моего характера для тебя самая удивительная или неожиданная?',
    'Если бы у нас было одно свободное воскресенье без телефонов и интернета, как бы мы его провели?',
    'Какое моё объятие или жест поддержки помог тебе в самую сложную минуту?',
    'Какую песню ты слушаешь и сразу думаешь обо мне?',
    'О чем ты думал(а), когда впервые увидел(а) меня вживую?',
    'Какая наша совместная шутка или мем смешит тебя до сих пор?',
    'Что в нас с тобой самое противоположное, но что делает нас идеальной командой?',
    'Какое самое приятное воспоминание из прошлой недели связано со мной?'
  ];

  freeQuestions.forEach((q, idx) => {
    insertQuestion.run('daily_free', q, idx + 1);
  });

  const spicyQuestions = [
    'Какое мое прикосновение в течение дня заводит тебя сильнее всего?',
    'Есть ли место вне спальни, где ты втайне давно мечтаешь заняться любовью?',
    'Какой эротический сон обо мне тебе запомнился ярче остальных?',
    'Какая деталь моей одежды или белья сводит тебя с ума быстрее всего?',
    'Что из того, что мы еще никогда не пробовали в постели, вызывает у тебя самый большой интерес?',
    'В какое время суток ты чаще всего испытываешь ко мне самое сильное влечение?',
    'Какой комплимент твоему телу от меня был для тебя самым желанным?',
    'Если бы мы могли сыграть в ролевую игру сегодня ночью, кем бы мы были?',
    'Что в нашем сексе заставляет тебя терять контроль над собой?',
    'Какое спонтанное проявление страсти между нами было самым незабываемым?',
    'Какая ласка или прикосновение к твоему телу действует на тебя безотказно?',
    'Что ты любишь слышать от меня шепотом на ухо перед сном или в процессе близости?',
    'Были ли моменты на публике, когда тебе нестерпимо хотелось остаться со мной наедине?',
    'Что делает меня в твоих глазах невероятно сексуальным(ой)?',
    'Какая часть моего тела притягивает твой взгляд чаще всего, когда я не замечаю?'
  ];

  spicyQuestions.forEach((q, idx) => {
    insertQuestion.run('spicy_18', q, idx + 1);
  });

  const futureQuestions = [
    'Как ты видишь наш идеальный совместный бюджет: общий, раздельный или смешанный?',
    'Какая самая главная совместная цель на ближайшие 2 года тебя зажигает?',
    'Какое правило или договоренность в отношениях для тебя самое священное?',
    'Как, по-твоему, мы должны мириться после разногласий: давать время остыть или обсуждать сразу?',
    'Каким ты представляешь наш дом или квартиру мечты через 5 лет?',
    'Что для тебя самое важное в понятии «верность» и где для тебя проходят её границы?',
    'Как бы ты хотел(а) распределять домашние обязанности, чтобы никто не чувствовал усталости?',
    'Какое значение для тебя имеют официальный брак и совместные праздники?',
    'О чем в наших отношениях нам иногда бывает трудно заговорить, но очень нужно?',
    'Что мы можем сделать уже в этом месяце, чтобы стать еще ближе и поддержать мечты друг друга?'
  ];

  futureQuestions.forEach((q, idx) => {
    insertQuestion.run('future_money', q, idx + 1);
  });

  const distanceQuestions = [
    'В какую минуту дня разлука со мной ощущается острее всего?',
    'Какая моя вещь или запах рядом с тобой напоминает обо мне больше всего?',
    'Что мы сделаем в первые 10 минут, как только встретимся на вокзале или в аэропорту?',
    'Какой наш совместный созвон или виртуальное свидание тебе запомнилось теплее всего?',
    'Что помогает тебе чувствовать меня рядом, даже когда между нами сотни километров?',
    'Какое фото или видео из нашей галереи ты открываешь чаще всего, когда скучаешь?',
    'Какую привычку или ритуал на расстоянии ты бы хотел(а) добавить в наши дни?',
    'О чем ты чаще всего мечтаешь перед сном, когда засыпаешь один(одна)?'
  ];

  distanceQuestions.forEach((q, idx) => {
    insertQuestion.run('distance', q, idx + 1);
  });

  console.log('✅ Database tables initialized and seed questions loaded successfully.');
}
