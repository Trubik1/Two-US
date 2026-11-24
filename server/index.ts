import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { initDatabase } from './db.js';
import { authRouter } from './routes/auth.js';
import { pairRouter } from './routes/pair.js';
import { questionsRouter } from './routes/questions.js';
import { storeRouter } from './routes/store.js';
import { webhookRouter } from './routes/webhook.js';
import { adminRouter } from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB and Seed Data
initDatabase();

const app = express();

app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/pair', pairRouter);
app.use('/api/questions', questionsRouter);
app.use('/api/store', storeRouter);
app.use('/api/webhook', webhookRouter);
app.use('/api/admin', adminRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Couple Daily Q&A (Двое: Вопрос Дня)',
    timestamp: new Date().toISOString(),
    isDev: config.isDev,
  });
});

// Production: Serve static client build if it exists
const clientDistPath = path.resolve(__dirname, '../../dist/client');
const clientDistLocal = path.resolve(__dirname, '../client');

let staticPath: string | null = null;
if (fs.existsSync(clientDistPath)) {
  staticPath = clientDistPath;
} else if (fs.existsSync(clientDistLocal)) {
  staticPath = clientDistLocal;
}

if (staticPath) {
  app.use(express.static(staticPath));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(staticPath!, 'index.html'));
    }
    next();
  });
}

export { app };

const PORT = config.port;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`\n🚀 [Couple Daily Q&A] Server listening on port ${PORT}`);
    console.log(`📡 API Endpoints available at http://localhost:${PORT}/api/health`);
    if (!config.telegramBotToken) {
      console.log(`⚠️  TELEGRAM_BOT_TOKEN not specified: Running in offline simulation/dev mode`);
    } else {
      console.log(`🤖 Telegram Bot configured: @${config.telegramBotUsername}`);
    }
  });
}
