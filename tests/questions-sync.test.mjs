// Structure and cross-file sync checks for the two copies of the question dataset:
//   server/questionsData.ts      (used by the Express server's SQLite seed)
//   tgcloud/lib/questionsData.js (used by the Telegram-platform bot's seed)
// Both are seed sources for the same packs, so they must stay identical: a
// question added to one copy only would give Mini app users and bot users
// different question sets for the same pack_id / order_num.
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';

import * as serverData from '../server/questionsData.ts';
import * as botData from '../tgcloud/lib/questionsData.js';

// Mirrors the pack_id -> export mapping in server/db.ts and tgcloud/lib/seed.js.
const PACKS = [
  { category: 'dailyQuestions', packId: 'daily_free', size: 160 },
  { category: 'spicyQuestions', packId: 'spicy_18', size: 30 },
  { category: 'futureQuestions', packId: 'future_values', size: 25 },
  { category: 'psychologyQuestions', packId: 'psychology_deep', size: 25 },
  { category: 'memoriesQuestions', packId: 'memories_early', size: 20 },
  { category: 'funQuestions', packId: 'fun_quirks', size: 20 },
];

const CATEGORIES = PACKS.map((p) => p.category);

// Longest answer the /api/questions/answer route accepts (server/routes/questions.ts).
const MAX_QUESTION_LENGTH = 400;

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

// Element-by-element comparison that reports every divergence, not just the first.
function divergences(left, right) {
  const diffs = [];
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    if (left[i] !== right[i]) {
      diffs.push({ index: i, server: left[i], bot: right[i] });
    }
  }
  return diffs;
}

function formatDivergence(name, diffs) {
  return (
    `${name}: server/questionsData.ts and tgcloud/lib/questionsData.js diverge in ${diffs.length} slot(s):\n` +
    diffs
      .slice(0, 10)
      .map((d) => `  [${d.index}] server=${JSON.stringify(d.server)} bot=${JSON.stringify(d.bot)}`)
      .join('\n') +
    (diffs.length > 10 ? `\n  … and ${diffs.length - 10} more` : '')
  );
}

describe('questions dataset structure', () => {
  test('both files export the same six question categories', () => {
    assert.deepEqual(Object.keys(serverData).sort(), [...CATEGORIES].sort(), 'server exports');
    assert.deepEqual(Object.keys(botData).sort(), [...CATEGORIES].sort(), 'tgcloud exports');
    assert.deepEqual(Object.keys(serverData).sort(), Object.keys(botData).sort(), 'export names match');
  });

  for (const { category, packId, size } of PACKS) {
    test(`${category} is a non-empty array of ${size} unique questions for pack "${packId}"`, () => {
      for (const [label, data] of [
        ['server/questionsData.ts', serverData],
        ['tgcloud/lib/questionsData.js', botData],
      ]) {
        const list = data[category];
        assert.ok(isStringArray(list), `${label} ${category} must be an array of strings`);
        assert.ok(list.length > 0, `${label} ${category} must not be empty`);
        assert.equal(list.length, size, `${label} ${category} length`);

        const seen = new Map();
        list.forEach((text, index) => {
          assert.equal(text, text.trim(), `${label} ${category}[${index}] has surrounding whitespace`);
          assert.ok(text.length > 0, `${label} ${category}[${index}] is empty`);
          assert.ok(
            text.length <= MAX_QUESTION_LENGTH,
            `${label} ${category}[${index}] is ${text.length} chars, over ${MAX_QUESTION_LENGTH}`
          );
          assert.ok(!seen.has(text), `${label} ${category} repeats question [${index}]: "${text}" (also at [${seen.get(text)}])`);
          seen.set(text, index);
        });
      }
    });
  }

  test('question texts are unique across the whole dataset', () => {
    for (const [label, data] of [
      ['server/questionsData.ts', serverData],
      ['tgcloud/lib/questionsData.js', botData],
    ]) {
      const seen = new Map();
      for (const category of CATEGORIES) {
        for (const text of data[category]) {
          const previous = seen.get(text);
          assert.equal(
            previous,
            undefined,
            `${label}: "${text}" appears in both ${previous} and ${category}`
          );
          seen.set(text, category);
        }
      }
    }
  });

  test('total dataset is 280 questions', () => {
    const expected = PACKS.reduce((sum, p) => sum + p.size, 0);
    assert.equal(expected, 280);
    for (const [label, data] of [
      ['server/questionsData.ts', serverData],
      ['tgcloud/lib/questionsData.js', botData],
    ]) {
      const total = CATEGORIES.reduce((sum, c) => sum + data[c].length, 0);
      assert.equal(total, 280, `${label} total question count`);
    }
  });
});

describe('questions dataset sync between server and tgcloud', () => {
  for (const { category } of PACKS) {
    test(`${category} is identical (same order) in both files`, () => {
      const diffs = divergences(serverData[category], botData[category]);
      assert.deepEqual(diffs, [], formatDivergence(category, diffs));
    });
  }

  test('no category has diverged in length', () => {
    const report = CATEGORIES.map((c) => ({
      category: c,
      server: serverData[c].length,
      bot: botData[c].length,
    })).filter((row) => row.server !== row.bot);
    assert.deepEqual(report, [], `length mismatch between the two datasets: ${JSON.stringify(report)}`);
  });

  test('both files report the same whole-dataset fingerprint', () => {
    const fingerprint = (data) => CATEGORIES.map((c) => `${c}:${data[c].length}:${data[c].join('|').length}`).join(';');
    assert.equal(fingerprint(serverData), fingerprint(botData), 'dataset fingerprint');
  });
});
