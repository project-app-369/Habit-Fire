"use client";

import { Send } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { TimeWheel } from "@/components/ui/WheelPicker";
import { desktopBridge, useDesktopSettings } from "@/lib/desktop";
import { useI18n } from "@/lib/i18n";

const TEXT = {
  vi: {
    startup: "Mở cùng Windows",
    startupNote: "Habit Fire tự chạy khi bạn đăng nhập Windows.",
    minimized: "Khởi động thu nhỏ",
    minimizedNote: "Khi mở cùng Windows, chỉ hiện biểu tượng ở khay hệ thống.",
    tray: "Đóng cửa sổ thì thu vào khay",
    trayNote: "Nút X chỉ ẩn cửa sổ; thoát hẳn bằng menu khay.",
    reminder: "Nhắc nhở mỗi ngày",
    reminderNote: "Thông báo Windows vào giờ đã chọn, kể cả khi cửa sổ đang ẩn.",
    time: "Giờ nhắc",
    test: "Gửi thử thông báo",
    title: "Habit Fire",
    body: "Đừng quên các thói quen và việc cần làm hôm nay.",
  },
  en: {
    startup: "Launch with Windows",
    startupNote: "Habit Fire starts when you sign in to Windows.",
    minimized: "Start minimized",
    minimizedNote: "When launched with Windows, only the tray icon shows.",
    tray: "Closing the window keeps it in the tray",
    trayNote: "The X button only hides the window; quit from the tray menu.",
    reminder: "Daily reminder",
    reminderNote: "A Windows notification at the chosen time, even while the window is hidden.",
    time: "Reminder time",
    test: "Send a test notification",
    title: "Habit Fire",
    body: "Don't forget today's habits and tasks.",
  },
} as const;

/** Settings → Desktop: only shown inside the Windows app (apps/desktop). */
export function DesktopCard() {
  const { locale } = useI18n();
  const t = TEXT[locale === "vi" ? "vi" : "en"];
  const { settings, update } = useDesktopSettings();
  if (!settings) return null;
  // The reminder text follows the interface language.
  const withText = { reminderTitle: t.title, reminderBody: t.body };
  return (
    <>
      <section className="card flex flex-col gap-3 p-4">
        <Switch on={settings.launchAtStartup} onChange={(on) => update({ launchAtStartup: on })} label={t.startup} note={t.startupNote} />
        <Switch on={settings.startMinimized} onChange={(on) => update({ startMinimized: on })} label={t.minimized} note={t.minimizedNote} disabled={!settings.launchAtStartup} />
        <Switch on={settings.closeToTray} onChange={(on) => update({ closeToTray: on })} label={t.tray} note={t.trayNote} />
      </section>
      <section className="card flex flex-col gap-3 p-4">
        <Switch on={settings.reminderEnabled} onChange={(on) => update({ reminderEnabled: on, ...withText })} label={t.reminder} note={t.reminderNote} />
        {settings.reminderEnabled && (
          <div className="flex items-center justify-between gap-3">
            <TimeWheel value={settings.reminderTime} onChange={(v) => update({ reminderTime: v, ...withText })} label={t.time} />
            <button type="button" className="btn btn-ghost" onClick={() => void desktopBridge()?.testReminder({ title: t.title, body: t.body })}>
              <Send className="h-4 w-4" /> {t.test}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
