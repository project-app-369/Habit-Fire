import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { api, newKey, type CompletionResult, type ProgressResult, type QueueItem, type TodayState } from "../lib/api";
import { colors, type, radius } from "../lib/theme";
import { useRouter } from "expo-router";
import { useFocus } from "../lib/focus";
import { EFFORT_LABEL, LOOP_STAGES, getTrait, type Effort } from "@habit-fire/core";

const BUCKETS = [
  { key: "morning", label: "Morning" },
  { key: "afternoon", label: "Afternoon" },
  { key: "evening", label: "Evening" },
  { key: "anytime", label: "Anytime" },
];

export default function TodayScreen() {
  const [state, setState] = useState<TodayState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [quick, setQuick] = useState("");

  const load = useCallback(async () => {
    try {
      setState(await api<TodayState>("/api/state"));
    } catch (err) {
      Alert.alert("Could not load", (err as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function flash(text: string) {
    setBanner(text);
    setTimeout(() => setBanner(null), 2500);
  }

  function celebrate(res: CompletionResult) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const extras = [
      ...res.traitGains.map((g) => (g.evolvedTo ? `${g.name} evolved to ${g.evolvedTo.name}` : g.leveledUp ? `${g.name} level ${g.level}` : `${g.name} +${g.xp}`)),
      res.momentumMultiplier > 1 ? `momentum x${res.momentumMultiplier}` : null,
      ...res.questsCompleted.map((q) => `quest: ${q.title}`),
      ...res.badgesUnlocked.map((b) => `badge: ${b.name}`),
      res.leveledUp ? `Level ${res.level}!` : null,
      res.comeback ? `welcome back after ${res.comeback.daysAway} days` : null,
      res.chapterGoalReached ? `chapter goal reached: ${res.chapterGoalReached.title}` : null,
    ].filter(Boolean);
    flash(`+${res.xpAwarded} XP · +${res.coinsAwarded} coins${extras.length ? `  ·  ${extras.join(" · ")}` : ""}`);
  }

  async function toggle(item: QueueItem, minimum = false) {
    if (busy) return;
    setBusy(item.id);
    try {
      if (item.done) {
        await api("/api/completions", { method: "DELETE", body: { entityType: item.kind, entityId: item.id } });
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else {
        celebrate(
          await api<CompletionResult>("/api/completions", {
            body: { entityType: item.kind, entityId: item.id, idempotencyKey: newKey(), isMinimum: minimum },
          }),
        );
      }
      await load();
    } catch (err) {
      Alert.alert("Oops", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function progress(item: QueueItem, delta: number) {
    if (busy) return;
    setBusy(item.id);
    try {
      const res = await api<ProgressResult>(`/api/habits/${item.id}/progress`, { body: { delta } });
      void Haptics.selectionAsync();
      if (res.completion) celebrate(res.completion);
      await load();
    } catch (err) {
      Alert.alert("Oops", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function addTask() {
    const title = quick.trim();
    if (!title) return;
    setQuick("");
    await api("/api/tasks", { body: { title, status: "today" } }).catch((e) => Alert.alert("Oops", e.message));
    await load();
  }

  if (!state) {
    return (
      <View style={styles.screen}>
        <Text style={styles.muted}>Loading your day…</Text>
      </View>
    );
  }

  const { day, profile } = state;
  const training = state.traits.filter((t) => state.queue.some((q) => q.traits.includes(t.key)));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {banner && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      )}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>TODAY&apos;S RHYTHM</Text>
              <Text style={styles.stage}>{day.label}</Text>
              <Text style={styles.muted}>
                {day.completedCount}/{day.dueCount} done{day.xpMultiplier > 1 ? ` · XP x${day.xpMultiplier}` : ""}
              </Text>
            </View>
            <Text style={[styles.stat, { fontSize: 22 }]}>{Math.round(day.ratio * 100)}%</Text>
          </View>
          <View style={{ marginTop: 14 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>Level {profile.level.level}</Text>
              <Text style={styles.muted}>
                {profile.level.currentLevelXp} / {profile.level.nextLevelXp} XP
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(profile.level.progress * 100)}%` }]} />
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 12 }]}>
            <Text style={styles.stat}>{state.streakIncludingToday}d streak</Text>
            <Text style={[styles.stat, { color: colors.coin }]}>{profile.coins} coins</Text>
            <Text style={[styles.stat, { color: colors.info }]}>{profile.streakShields} shields</Text>
          </View>
        </View>

        <LoopCard state={state} busy={busy !== null} onComplete={toggle} onChanged={load} />

        {training.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.label}>TRAINING TODAY</Text>
            {training.map((t) => {
              const def = getTrait(t.key)!;
              return (
                <View key={t.key} style={{ marginTop: 10 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { color: def.color }]}>{def.short}</Text>
                    <Text style={styles.muted}>
                      Lv {t.level} · {t.tierName}
                      {t.gated ? " · at gate" : ""}
                    </Text>
                  </View>
                  <View style={[styles.track, { height: 5 }]}>
                    <View style={[styles.fill, { width: `${Math.round(t.progress * 100)}%`, backgroundColor: def.color }]} />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {state.quests.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.label}>QUESTS</Text>
            {state.quests.map((q) => (
              <View key={q.id} style={{ marginTop: 8, opacity: q.completed ? 0.55 : 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.text, { flex: 1 }, q.questType === "weekly" && { fontWeight: "700" }]}>
                    {q.completed ? "✓ " : ""}
                    {q.title}
                  </Text>
                  <Text style={styles.muted}>
                    {q.progressCount}/{q.targetCount}
                  </Text>
                </View>
                <View style={[styles.track, { height: 5 }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${(q.progressCount / q.targetCount) * 100}%`, backgroundColor: (q.trait && getTrait(q.trait)?.color) || colors.coin },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {BUCKETS.map((b) => {
          const items = state.queue.filter((q) => q.kind === "habit" && q.timeBucket === b.key);
          if (items.length === 0) return null;
          return (
            <View key={b.key} style={{ gap: 8 }}>
              <Text style={styles.section}>{b.label.toUpperCase()}</Text>
              {items.map((item) => (
                <Row key={item.id} item={item} busy={busy === item.id} onToggle={toggle} onProgress={progress} />
              ))}
            </View>
          );
        })}

        <View style={{ gap: 8 }}>
          <Text style={styles.section}>TASKS</Text>
          {state.queue
            .filter((q) => q.kind === "task")
            .map((item) => (
              <Row key={item.id} item={item} busy={busy === item.id} onToggle={toggle} onProgress={progress} />
            ))}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              style={styles.input}
              placeholder="Add a task for today…"
              placeholderTextColor={colors.dim}
              value={quick}
              onChangeText={setQuick}
              onSubmitEditing={addTask}
              returnKeyType="done"
            />
            <Pressable style={styles.addBtn} onPress={addTask}>
              <Text style={{ color: colors.bg, fontWeight: "800", fontSize: 18 }}>+</Text>
            </Pressable>
          </View>
        </View>
        <Text style={[styles.muted, { textAlign: "center", marginTop: 8 }]}>Plan tasks in the Tasks tab and run pomodoros in Focus. Edit habits on the web app.</Text>
      </ScrollView>
    </View>
  );
}

function Row({
  item,
  busy,
  onToggle,
  onProgress,
}: {
  item: QueueItem;
  busy: boolean;
  onToggle: (i: QueueItem, minimum?: boolean) => void;
  onProgress: (i: QueueItem, d: number) => void;
}) {
  const measured = item.kind === "habit" && item.trackingType !== "binary";
  const step = item.trackingType === "duration" ? 5 : 1;
  const focus = useFocus();
  const router = useRouter();
  const running = focus.timer?.target?.id === item.id;
  return (
    <View style={[styles.row, item.done && { opacity: 0.55 }]}>
      <Pressable style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }} onPress={() => onToggle(item)} disabled={busy}>
        <View style={[styles.check, item.done && styles.checkOn]}>{item.done && <Text style={{ color: colors.bg, fontWeight: "900" }}>✓</Text>}</View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, item.done && { textDecorationLine: "line-through" }]} numberOfLines={1}>
            {item.icon ? `${item.icon} ` : ""}
            {item.isMit ? "⭐ " : ""}
            {item.title}
          </Text>
          <Text style={styles.meta}>
            {[...item.traits.map((t) => getTrait(t)?.short ?? t), EFFORT_LABEL[item.effort as Effort] ?? item.effort].join(" · ").toUpperCase()}
            {measured ? ` · ${item.progressValue}/${item.targetValue}` : ""}
            {item.habitStreak > 0 ? ` · ${item.habitStreak}d` : ""}
          </Text>
        </View>
      </Pressable>
      {measured && !item.done && (
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Pressable style={styles.small} onPress={() => onProgress(item, -step)} disabled={busy || item.progressValue <= 0}>
            <Text style={styles.text}>−</Text>
          </Pressable>
          <Pressable style={styles.small} onPress={() => onProgress(item, step)} disabled={busy}>
            <Text style={styles.text}>+</Text>
          </Pressable>
        </View>
      )}
      {!item.done && (
        <Pressable
          style={styles.small}
          accessibilityLabel={running ? "Open timer" : "Start focus"}
          onPress={() => {
            if (!running) focus.start({ kind: item.kind, id: item.id, title: item.title }, item.pomodoroMinutes);
            router.navigate("/focus");
          }}
        >
          <Text style={{ color: running ? colors.accent : colors.muted }}>{running ? "⏱" : "▶"}</Text>
        </Pressable>
      )}
      {item.kind === "habit" && item.minimumValue != null && !item.done && (
        <Pressable style={styles.small} onPress={() => onToggle(item, true)} disabled={busy}>
          <Text style={[styles.meta, { color: colors.coin }]}>Min</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The growth loop: current stage, and the one thing it asks for (comeback, next small step, or a prompt). */
function LoopCard({ state, busy, onComplete, onChanged }: { state: TodayState; busy: boolean; onComplete: (item: QueueItem, minimum?: boolean) => void; onChanged: () => void }) {
  const loop = state.loop;
  const index = LOOP_STAGES.findIndex((s) => s.key === loop.stage);
  const step = loop.nextStep ? state.queue.find((q) => q.kind === loop.nextStep!.kind && q.id === loop.nextStep!.id) : undefined;

  async function plan(habitId: string) {
    try {
      await api("/api/comeback", { body: { habitId, inDays: 1 } });
      void Haptics.selectionAsync();
      onChanged();
    } catch (err) {
      Alert.alert("Oops", (err as Error).message);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flex: 1 }}>
          {LOOP_STAGES.map((s, i) => (
            <View
              key={s.key}
              style={{
                width: i === index ? 12 : 8,
                height: i === index ? 12 : 8,
                borderRadius: 999,
                backgroundColor: i <= index ? colors.accent : colors.bg,
                opacity: i < index ? 0.45 : 1,
                borderWidth: 1,
                borderColor: i <= index ? colors.accent : colors.line,
              }}
            />
          ))}
        </View>
        <Text style={styles.bold}>{LOOP_STAGES[index]?.name}</Text>
      </View>

      {loop.stage === "resilience" ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={styles.bold}>{loop.slip.reason === "streak_lost" ? "The streak paused. You didn't." : `${loop.slip.daysAway} days away. Welcome back.`}</Text>
          <Text style={styles.muted}>Everything you built is still here. One minimum version rebuilds the rhythm.</Text>
          {loop.slip.habits.map((h) => {
            const item = state.queue.find((q) => q.kind === "habit" && q.id === h.id);
            return (
              <View key={h.id} style={styles.rowBetween}>
                <Text style={[styles.text, { flex: 1 }]} numberOfLines={1}>
                  {h.title}
                </Text>
                <Pressable style={styles.small} onPress={() => plan(h.id)}>
                  <Text style={styles.muted}>Tomorrow</Text>
                </Pressable>
                {item && !item.done && (
                  <Pressable style={[styles.small, { backgroundColor: colors.accent, borderColor: colors.accent }]} disabled={busy} onPress={() => onComplete(item, h.minimumValue != null)}>
                    <Text style={{ color: colors.bg, fontWeight: "700" }}>{h.minimumValue != null ? "Minimum" : "Do it"}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      ) : loop.stage === "inspiration" || loop.stage === "aspiration" || loop.stage === "achievement" ? (
        <View style={{ marginTop: 12, gap: 4 }}>
          <Text style={styles.bold}>
            {loop.stage === "inspiration" ? "Start with what moves you" : loop.stage === "aspiration" ? "Who are you becoming?" : `Goal reached: ${loop.chapter?.title ?? ""}`}
          </Text>
          <Text style={styles.muted}>
            {loop.stage === "achievement" ? "Review the chapter in the web app to close it and open the next." : "Save inspirations and start a chapter on the Journey page in the web app."}
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: 12, gap: 8 }}>
          {loop.chapter && (
            <View>
              <View style={styles.rowBetween}>
                <Text style={styles.text} numberOfLines={1}>
                  {loop.chapter.title}
                </Text>
                <Text style={styles.muted}>
                  {loop.chapter.progress.value}/{loop.chapter.progress.target}
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(loop.chapter.progress.ratio * 100)}%` }]} />
              </View>
              {loop.stage === "motivation" && loop.chapter.why ? <Text style={[styles.muted, { marginTop: 6 }]}>Why: {loop.chapter.why}</Text> : null}
            </View>
          )}
          {step ? (
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>NEXT SMALL STEP</Text>
                <Text style={styles.text} numberOfLines={1}>
                  {step.title}
                </Text>
              </View>
              {(step.kind === "task" || step.trackingType === "binary") && (
                <Pressable style={[styles.small, { backgroundColor: colors.accent, borderColor: colors.accent }]} disabled={busy} onPress={() => onComplete(step)}>
                  <Text style={{ color: colors.bg, fontWeight: "700" }}>Done</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Text style={styles.muted}>Everything planned is done.</Text>
          )}
        </View>
      )}
      {loop.inspiration && loop.stage !== "inspiration" ? (
        <Text style={[styles.muted, { marginTop: 12, fontStyle: "italic" }]}>
          “{loop.inspiration.text}”{loop.inspiration.author ? ` · ${loop.inspiration.author}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 16 },
  label: { ...type.eyebrow },
  stage: { color: colors.accent, fontSize: 20, fontWeight: "800" },
  text: { color: colors.text, fontSize: 15 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { ...type.muted },
  meta: { ...type.meta, marginTop: 2 },
  stat: { color: colors.text, fontWeight: "700", fontSize: 15 },
  section: { ...type.eyebrow },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  track: { height: 8, backgroundColor: colors.bg, borderRadius: 999, overflow: "hidden", marginTop: 6 },
  fill: { height: "100%", backgroundColor: colors.accent },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  small: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 6 },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.control,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addBtn: { backgroundColor: colors.accent, borderRadius: radius.control, width: 46, alignItems: "center", justifyContent: "center" },
  banner: {
    position: "absolute",
    top: 8,
    left: 16,
    right: 16,
    zIndex: 10,
    backgroundColor: colors.surface,
    borderColor: colors.coin,
    borderWidth: 1,
    borderRadius: radius.control,
    padding: 10,
  },
  bannerText: { color: colors.coin, fontWeight: "700", textAlign: "center" },
});
