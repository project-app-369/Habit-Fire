import * as Notifications from "expo-notifications";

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
      title: "Your flame is waiting",
      body: "Complete one habit or task to keep your streak alive.",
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
    content: { title: "Task reminder", body: task.title },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
}
