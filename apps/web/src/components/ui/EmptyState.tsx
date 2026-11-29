import type { ReactNode } from "react";
import { GameArt } from "../GameArt";

/**
 * The one empty state used on every tab: a low-poly model, a pixel-font title, one line of help
 * and an optional action. Pass `art` as a manifest key, or `artNode` for a custom arrangement.
 */
export function EmptyState({
  art,
  artNode,
  title,
  children,
  action,
  className = "",
}: {
  art?: string;
  artNode?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`card empty ${className}`}>
      {artNode ?? (art && <GameArt name={art} size={88} />)}
      <p className="empty-title">{title}</p>
      {children && <p className="max-w-sm">{children}</p>}
      {action}
    </div>
  );
}
