# -*- coding: utf-8 -*-
import json
import os

from test_counts import (
    daily_questions,
    spicy_questions,
    future_values_questions,
    psychology_questions,
    memories_questions,
    fun_quirks_questions
)

# 1. Generate server/questionsData.ts
ts_content = """// Auto-generated comprehensive question dataset for TwoUS (280 questions / 5+ months)

export const dailyQuestions: string[] = """ + json.dumps(daily_questions, ensure_ascii=False, indent=2) + """;

export const spicyQuestions: string[] = """ + json.dumps(spicy_questions, ensure_ascii=False, indent=2) + """;

export const futureQuestions: string[] = """ + json.dumps(future_values_questions, ensure_ascii=False, indent=2) + """;

export const psychologyQuestions: string[] = """ + json.dumps(psychology_questions, ensure_ascii=False, indent=2) + """;

export const memoriesQuestions: string[] = """ + json.dumps(memories_questions, ensure_ascii=False, indent=2) + """;

export const funQuestions: string[] = """ + json.dumps(fun_quirks_questions, ensure_ascii=False, indent=2) + """;
"""

root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
server_ts_path = os.path.join(root_dir, "server", "questionsData.ts")
workspace_md_path = os.path.join(root_dir, "questions_catalog.md")

with open(server_ts_path, "w", encoding="utf-8") as f:
    f.write(ts_content)
print(f"Successfully generated {server_ts_path}")

# 2. Generate questions_catalog.md
md_lines = [
    "# База вопросов для пар «TwoUS» (280 вопросов / 5+ месяцев)",
    "",
    "> **Цель базы:** Обеспечить пару глубокими, разнообразными и небанальными темами для обсуждения минимум на 5 месяцев ежедневного использования без единого повторения, а также предоставить специализированные тематические наборы для особых вечеров.",
    "",
    "---",
    "",
    "## Сводная статистика каталога",
    "",
    "| Пак / Категория | Количество вопросов | Период / Назначение | Доступность |",
    "| :--- | :---: | :--- | :--- |",
    "| **Вопрос дня (Основная шкала)** | **160** | **5+ месяцев ежедневного контента** (Дни 1–160) | Бесплатно всем |",
    "| **18+ и близость** | **30** | Страсть, фантазии, триггеры влечения | Премиум (25 Stars) |",
    "| **Планы, ценности и будущее** | **25** | Семья, бюджет, дом мечты, карьера | Тематический (15 Stars) |",
    "| **Психология и уязвимость** | **25** | Доверие, травмы, языки любви, границы | Тематический (20 Stars) |",
    "| **Первые свидания и память** | **20** | Ностальгия, первые эмоции, бабочки | Тематический (10 Stars) |",
    "| **Быт, привычки и юмор** | **20** | Домашние мемы, забавные споры, смех | Тематический (10 Stars) |",
    "| **ИТОГО В БАЗЕ** | **280 вопросов** | **5+ месяцев непрерывного контента** | — |",
    "",
    "---",
    "",
    "## 1. Основной пак: «Вопрос дня» (160 вопросов / 5+ месяцев)",
    "",
    "Каждый месяц выстроен по нарастающей психологической динамике пары: от тёплой романтики к глубокому доверию, совместному будущему, страсти и мудрому союзу.",
    ""
]

# Month breakdowns
month_ranges = [
    (1, 32, "Месяц 1: Искреннее узнавание, романтика и теплые детали (Дни 1–32)"),
    (33, 64, "Месяц 2: Доверие, уязвимость и психологический комфорт (Дни 33–64)"),
    (65, 96, "Месяц 3: Будущее, ценности, семья и совместная жизнь (Дни 65–96)"),
    (97, 128, "Месяц 4: Страсть, флирт, игривость и чувственность (Дни 97–128)"),
    (129, 160, "Месяц 5: Глубокая связь, мудрость союза и нерушимое единство (Дни 129–160)")
]

for start_idx, end_idx, title in month_ranges:
    md_lines.append(f"### {title}")
    md_lines.append("")
    for i in range(start_idx - 1, end_idx):
        day_num = i + 1
        q_text = daily_questions[i]
        md_lines.append(f"{day_num}. {q_text}")
    md_lines.append("")

# Themed packs
md_lines.append("---")
md_lines.append("")
md_lines.append("## 2. Пак «18+ и близость» (30 вопросов)")
md_lines.append("> *Фокус: Чувственность, эротические фантазии, тактильность, смелые желания и подогрев страсти.*")
md_lines.append("")
for i, q in enumerate(spicy_questions, 1):
    md_lines.append(f"{i}. {q}")
md_lines.append("")

md_lines.append("---")
md_lines.append("")
md_lines.append("## 3. Пак «Планы, ценности и будущее» (25 вопросов)")
md_lines.append("> *Фокус: Долгосрочные ориентиры, совместный бюджет, дети, дом мечты, карьера и традиции.*")
md_lines.append("")
for i, q in enumerate(future_values_questions, 1):
    md_lines.append(f"{i}. {q}")
md_lines.append("")

md_lines.append("---")
md_lines.append("")
md_lines.append("## 4. Пак «Психология и уязвимость» (25 вопросов)")
md_lines.append("> *Фокус: Эмоциональная безопасность, примирение после ссор, языки любви, страхи и бережность.*")
md_lines.append("")
for i, q in enumerate(psychology_questions, 1):
    md_lines.append(f"{i}. {q}")
md_lines.append("")

md_lines.append("---")
md_lines.append("")
md_lines.append("## 5. Пак «Первые свидания и память» (20 вопросов)")
md_lines.append("> *Фокус: Ностальгия, первые впечатления, первые бабочки в животе и забавные неловкости.*")
md_lines.append("")
for i, q in enumerate(memories_questions, 1):
    md_lines.append(f"{i}. {q}")
md_lines.append("")

md_lines.append("---")
md_lines.append("")
md_lines.append("## 6. Пак «Быт, привычки и юмор» (20 вопросов)")
md_lines.append("> *Фокус: Домашние мемы, милые странности, шутки, споры за одеяло и лёгкий смех.*")
md_lines.append("")
for i, q in enumerate(fun_quirks_questions, 1):
    md_lines.append(f"{i}. {q}")
md_lines.append("")

catalog_text = "\n".join(md_lines)

# Write to workspace
with open(workspace_md_path, "w", encoding="utf-8") as f:
    f.write(catalog_text)
print(f"Successfully generated {workspace_md_path}")

# Write to brain artifact directory
brain_dir = r"C:\Users\artem\.gemini\antigravity\brain\c7a6f6d2-0ab6-4b43-8ae6-ab5663d5c06b"
if os.path.isdir(brain_dir):
    with open(os.path.join(brain_dir, "questions_catalog.md"), "w", encoding="utf-8") as f:
        f.write(catalog_text)
    print("Successfully updated brain artifact questions_catalog.md")
