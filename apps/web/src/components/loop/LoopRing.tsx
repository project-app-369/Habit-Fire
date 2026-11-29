"use client";

import Link from "next/link";
import { LOOP_STAGES, stageName, type LoopStage } from "@habit-fire/core";
import { useT } from "@/lib/i18n";

const index = (stage: LoopStage) => LOOP_STAGES.findIndex((s) => s.key === stage);

/**
 * The growth loop as a ring: eight stages clockwise from the top. The current stage is filled,
 * stages already passed in this lap are tinted, and Resilience carries a dashed halo because
 * any stage can drop back to it.
 */
export function LoopRing({
  stage,
  size = 300,
  onSelect,
  selected,
}: {
  stage: LoopStage;
  size?: number;
  onSelect?: (s: LoopStage) => void;
  selected?: LoopStage | null;
}) {
  const m = useT();
  const current = index(stage);
  const currentName = stageName(m, LOOP_STAGES[current]?.key ?? stage);
  // Wider than tall so the side labels (Motivation, Acceleration) never clip.
  const w = 380;
  const h = 300;
  const c = h / 2;
  const cx = w / 2;
  const r = 90;
  const pos = (i: number, radius = r) => {
    const a = ((-90 + 45 * i) * Math.PI) / 180;
    return { x: cx + radius * Math.cos(a), y: c + radius * Math.sin(a), cos: Math.cos(a) };
  };
  const circumference = 2 * Math.PI * r;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      style={{ maxWidth: size * 1.25 }}
      className="mx-auto block"
      role="img"
      aria-label={m.loop.ringLabel(currentName)}
    >
      <circle cx={cx} cy={c} r={r} fill="none" stroke="var(--line)" strokeWidth={2} />
      <circle
        cx={cx}
        cy={c}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeOpacity={0.55}
        strokeWidth={2}
        strokeDasharray={`${(circumference * current) / 8} ${circumference}`}
        transform={`rotate(-90 ${cx} ${c})`}
        style={{ transition: "stroke-dasharray 900ms ease" }}
      />
      {LOOP_STAGES.map((s, i) => {
        const p = pos(i);
        const l = pos(i, r + 18);
        const on = i === current;
        const passed = i < current;
        const anchor = Math.abs(l.cos) < 0.2 ? "middle" : l.cos > 0 ? "start" : "end";
        const isSel = selected === s.key;
        return (
          <g
            key={s.key}
            onClick={onSelect ? () => onSelect(s.key) : undefined}
            style={onSelect ? { cursor: "pointer" } : undefined}
            role={onSelect ? "button" : undefined}
            aria-label={onSelect ? stageName(m, s.key) : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onKeyDown={onSelect ? (e) => (e.key === "Enter" || e.key === " ") && onSelect(s.key) : undefined}
          >
            {s.key === "resilience" && <circle cx={p.x} cy={p.y} r={15} fill="none" stroke="var(--accent)" strokeOpacity={0.6} strokeDasharray="2 4" />}
            <circle
              cx={p.x}
              cy={p.y}
              r={on ? 10 : 7}
              fill={on ? "var(--accent)" : passed ? "color-mix(in srgb, var(--accent) 35%, var(--surface))" : "var(--surface)"}
              stroke={on || passed || isSel ? "var(--accent)" : "var(--line)"}
              strokeWidth={2}
            />
            <text x={l.x} y={l.y + 4} textAnchor={anchor} fontSize={12} fontWeight={on ? 700 : 500} className={on || isSel ? "fill-zinc-100" : "fill-zinc-500"}>
              {stageName(m, s.key)}
            </text>
          </g>
        );
      })}
      <text x={cx} y={c - 4} textAnchor="middle" fontSize={11} letterSpacing={1.5} className="fill-zinc-500" style={{ textTransform: "uppercase" }}>
        {m.loop.now}
      </text>
      <text x={cx} y={c + 18} textAnchor="middle" fontSize={18} fontWeight={700} className="fill-zinc-100">
        {currentName}
      </text>
    </svg>
  );
}

/** Compact loop for the Today screen: eight dots on a line, the current one named. Links to Journey. */
export function LoopStrip({ stage }: { stage: LoopStage }) {
  const m = useT();
  const current = index(stage);
  const currentName = stageName(m, LOOP_STAGES[current]?.key ?? stage);
  return (
    <Link href="/journey" className="group flex items-center gap-3" aria-label={m.loop.stripLabel(currentName)}>
      <span className="relative flex flex-1 items-center justify-between" aria-hidden>
        <span className="absolute inset-x-1 top-1/2 h-px -translate-y-1/2 bg-line" />
        <span
          className="absolute left-1 top-1/2 h-px -translate-y-1/2 bg-accent/60 transition-[width] duration-700"
          style={{ width: `calc((100% - 0.5rem) * ${current / 7})` }}
        />
        {LOOP_STAGES.map((s, i) => (
          <span
            key={s.key}
            className={`relative rounded-full border ${
              i === current ? "h-3 w-3 border-accent bg-accent" : i < current ? "h-2 w-2 border-accent/60 bg-accent/40" : "h-2 w-2 border-line bg-surface"
            }`}
          />
        ))}
      </span>
      <span className="shrink-0 text-xs font-semibold text-zinc-200 group-hover:text-accent">{currentName}</span>
    </Link>
  );
}
