# Graph Report - tg-couple-qa  (2026-12-14)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 498 nodes · 1074 edges · 31 communities (20 shown, 11 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e98d9a49`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 26
- Community 29

## God Nodes (most connected - your core abstractions)
1. `User` - 25 edges
2. `App()` - 24 edges
3. `react` - 23 edges
4. `AdminPanelModal()` - 20 edges
5. `lucide-react` - 18 edges
6. `Avatar()` - 17 edges
7. `compilerOptions` - 16 edges
8. `OnboardingView()` - 14 edges
9. `tg` - 14 edges
10. `Pair` - 13 edges

## Surprising Connections (you probably didn't know these)
- `Defining the schema (`tgcloud/schema.js`)` --references--> `table()`  [INFERRED]
  docs/tgcloud-sdk.md → tests/_tg_sdk_stub.mjs
- `handleMarathonClick()` --calls--> `fireRevealConfetti()`  [EXTRACTED]
  src/components/DailyQuestionView.tsx → src/utils/confetti.ts
- `handleJoin()` --calls--> `fireRevealConfetti()`  [EXTRACTED]
  src/components/PairInviteModal.tsx → src/utils/confetti.ts
- `App()` --calls--> `AdminPanelModal()`  [EXTRACTED]
  src/App.tsx → src/components/AdminPanelModal.tsx
- `App()` --calls--> `Avatar()`  [EXTRACTED]
  src/App.tsx → src/components/Avatar.tsx

## Import Cycles
- None detected.

## Communities (31 total, 11 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.09
Nodes (47): lucide-react, react, react-dom, api, AdminPanelModalProps, AnswerInput(), AnswerInputProps, archiveCache (+39 more)

### Community 1 - "Community 1"
Cohesion: 0.12
Nodes (37): NOW, APP_URL, BOT_USERNAME, calculateDaysTogether(), deleteTelegramMessage(), EFFECTS, generateInviteCode(), randomId() (+29 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (30): express, config, db, dbDir, initDatabase(), seedDefaultData(), allowedOrigins, clientDistLocal (+22 more)

### Community 3 - "Community 3"
Cohesion: 0.06
Nodes (31): Database — the rules that bite, Deploy & migrate workflow, Endpoints — the Mini App's server side, Layout, Mini App front-end, Module system — the rules that bite, Platform SDK (`import … from 'sdk'`), What this project is (+23 more)

### Community 4 - "Community 4"
Cohesion: 0.14
Nodes (17): handleSubmit(), handleSubmit(), extractIncomingStartParam(), OnboardingView(), fetchInvitePreview(), handleConfirmMutualConsent(), handleInspectCode(), handleManualCheckStatus() (+9 more)

### Community 5 - "Community 5"
Cohesion: 0.10
Nodes (20): 1. Концепция и ключевая ценность, 2. Монетизация строго через Telegram Stars (XTR), 3. Архитектура и стек технологий, 4. UI/UX Дизайн-система (по мотивам `unibb.vercel.app`), 5. Структура базы данных (SQLite в `tgcloud`), 6. Экраны и сценарии Mini App, 7. Стартовый набор вопросов (Начальная база), 8. Готовый мастер-промпт для любого ИИ-агента (+12 more)

### Community 6 - "Community 6"
Cohesion: 0.11
Nodes (11): App(), handlePointerDown(), handlePointerMove(), moveDrag(), startDrag(), ArchiveView(), PairInviteModal(), handleJoin() (+3 more)

### Community 7 - "Community 7"
Cohesion: 0.22
Nodes (20): AdminPanelModal(), handleCreateQuestion(), handleDeleteQuestion(), handleForceReveal(), handleResetMyAnswer(), handleResetPair(), handleResetPartnerAnswer(), handleSaveQuestion() (+12 more)

### Community 8 - "Community 8"
Cohesion: 0.12
Nodes (13): answer(), iso(), seedPair(), seedUsers(), api, boolean, db, fetch (+5 more)

### Community 9 - "Community 9"
Cohesion: 0.17
Nodes (10): app, calculateRelationshipDays(), formatRelationshipDuration(), pluralizeDays(), pluralizeMonths(), pluralizeYears(), daysAgo(), daysFromNow() (+2 more)

### Community 10 - "Community 10"
Cohesion: 0.11
Nodes (17): 1. Установка зависимостей, 2. Запуск в режиме разработки, 💕 Telegram Mini App «Двое: Вопрос Дня» (Couple Daily Q&A), 🛠 Архитектура и стек, 🚀 Быстрый старт, 🎨 Дизайн-токены (unibb signature), Запуск продакшн-сервера, 🌟 Ключевые возможности (+9 more)

### Community 11 - "Community 11"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 12 - "Community 12"
Cohesion: 0.13
Nodes (15): devDependencies, autoprefixer@^10.7.0, concurrently@^10.0.7, tsx@^4.23.15, @types/canvas-confetti@^1.9.0, @types/express@^5.0.6, @types/node@^26.6.6, @types/react@^19.3.0 (+7 more)

### Community 13 - "Community 13"
Cohesion: 0.14
Nodes (13): 1. Основной пак: «Вопрос дня» (160 вопросов / 5+ месяцев), 2. Пак «18+ и близость» (30 вопросов), 3. Пак «Планы, ценности и будущее» (25 вопросов), 4. Пак «Психология и уязвимость» (25 вопросов), 5. Пак «Первые свидания и память» (20 вопросов), 6. Пак «Быт, привычки и юмор» (20 вопросов), База вопросов для пар «TwoUS» (280 вопросов / 5+ месяцев), Месяц 1: Искреннее узнавание, романтика и теплые детали (Дни 1–32) (+5 more)

### Community 14 - "Community 14"
Cohesion: 0.15
Nodes (13): dependencies, canvas-confetti@^1.9.4, cors@^2.8.6, dotenv@^18.0.10, express@^5.3.0, lucide-react@^1.77.0, react@^19.3.1, react-dom@^19.3.1 (+5 more)

### Community 15 - "Community 15"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, outDir, rootDir, skipLibCheck (+3 more)

### Community 16 - "Community 16"
Cohesion: 0.18
Nodes (10): author, description, tailwindcss@^3.4.17, keywords, license, main, name, type (+2 more)

### Community 17 - "Community 17"
Cohesion: 0.18
Nodes (11): scripts, build, build:client, build:server, deploy, dev, dev:client, dev:server (+3 more)

### Community 18 - "Community 18"
Cohesion: 0.28
Nodes (7): lottie-web@^5.13.0, lottie-web, getMoscowDayIndex(), pluralDays(), StreakCelebrationModal(), StreakCelebrationModalProps, WEEK_DAYS

### Community 20 - "Community 20"
Cohesion: 0.40
Nodes (4): vite@^8.3.8, @vitejs/plugin-react@^6.3.0, vite, @vitejs/plugin-react

## Knowledge Gaps
- **1 isolated node(s):** `ALLOWED_REACTIONS`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 193 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `express` connect `Community 2` to `Community 16`, `Community 1`, `Community 14`?**
  _High betweenness centrality (0.163) - this node is a cross-community bridge._
- **What connects `ALLOWED_REACTIONS` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.08575949367088608 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 0` to `Community 16`, `Community 18`, `Community 14`, `Community 7`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.11807909604519774 - nodes in this community are weakly interconnected._
- **Why does `table()` connect `Community 3` to `Community 8`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.09061224489795919 - nodes in this community are weakly interconnected._