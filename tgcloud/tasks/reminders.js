import { runScheduledReminders } from '../lib/reminders.js';

// Runs every hour on tgcloud via schedules in tgcloud.jsonc
export default async function () {
  return await runScheduledReminders(Date.now());
}
