"use client";
import { useLocale } from "@/components/i18n/LocaleProvider";

type Variant = "rows" | "habits" | "traits" | "journey" | "today" | "overview";
export function LoadingSkeleton({ variant = "overview", layout = "grid", period = "month" }: { variant?: Variant; layout?: string; period?: string }) {
  const { t } = useLocale();
  const rows = <div className="loading-rows" aria-hidden="true">{[0,1,2].map(i =>
    <div className="loading-row" key={i}><span className="loading-circle" /><div><span className="loading-line" /><span className="loading-line short" /></div></div>
  )}</div>;
  return <div className={`loading-skeleton loading-${variant} loading-layout-${layout} loading-period-${period}`} role="status" aria-label={t("Loading…")} aria-busy="true">
    {variant === "rows" ? rows : variant === "habits" ? <div className="loading-habit-grid" aria-hidden="true">{[0,1,2,3].map(i => <div className="card loading-habit" key={i}><span className="loading-circle" /><span className="loading-line" /><span className="loading-line short" /><div className="loading-calendar" /><span className="loading-line short" /></div>)}</div> : <>
      <div className="card loading-feature" aria-hidden="true"><span className="loading-line short" /><span className="loading-line" />{variant === "traits" ? <div className="loading-radar" /> : variant === "journey" ? <div className="loading-ring" /> : <div className="loading-feature-space" />}</div>
      {variant !== "traits" && rows}
    </>}
  </div>;
}
