import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import {
  dailyQuestions,
  spicyQuestions,
  futureQuestions,
  psychologyQuestions,
  memoriesQuestions,
  funQuestions,
} from './questionsData.js';

// Ensure directory exists
const dbDir = path.dirname(config.dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new DatabaseSync(config.dbPath);

// Enable WAL mode, busy timeout, and foreign keys for optimal performance and safety
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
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
      notifications_enabled INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pairs (
      id TEXT PRIMARY KEY,
      user1_id INTEGER NOT NULL,
      user2_id INTEGER,
      invite_code TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'pending',
      relationship_start_date TEXT,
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
      reaction TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(pair_id) REFERENCES pairs(id),
      FOREIGN KEY(question_id) REFERENCES questions(id)
    );

    CREATE TABLE IF NOT EXISTS pack_spins (
      id TEXT PRIMARY KEY,
      pair_id TEXT NOT NULL,
      pack_id TEXT NOT NULL,
      demo_question_id INTEGER NOT NULL,
      spun_by_user_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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

    CREATE TABLE IF NOT EXISTS streak_recoveries (
      id TEXT PRIMARY KEY,
      pair_id TEXT NOT NULL,
      recovered_day TEXT NOT NULL,
      month_key TEXT NOT NULL,
      used_by_user_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Migrations for existing DBs
  try {
    db.exec(`ALTER TABLE pairs ADD COLUMN status TEXT DEFAULT 'accepted'`);
  } catch {}
  try {
    db.exec(`ALTER TABLE pairs ADD COLUMN relationship_start_date TEXT`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN notifications_enabled INTEGER DEFAULT 1`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE answers ADD COLUMN reaction TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE answers ADD COLUMN reaction_msg_id INTEGER`);
  } catch {}
  try {
    db.exec(`ALTER TABLE pack_spins ADD COLUMN spun_by_user_id INTEGER`);
  } catch {}
  try {
    db.exec(`ALTER TABLE answers ADD COLUMN rating INTEGER`);
  } catch {}
  try {
    db.exec(`ALTER TABLE custom_questions ADD COLUMN scheduled_for TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE pairs ADD COLUMN last_auto_reminder_at TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE pairs ADD COLUMN last_slot_reminder_key TEXT`);
  } catch {}

  seedDefaultData();
}

function seedDefaultData() {
  const existingQuestions = db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number };
  if (existingQuestions && existingQuestions.count >= 250) {
    return;
  }

  // Safely clean up and reseed full catalog
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.exec('DELETE FROM answers;');
    db.exec('DELETE FROM questions;');
    db.exec('DELETE FROM question_packs;');
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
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
    'Откровенные вопросы о желаниях, чувственности и тайных фантазиях для подогрева страсти.',
    25,
    'Flame',
    'spicy',
    'HOT'
  );

  insertPack.run(
    'future_values',
    'Планы и ценности',
    'О совместном бюджете, доме мечты, детях, личных границах и видении будущего.',
    15,
    'Compass',
    'psychology',
    'Важное'
  );

  insertPack.run(
    'psychology_deep',
    'Психология и уязвимость',
    'Глубокий разговор по душам: языки любви, страхи, детские триггеры и примирение.',
    20,
    'HeartHandshake',
    'psychology',
    'Глубокое'
  );

  insertPack.run(
    'memories_early',
    'Первые свидания',
    'Возвращение к началу: первые взгляды, поцелуи, бабочки в животе и забавные неловкости.',
    10,
    'History',
    'memories',
    'Ностальгия'
  );

  insertPack.run(
    'fun_quirks',
    'Быт и юмор',
    'Смешные домашние привычки, забавные споры, совместные мемы и кулинарный хаос.',
    10,
    'Smile',
    'fun',
    'Юмор'
  );

  const insertQuestion = db.prepare(`
    INSERT INTO questions (pack_id, question_text, order_num)
    VALUES (?, ?, ?)
  `);

  // 1. Daily Free (160 questions / 5+ months)
  dailyQuestions.forEach((q, idx) => insertQuestion.run('daily_free', q, idx + 1));

  // Thematic packs (120 questions)
  spicyQuestions.forEach((q, idx) => insertQuestion.run('spicy_18', q, idx + 1));
  futureQuestions.forEach((q, idx) => insertQuestion.run('future_values', q, idx + 1));
  psychologyQuestions.forEach((q, idx) => insertQuestion.run('psychology_deep', q, idx + 1));
  memoriesQuestions.forEach((q, idx) => insertQuestion.run('memories_early', q, idx + 1));
  funQuestions.forEach((q, idx) => insertQuestion.run('fun_quirks', q, idx + 1));

  console.log('✅ [Database Seed] Successfully seeded 280 curated couple questions (5+ months) across 6 categories.');
}


