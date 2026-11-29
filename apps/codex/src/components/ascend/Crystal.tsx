"use client";
import { useId } from "react";

/** Faceted identity mark; decorative, independent of earned XP. */
export function Crystal({
  className = "",
  size = 96,
}: {
  className?: string;
  size?: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 100 140"
      width={size}
      height={size * 1.4}
      className={`ascend-crystal ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f9e1ff" />
          <stop offset=".5" stopColor="#c17aff" />
          <stop offset="1" stopColor="#7138c1" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#f5caff" />
          <stop offset="1" stopColor="#a653ed" />
        </linearGradient>
      </defs>
      <path
        d="M50 3 90 64 77 105 50 137 22 105 10 64Z"
        fill={`url(#${id}a)`}
        stroke="#e6b7ff"
        strokeWidth="1.3"
      />
      <path d="M50 3 35 55 10 64 50 81Z" fill="#a057d9" />
      <path d="m50 3 15 52 25 9-40 17Z" fill="#d9a1ff" />
      <path d="m35 55 15 26 15-26-15-52Z" fill={`url(#${id}b)`} />
      <path d="m10 64 40 17-28 24Z" fill="#b568ee" />
      <path d="m90 64-40 17 27 24Z" fill="#7c3ebd" />
      <path d="M22 105 50 81l27 24-27 32Z" fill="#a25de0" />
      <path d="m50 81-7 29 7 27 10-32Z" fill="#e3b0ff" />
      <path
        d="m35 55 15 26 15-26M10 64l40 17 40-17M22 105l28-24 27 24"
        fill="none"
        stroke="#f6daff"
        strokeOpacity=".5"
      />
    </svg>
  );
}

export function AscendAvatar({
  className = "",
  size = 112,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <div
      className={`ascend-avatar ${className}`}
      style={{ width: size, height: size }}
    >
      <img src="/ascend/avatar.webp" alt="" width={size} height={size} />
      <span aria-hidden="true">✦</span>
    </div>
  );
}
