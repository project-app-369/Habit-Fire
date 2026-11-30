import * as Notifications from "expo-notifications";
import { activeMessages } from "./locale";

const REMINDER_ID = "habitfire-evening-reminder";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Schedules (or replaces) a daily local reminder to keep the streak alive. */
export async function scheduleDailyReminder(hour = 20, minute = 0): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return false;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: activeMessages().mobile.flameTitle,
      body: activeMessages().mobile.flameBody,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
  });
  return true;
}

export async function cancelDailyReminder() {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
}

export async function isReminderScheduled(): Promise<boolean> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all.some((n) => n.identifier === REMINDER_ID);
}

/** Schedules (or clears) the local alert for a task's reminder time. */
export async function syncTaskReminder(task: { id: string; title: string; reminderAt: string | null }) {
  const id = `habitfire-task-${task.id}`;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  if (!task.reminderAt) return;
  const at = new Date(task.reminderAt);
  if (at.getTime() <= Date.now()) return;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: activeMessages().focus.taskReminder, body: task.title },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
    },
  });
}

const REASON_PREFIX = "habitfire-reason-";

/**
 * "Your reason": reschedules local alerts 2, 4 and 7 days from now with the
 * user's own "why". Each app open pushes them out again, so they only fire
 * after days away. Never asks for permission: uses it only if already granted.
 */
export async function syncReasonReminders(why: string | null | undefined) {
  for (const d of [2, 4, 7]) await Notifications.cancelScheduledNotificationAsync(`${REASON_PREFIX}${d}`).catch(() => {});
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  const t = activeMessages().chapterPlan.reason;
  for (const d of [2, 4, 7]) {
    const at = new Date(Date.now() + d * 86_400_000);
    at.setHours(19, 0, 0, 0);
    await Notifications.scheduleNotificationAsync({
      identifier: `${REASON_PREFIX}${d}`,
      content: { title: t.notifyTitle, body: t.notifyBody((why ?? "").trim()) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}
