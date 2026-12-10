declare module '*tgcloud/lib/security.js' {
  export const ALLOWED_REACTIONS: string[];
  export function escapeHtml(str?: string): string;
  export function isValidDateStr(dateStr: string): boolean;
  export function isAdminUser(tgUser: any): boolean;
  export function toMoscowDateStr(isoOrDate: string | number | Date): string;
  export function getTomorrowMoscowDateStr(nowMs?: number): string;
  export function getMoscowHour(nowMs?: number): number;
  export function getShuffledOrderNums(pairId: string, totalCount: number): number[];
  export function computeStreak(pairAnswers: any[], userId: number, partnerId: number | null, nowMs?: number, recoveryDays?: string[]): number;
  export function computeStreakStatus(
    pairAnswers: any[],
    userId: number,
    partnerId: number | null,
    recoveries?: Array<{ recovered_day: string; month_key?: string }>,
    nowMs?: number
  ): {
    streak: number;
    recoverableStreak: number;
    missedDays: string[];
    recoveriesLeft: number;
    frozenDays: string[];
  };
}
