import { db } from 'sdk/db';
import { questionPacks, questions } from '../schema.js';
import {
  dailyQuestions,
  spicyQuestions,
  futureQuestions,
  psychologyQuestions,
  memoriesQuestions,
  funQuestions,
} from './questionsData.js';

let seededInIsolate = false;

export async function ensureSeeded() {
  if (seededInIsolate) return;

  const packCount = await db.$count(questionPacks);
  if (packCount > 0) {
    seededInIsolate = true;
    return;
  }

  const packs = [
    {
      id: 'daily_free',
      title: 'Вопрос дня',
      description: 'Базовая коллекция на 5+ месяцев (160 уникальных вопросов)',
      price_stars: 0,
      icon: 'Sparkles',
      category: 'daily',
      badge: 'Бесплатно',
      is_active: true,
    },
    {
      id: 'spicy_18',
      title: '18+ и близость',
      description: '30 откровенных тем: скрытые фантазии, триггеры влечения, чувственность и страсть.',
      price_stars: 25,
      icon: 'Flame',
      category: 'spicy',
      badge: 'HOT',
      is_active: true,
    },
    {
      id: 'psychology_deep',
      title: 'Психология и уязвимость',
      description: '25 глубоких тем: безопасная близость, триггеры, бережное примирение и снятие масок.',
      price_stars: 20,
      icon: 'HeartHandshake',
      category: 'psychology',
      badge: 'Глубокое',
      is_active: true,
    },
    {
      id: 'future_values',
      title: 'Планы и ценности',
      description: '25 тем о будущем: совместный бюджет, дом мечты, дети, карьера и жизненные ориентиры.',
      price_stars: 15,
      icon: 'Compass',
      category: 'future',
      badge: 'Важное',
      is_active: true,
    },
    {
      id: 'memories_early',
      title: 'Первые свидания',
      description: '20 тем ностальгии: первые бабочки в животе, тайные мысли тех дней и забавные неловкости.',
      price_stars: 10,
      icon: 'History',
      category: 'memories',
      badge: 'Ностальгия',
      is_active: true,
    },
    {
      id: 'fun_quirks',
      title: 'Быт и юмор',
      description: '20 забавных тем: домашние мемы, смешные споры за одеяло, привычки и лёгкий смех.',
      price_stars: 10,
      icon: 'Smile',
      category: 'fun',
      badge: 'Юмор',
      is_active: true,
    },
  ];

  await db.insert(questionPacks).values(packs).onConflictDoNothing().run();

  const allRows = [];
  const addPackRows = (packId, list) => {
    list.forEach((qText, idx) => {
      allRows.push({
        pack_id: packId,
        question_text: qText,
        order_num: idx + 1,
      });
    });
  };

  addPackRows('daily_free', dailyQuestions);
  addPackRows('spicy_18', spicyQuestions);
  addPackRows('psychology_deep', psychologyQuestions);
  addPackRows('future_values', futureQuestions);
  addPackRows('memories_early', memoriesQuestions);
  addPackRows('fun_quirks', funQuestions);

  // Insert in chunks of 40 so SQLite parameter limits are never exceeded
  for (let i = 0; i < allRows.length; i += 40) {
    const chunk = allRows.slice(i, i + 40);
    await db.insert(questions).values(chunk).run();
  }

  seededInIsolate = true;
}
