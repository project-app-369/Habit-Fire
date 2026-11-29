import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, type TodayState } from "../lib/api";
import { clock, useFocus, type FocusPhase } from "../lib/focus";
import { colors, type, radius } from "../lib/theme";
import { useT } from "../lib/i18n";

const LENGTHS = [15, 25, 30, 45, 50, 60, 90];
const TICKS = 60;
const RING = 250;

/** Dial of tick marks; lit ticks show the time left in the block (no SVG dependency needed). */
function Dial({ progress, phase, children }: { progress: number; phase: FocusPhase; children: React.ReactNode }) {
  const lit = Math.round(Math.max(0, Math.min(1, progress)) * TICKS);
  const color = phase === "focus" ? colors.accent : colors.info;
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      {Array.from({ length: TICKS }, (_, i) => {
        const angle = (i / TICKS) * 2 * Math.PI;
        const r = RING / 2 - 8;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              width: 4,
              height: 14,
              borderRadius: 2,
              backgroundColor: i < lit ? color : colors.border,
              left: RING / 2 - 2 + r * Math.sin(angle),
              top: RING / 2 - 7 - r * Math.cos(angle),
              transform: [{ rotate: `${(i / TICKS) * 360}deg` }],
            }}
          />
        );
      })}
      {children}
    </View>
  );
}

export default function FocusScreen() {
  const f = useFocus();
  const m = useT();
  const [state, setState] = useState<TodayState | null>(null);

  const load = useCallback(() => {
    api<TodayState>("/api/state")
      .then(setState)
      .catch(() => {});
  }, []);

  useFocusEffect(load);
  useEffect(load, [f.version, load]);

  const t = f.timer;
  const isBreak = t ? t.phase !== "focus" : false;
  const ready = !t || (t.phase === "focus" && !t.startedAt);
  const targets = (state?.queue ?? []).filter((q) => !q.done);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <Text style={[styles.phase, isBreak && { color: colors.info }]}>{(t ? m.focus.phase[t.phase] : m.mobile.ready).toLocaleUpperCase()}</Text>
      <Text style={styles.title} numberOfLines={2}>
        {t?.target?.title ?? m.focus.freeFocus}
      </Text>

      <Dial progress={t ? f.remaining / t.plannedSec : 1} phase={t?.phase ?? "focus"}>
        <Text style={[styles.time, isBreak && { color: colors.info }]}>{clock(t ? f.remaining : 25 * 60)}</Text>
        <Text style={styles.muted}>{f.running ? m.focus.running : t?.startedAt ? m.focus.paused : m.focus.ready}</Text>
      </Dial>

      {t && ready && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }}>
          {LENGTHS.map((len) => (
            <Pressable key={len} onPress={() => f.setMinutes(len)} style={[styles.chip, t.plannedSec === len * 60 && styles.chipOn]}>
              <Text style={[styles.chipText, t.plannedSec === len * 60 && { color: colors.accent }]}>{m.common.minutes(len)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={styles.controls}>
        {t ? (
          <>
            <Pressable style={styles.round} onPress={f.stop} accessibilityLabel={m.focus.stop}>
              <Text style={styles.roundText}>■</Text>
            </Pressable>
            <Pressable
              style={[styles.big, isBreak && { backgroundColor: colors.info }]}
              onPress={f.running ? f.pause : f.resume}
              accessibilityLabel={f.running ? m.focus.pause : m.focus.start}
            >
              <Text style={styles.bigText}>{f.running ? "❚❚" : "▶"}</Text>
            </Pressable>
            <Pressable style={styles.round} onPress={f.skip} accessibilityLabel={m.mobile.skip}>
              <Text style={styles.roundText}>⏭</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.big} onPress={() => f.start(null, 25)} accessibilityLabel={m.mobile.startFreeFocus}>
            <Text style={styles.bigText}>▶</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>{m.mobile.today.toLocaleUpperCase()}</Text>
          <Text style={styles.text}>
            {f.summary?.pomodoros ?? 0} 🍅 · {m.common.duration(Math.round((f.summary?.seconds ?? 0) / 60))}
          </Text>
        </View>
        {t && t.cycle > 0 && <Text style={[styles.muted, { marginTop: 6 }]}>{m.mobile.thisRun("🍅".repeat(Math.min(t.cycle, 8)))}</Text>}
      </View>

      <View style={{ gap: 8, alignSelf: "stretch" }}>
        <Text style={styles.label}>{m.mobile.focusOn.toLocaleUpperCase()}</Text>
        {targets.length === 0 && <Text style={styles.muted}>{m.mobile.nothingLeft}</Text>}
        {targets.map((q) => {
          const active = t?.target?.id === q.id;
          const done = f.summary?.byEntity[`${q.kind}:${q.id}`]?.pomodoros ?? q.completedPomodoros;
          return (
            <Pressable
              key={`${q.kind}:${q.id}`}
              style={[styles.row, active && { borderColor: colors.accent }]}
              onPress={() => f.start({ kind: q.kind, id: q.id, title: q.title }, q.pomodoroMinutes)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.text} numberOfLines={1}>
                  {q.icon && !q.icon.startsWith("i:") ? `${q.icon} ` : ""}
                  {q.title}
                </Text>
                <Text style={styles.meta}>
                  {m.common.minutes(q.pomodoroMinutes)} · {done}
                  {q.estimatedPomodoros > 0 ? `/${q.estimatedPomodoros}` : ""} 🍅
                </Text>
              </View>
              <Text style={{ color: active ? colors.accent : colors.dim, fontSize: 18 }}>{active ? "⏱" : "▶"}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.muted, { textAlign: "center" }]}>{m.mobile.focusNote}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 18, alignItems: "center", paddingBottom: 48 },
  phase: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "700",
    textAlign: "center",
  },
  time: {
    color: colors.text,
    fontSize: 56,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  muted: { ...type.muted },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  meta: { ...type.meta, marginTop: 2 },
  label: { ...type.eyebrow },
  controls: { flexDirection: "row", alignItems: "center", gap: 24 },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  roundText: { color: colors.text, fontSize: 18 },
  big: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  bigText: { color: colors.bg, fontSize: 28, fontWeight: "900" },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { borderColor: colors.accent, backgroundColor: "rgba(139,147,255,0.15)" },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  card: { alignSelf: "stretch", backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
