"use client";
import { useEffect, useState } from "react";
import { api, type ProfileData } from "@/lib/api";
import { AscendAvatar } from "./Crystal";

export function CharacterProfile() {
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
      <AscendAvatar size={128} />
      <h2>
        {data.user.displayName} · Level {data.profile.level.level}
      </h2>
      <span className="ascend-level-tag">
        {trained ? `${trained.key} build` : "Hành trình mới bắt đầu"}
      </span>
      <p>
        Nhân vật đại diện cho bạn.
        <br />
        Chỉ số được xây bằng hành động thật.
      </p>
    </div>
  );
}
