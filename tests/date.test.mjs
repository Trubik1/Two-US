import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRelationshipDays, formatRelationshipDuration } from '../src/utils/date.ts';

// The implementation normalizes to local midnight, so build inputs the same way:
// take today's local date, move it back n days, and emit an ISO string.
function daysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d.toISOString();
}
function daysFromNow(n) {
  return daysAgo(-n);
}

// ---- calculateRelationshipDays ----
test('calculateRelationshipDays: start today is day 1', () => {
  assert.equal(calculateRelationshipDays(daysAgo(0)), 1);
});
test('calculateRelationshipDays: counts inclusive days', () => {
  assert.equal(calculateRelationshipDays(daysAgo(1)), 2);
  assert.equal(calculateRelationshipDays(daysAgo(9)), 10);
  assert.equal(calculateRelationshipDays(daysAgo(99)), 100);
  assert.equal(calculateRelationshipDays(daysAgo(364)), 365);
});
test('calculateRelationshipDays: missing or invalid dates use fallback', () => {
  assert.equal(calculateRelationshipDays(null), 1);
  assert.equal(calculateRelationshipDays(undefined), 1);
  assert.equal(calculateRelationshipDays(''), 1);
  assert.equal(calculateRelationshipDays('not-a-date'), 1);
  assert.equal(calculateRelationshipDays(null, 42), 42);
  assert.equal(calculateRelationshipDays('2026-02-30T99:99:99Zx', 7), 7);
});
test('calculateRelationshipDays: fallback is clamped to at least 1', () => {
  assert.equal(calculateRelationshipDays(null, 0), 1);
  assert.equal(calculateRelationshipDays(null, -5), 1);
  assert.equal(calculateRelationshipDays(undefined, 0.4), 1);
});
test('calculateRelationshipDays: a future start date clamps to 1', () => {
  assert.equal(calculateRelationshipDays(daysFromNow(1)), 1);
  assert.equal(calculateRelationshipDays(daysFromNow(30)), 1);
});
test('calculateRelationshipDays: accepts Date-like ISO strings with time', () => {
  const d = new Date();
  d.setHours(23, 59, 0, 0);
  d.setDate(d.getDate() - 2);
  assert.equal(calculateRelationshipDays(d.toISOString()), 3);
});

// ---- formatRelationshipDuration: day plurals (< 30 days) ----
test('formatRelationshipDuration uses Russian day plurals below 30 days', () => {
  const cases = [
    [1, '1 день'], [2, '2 дня'], [4, '4 дня'], [5, '5 дней'],
    [11, '11 дней'], [12, '12 дней'], [14, '14 дней'], [15, '15 дней'],
    [21, '21 день'], [22, '22 дня'], [25, '25 дней'], [29, '29 дней'],
  ];
  for (const [days, expected] of cases) {
    assert.equal(formatRelationshipDuration(null, days), expected, `fallback ${days}`);
  }
});
test('formatRelationshipDuration with no dates at all is "1 день"', () => {
  assert.equal(formatRelationshipDuration(null), '1 день');
  assert.equal(formatRelationshipDuration('garbage'), '1 день');
  assert.equal(formatRelationshipDuration(''), '1 день');
});

// ---- formatRelationshipDuration: months / years branches ----
test('formatRelationshipDuration switches to months at exactly 30 days', () => {
  assert.equal(formatRelationshipDuration(null, 30), '0 месяцев (30 дней)');
  assert.equal(formatRelationshipDuration(null, 31), '1 месяц (31 день)');
  assert.equal(formatRelationshipDuration(null, 45), '1 месяц (45 дней)');
  assert.equal(formatRelationshipDuration(null, 62), '2 месяца (62 дня)');
  assert.equal(formatRelationshipDuration(null, 95), '3 месяца (95 дней)');
  assert.equal(formatRelationshipDuration(null, 125), '4 месяца (125 дней)');
  assert.equal(formatRelationshipDuration(null, 157), '5 месяцев (157 дней)');
  assert.equal(formatRelationshipDuration(null, 340), '11 месяцев (340 дней)');
  assert.equal(formatRelationshipDuration(null, 365), '11 месяцев (365 дней)');
});
test('formatRelationshipDuration switches to years at 366 days', () => {
  assert.equal(formatRelationshipDuration(null, 366), '1 год (366 дней)');
  assert.equal(formatRelationshipDuration(null, 397), '1 год 1 месяц');
  assert.equal(formatRelationshipDuration(null, 428), '1 год 2 месяца');
  assert.equal(formatRelationshipDuration(null, 731), '2 года (731 день)');
  assert.equal(formatRelationshipDuration(null, 1827), '5 лет (1827 дней)');
  assert.equal(formatRelationshipDuration(null, 4018), '11 лет (4018 дней)');
  assert.equal(formatRelationshipDuration(null, 762), '2 года 1 месяц');
});
test('formatRelationshipDuration from a real start date', () => {
  assert.equal(formatRelationshipDuration(daysAgo(0)), '1 день');
  assert.equal(formatRelationshipDuration(daysAgo(29)), '0 месяцев (30 дней)');
  assert.equal(formatRelationshipDuration(daysAgo(99)), '3 месяца (100 дней)');
  assert.equal(formatRelationshipDuration(daysAgo(365)), '1 год (366 дней)');
  assert.equal(formatRelationshipDuration(daysAgo(761)), '2 года 1 месяц');
});
test('formatRelationshipDuration never returns an empty or zero-day string', () => {
  for (const input of [null, undefined, '', 'x', daysFromNow(10)]) {
    const out = formatRelationshipDuration(input);
    assert.ok(out.length > 0);
    assert.ok(!out.startsWith('0 день'), `unexpected: ${out}`);
  }
});
