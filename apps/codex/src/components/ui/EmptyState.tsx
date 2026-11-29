"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import type { ReactNode } from "react";
import { TraitIcon } from "../art/TraitIcon";
/**
 * The one empty state used on every tab: a line glyph in a dashed ring, a title, one line of
 * help and an optional action. `glyph` is a trait key or badge glyph name from core/art.ts.
 */
export function EmptyState({
  glyph = "radar",
  artNode,
  title,
  children,
  action,
  className = "",
}: {
  glyph?: string;
  artNode?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <div className={`card empty ${className}`}>
      {artNode ?? (
        <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-line text-accent">
          <TraitIcon trait={glyph} size={28} color="currentColor" />
        </span>
      )}
      <p className="empty-title">{<LocaleText text={title} />}</p>
      {children && <p className="max-w-sm">{children}</p>}
      {action}
    </div>
  );
}
