"use client";
import { TimerReset } from "lucide-react";

/** Shared flat mark for Pomodoro counts and estimates. Adjacent text supplies the label. */
export function PomodoroIcon({
  size = 14,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <TimerReset
      size={size}
      strokeWidth={2}
      className={`inline-block shrink-0 align-middle ${className}`}
      aria-hidden="true"
    />
  );
}
