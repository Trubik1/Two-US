import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || 'two_us_bot',
  telegramServerlessToken: process.env.TELEGRAM_SERVERLESS_TOKEN || '',
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  dbPath: process.env.DB_PATH || './data/couple_qa.sqlite',
  isDev: process.env.NODE_ENV !== 'production',
};
