export function calculateRelationshipDays(startDateStr: string | null | undefined, fallbackDays: number = 1): number {
  if (!startDateStr) return Math.max(1, fallbackDays);
  try {
    const start = new Date(startDateStr);
    if (isNaN(start.getTime())) return Math.max(1, fallbackDays);
    const now = new Date();
    // Normalize to date boundary
    start.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);
    const diffTime = Math.max(0, now.getTime() - start.getTime());
    const days = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, days);
  } catch {
    return Math.max(1, fallbackDays);
  }
}

export function formatRelationshipDuration(startDateStr: string | null | undefined, fallbackDays: number = 1): string {
  const days = calculateRelationshipDays(startDateStr, fallbackDays);

  if (days < 30) {
    return `${days} ${pluralizeDays(days)}`;
  }

  const years = Math.floor(days / 365.25);
  const remainingDays = days - Math.floor(years * 365.25);
  const months = Math.floor(remainingDays / 30.4375);

  if (years >= 1) {
    if (months > 0) {
      return `${years} ${pluralizeYears(years)} ${months} ${pluralizeMonths(months)}`;
    }
    return `${years} ${pluralizeYears(years)} (${days} ${pluralizeDays(days)})`;
  }

  return `${months} ${pluralizeMonths(months)} (${days} ${pluralizeDays(days)})`;
}

function pluralizeDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'дней';
  if (mod10 === 1) return 'день';
  if (mod10 >= 2 && mod10 <= 4) return 'дня';
  return 'дней';
}

function pluralizeMonths(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'месяцев';
  if (mod10 === 1) return 'месяц';
  if (mod10 >= 2 && mod10 <= 4) return 'месяца';
  return 'месяцев';
}

function pluralizeYears(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'лет';
  if (mod10 === 1) return 'год';
  if (mod10 >= 2 && mod10 <= 4) return 'года';
  return 'лет';
}
