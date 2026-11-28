import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { formatMinutes } from "@habit-fire/core";
import { api, type TodayState } from "../lib/api";
import { clock, useFocus, type FocusPhase } from "../lib/focus";
import { colors } from "../lib/theme";

const LENGTHS = [15, 25, 30, 45, 50, 60, 90];
const PHASE_LABEL: Record<FocusPhase, string> = { focus: "FOCUS", short: "SHORT BREAK", long: "LONG BREAK" };
const TICKS = 60;
const RING = 250;

/** Dial of tick marks; lit ticks show the time left in the block (no SVG dependency needed). */
function Dial({ progress, phase, children }: { progress: number; phase: FocusPhase; children: React.ReactNode }) {
  const lit = Math.round(Math.max(0, Math.min(1, progress)) * TICKS);
  const color = phase === "focus" ? colors.ember : colors.inferno;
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
              backgroundColor: i < lit ? color : colors.slag,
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
    <ScrollView style={{ flex: 1, backgroundColor: colors.obsidian }} contentContainerStyle={styles.content}>
      <Text style={[styles.phase, isBreak && { color: colors.inferno }]}>{t ? PHASE_LABEL[t.phase] : "READY"}</Text>
      <Text style={styles.title} numberOfLines={2}>
        {t?.target?.title ?? "Free focus"}
      </Text>

      <Dial progress={t ? f.remaining / t.plannedSec : 1} phase={t?.phase ?? "focus"}>
        <Text style={[styles.time, isBreak && { color: colors.inferno }]}>{clock(t ? f.remaining : 25 * 60)}</Text>
        <Text style={styles.muted}>{f.running ? "running" : t?.startedAt ? "paused" : "ready"}</Text>
      </Dial>

      {t && ready && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }}>
          {LENGTHS.map((m) => (
            <Pressable key={m} onPress={() => f.setMinutes(m)} style={[styles.chip, t.plannedSec === m * 60 && styles.chipOn]}>
              <Text style={[styles.chipText, t.plannedSec === m * 60 && { color: colors.ember }]}>{m}m</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={styles.controls}>
        {t ? (
          <>
            <Pressable style={styles.round} onPress={f.stop} accessibilityLabel="Stop">
              <Text style={styles.roundText}>■</Text>
            </Pressable>
            <Pressable
              style={[styles.big, isBreak && { backgroundColor: colors.inferno }]}
              onPress={f.running ? f.pause : f.resume}
              accessibilityLabel={f.running ? "Pause" : "Start"}
            >
              <Text style={styles.bigText}>{f.running ? "❚❚" : "▶"}</Text>
            </Pressable>
            <Pressable style={styles.round} onPress={f.skip} accessibilityLabel="Skip">
              <Text style={styles.roundText}>⏭</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.big} onPress={() => f.start(null, 25)} accessibilityLabel="Start free focus">
            <Text style={styles.bigText}>▶</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>TODAY</Text>
          <Text style={styles.text}>
            {f.summary?.pomodoros ?? 0} 🍅 · {formatMinutes(Math.round((f.summary?.seconds ?? 0) / 60))}
          </Text>
        </View>
        {t && t.cycle > 0 && <Text style={[styles.muted, { marginTop: 6 }]}>This run: {"🍅".repeat(Math.min(t.cycle, 8))}</Text>}
      </View>

      <View style={{ gap: 8, alignSelf: "stretch" }}>
        <Text style={styles.label}>FOCUS ON…</Text>
        {targets.length === 0 && <Text style={styles.muted}>Nothing left for today. Start a free focus above.</Text>}
        {targets.map((q) => {
          const active = t?.target?.id === q.id;
          const done = f.summary?.byEntity[`${q.kind}:${q.id}`]?.pomodoros ?? q.completedPomodoros;
          return (
            <Pressable
              key={`${q.kind}:${q.id}`}
              style={[styles.row, active && { borderColor: colors.ember }]}
              onPress={() => f.start({ kind: q.kind, id: q.id, title: q.title }, q.pomodoroMinutes)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.text} numberOfLines={1}>
                  {q.kind === "habit" ? "🔁 " : "☑ "}
                  {q.title}
                </Text>
                <Text style={styles.meta}>
                  {q.pomodoroMinutes} min · {done}
                  {q.estimatedPomodoros > 0 ? `/${q.estimatedPomodoros}` : ""} 🍅
                </Text>
              </View>
              <Text style={{ color: active ? colors.ember : colors.dim, fontSize: 18 }}>{active ? "⏱" : "▶"}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.muted, { textAlign: "center" }]}>Full pomodoros count toward the task. Stopping after a minute still saves the focus time; on duration habits it adds minutes.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 18, alignItems: "center", paddingBottom: 48 },
  phase: { color: colors.ember, fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { color: colors.text, fontSize: 18, fontWeight: "700", textAlign: "center" },
  time: { color: colors.text, fontSize: 56, fontWeight: "800", fontVariant: ["tabular-nums"] },
  muted: { color: colors.muted, fontSize: 12 },
  text: { color: colors.text, fontSize: 15 },
  meta: { color: colors.dim, fontSize: 11, marginTop: 2 },
  label: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  controls: { flexDirection: "row", alignItems: "center", gap: 24 },
  round: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.slag, backgroundColor: colors.forge, alignItems: "center", justifyContent: "center" },
  roundText: { color: colors.text, fontSize: 18 },
  big: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.ember, alignItems: "center", justifyContent: "center" },
  bigText: { color: colors.obsidian, fontSize: 28, fontWeight: "900" },
  chip: { borderWidth: 1, borderColor: colors.slag, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { borderColor: colors.ember, backgroundColor: "rgba(255,107,44,0.15)" },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  card: { alignSelf: "stretch", backgroundColor: colors.forge, borderColor: colors.slag, borderWidth: 1, borderRadius: 14, padding: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.forge,
    borderColor: colors.slag,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
