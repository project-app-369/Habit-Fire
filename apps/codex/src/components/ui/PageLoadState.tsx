"use client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { RotateCcw } from "lucide-react";
import { LoadingSkeleton } from "./LoadingSkeleton";

export function PageLoadState({ error, variant }: { error?: string; variant?: "traits" | "journey" | "overview" | "today" }) {
  const { localeTag, t } = useLocale();
  if (!error)
    return (
      <LoadingSkeleton variant={variant} />
    );
  return (
    <div className="card flex flex-col items-start gap-3 p-5" role="alert">
      <p>
        {localeTag.startsWith("vi")
          ? "Chưa tải được dữ liệu. Vui lòng thử lại."
          : "Could not load this page. Please try again."}
      </p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => window.location.reload()}
      >
        <RotateCcw size={16} aria-hidden />
        {t("Retry")}
      </button>
    </div>
  );
}
