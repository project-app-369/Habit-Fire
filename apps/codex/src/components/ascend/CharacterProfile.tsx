"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useState } from "react";
import { api, type ProfileData } from "@/lib/api";
import { AscendAvatar } from "./Crystal";
import { getTrait } from "@habit-fire/core";
export function CharacterProfile({
  dominantTrait,
}: {
  dominantTrait?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const [data, setData] = useState<ProfileData | null>(null);
  useEffect(() => {
    let alive = true;
    api<ProfileData>("/api/profile")
      .then((v) => {
        if (alive) setData(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!data) return null;
  const trained = [...data.traits]
    .filter((t) => t.xp > 0)
    .sort((a, b) => b.xp - a.xp)[0];
  return (
    <div className="ascend-character">
      <AscendAvatar size={56} />
      <h2>
        {data.user.displayName}
        <LocaleText text={" \u00B7 Level "} />
        {data.profile.level.level}
      </h2>
      <span className="ascend-level-tag">
        {dominantTrait
          ? `${tx(getTrait(dominantTrait)?.short ?? dominantTrait)} · ${tx("dominant")}`
          : trained
            ? `${tx(getTrait(trained.key)?.short ?? "")} · ${tx("build")}`
            : tx("Hành trình mới bắt đầu")}
      </span>
    </div>
  );
}
