/**
 * Flat pomodoro mark: a solid focus-timer disc with a crown and one hand, drawn in currentColor
 * (accent by default) so it follows the theme. Replaces the tomato emoji everywhere in the UI.
 */
export function PomodoroIcon({ size = 14, className = "", title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`inline-block shrink-0 align-[-0.125em] ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect x="9.5" y="1.5" width="5" height="2.5" rx="1" fill="currentColor" />
      <rect x="11" y="3" width="2" height="3" fill="currentColor" />
      <circle cx="12" cy="14" r="8.5" fill="currentColor" />
      <path d="M12 14V9.5M12 14l3 2" style={{ stroke: "var(--surface)" }} strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** A row of pomodoro marks, e.g. the blocks finished in this run. */
export function PomodoroRow({ n, max = 8, size = 12 }: { n: number; max?: number; size?: number }) {
  const shown = Math.min(n, max);
  return (
    <span className="inline-flex items-center gap-0.5 text-accent">
      {Array.from({ length: shown }, (_, i) => (
        <PomodoroIcon key={i} size={size} />
      ))}
      {n > max && <span className="ml-0.5 text-[10px] text-zinc-500">+{n - max}</span>}
    </span>
  );
}
