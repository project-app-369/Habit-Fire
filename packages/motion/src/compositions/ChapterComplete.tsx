import { ease } from "../easing";
import { interpolate, useCurrentFrame } from "remotion";
import { Confetti, Rings } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C, BODY_FONT } from "../theme";

export type ChapterCompleteProps = {
  title: string;
  colors?: string[];
  backdrop?: boolean;
  heading?: string;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const STAGES = 8;

/**
 * The growth loop draws itself stage by stage in the chapter's trait colours. The last stage
 * (goal achieved) lands with a pulse, then the ring keeps going back to the start: the next chapter.
 */
export function ChapterComplete({ title, colors = [C.accent], backdrop, heading }: ChapterCompleteProps) {
  const palette = colors.length > 0 ? colors : [C.accent];
  return (
    <Stage backdrop={backdrop}>
      <LoopRing colors={palette} />
      <Rings color={palette[0]} start={30} count={2} />
      <Confetti colors={[...palette, C.coin]} seed="chapter" start={32} count={26} />
      <Title text={heading ?? "Chapter complete"} sub={title} start={30} size={54} />
    </Stage>
  );
}

function LoopRing({ colors }: { colors: string[] }) {
  const frame = useCurrentFrame();
  const size = 300;
  const r = 118;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  // 0 → 1 over the first 28 frames: the ring fills to the final stage.
  const fill = interpolate(frame, [2, 28], [0, (STAGES - 1) / STAGES], { ...clamp, easing: ease("inOut") });
  // Then a short "next chapter" sweep closes the circle.
  const close = interpolate(frame, [44, 60], [0, 1 / STAGES], { ...clamp, easing: ease("out") });
  const land = interpolate(frame, [26, 32, 40], [0, 1.35, 1], clamp);
  const gradientId = "chapter-ring";
  return (
    <div style={{ position: "absolute", left: "50%", top: "40%", width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            {colors.map((c, i) => (
              <stop key={c + i} offset={colors.length === 1 ? 0 : i / (colors.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={C.line} strokeWidth={6} />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={`${circumference * (fill + close)} ${circumference}`}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
        {Array.from({ length: STAGES }, (_, i) => {
          const a = (-90 + (360 / STAGES) * i) * (Math.PI / 180);
          const x = cx + r * Math.cos(a);
          const y = cy + r * Math.sin(a);
          const reached = fill + close >= i / STAGES - 0.001;
          const last = i === STAGES - 1;
          const color = colors[i % colors.length]!;
          const s = last ? 14 * land : reached ? 9 : 7;
          return <circle key={i} cx={x} cy={y} r={Math.max(0, s)} fill={reached ? color : C.surface} stroke={reached ? color : C.line} strokeWidth={2} />;
        })}
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: BODY_FONT,
          fontWeight: 600,
          fontSize: 22,
          letterSpacing: 2,
          textTransform: "uppercase",
          color: C.muted,
          opacity: interpolate(frame, [46, 56], [0, 1], clamp),
        }}
      >
        Next chapter
      </div>
    </div>
  );
}
