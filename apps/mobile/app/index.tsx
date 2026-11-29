import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { api, newKey, type CompletionResult, type ProgressResult, type QueueItem, type TodayState } from "../lib/api";
import { colors } from "../lib/theme";
import { useRouter } from "expo-router";
import { useFocus } from "../lib/focus";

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
      res.comboMultiplier > 1 ? `combo x${res.comboMultiplier}` : null,
      ...res.questsCompleted.map((q) => `quest: ${q.title}`),
      ...res.achievementsUnlocked.map((a) => `achievement: ${a.name}`),
      res.leveledUp ? `LEVEL ${res.level}!` : null,
    ].filter(Boolean);
    flash(`+${res.xpAwarded} XP · +${res.sparksAwarded} ✦${extras.length ? `  ·  ${extras.join(" · ")}` : ""}`);
  }

  async function toggle(item: QueueItem, stoke = false) {
    if (busy) return;
    setBusy(item.id);
    try {
      if (item.done) {
        await api("/api/completions", { method: "DELETE", body: { entityType: item.kind, entityId: item.id } });
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else {
        celebrate(
          await api<CompletionResult>("/api/completions", {
            body: { entityType: item.kind, entityId: item.id, idempotencyKey: newKey(), isStokeFallback: stoke },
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
        <Text style={styles.muted}>Lighting the forge…</Text>
      </View>
    );
  }

  const { flame, profile } = state;
  const inferno = flame.stage === "inferno";

  return (
    <View style={{ flex: 1, backgroundColor: colors.obsidian }}>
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
            tintColor={colors.ember}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={styles.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Text style={{ fontSize: 22 + flame.ratio * 30, color: inferno ? colors.inferno : profile.flameSkin.colors.core }}>
              {flame.stage === "cold_ash" ? "🪨" : inferno ? "💙" : "🔥"}
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>FLAME STAGE</Text>
              <Text style={[styles.stage, inferno && { color: colors.inferno }]}>{flame.label}</Text>
              <Text style={styles.muted}>
                {flame.completedCount}/{flame.dueCount} · {Math.round(flame.ratio * 100)}% ignited
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 14 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>⚡ LVL {profile.level.level}</Text>
              <Text style={styles.muted}>
                {profile.level.currentLevelXp} / {profile.level.nextLevelXp} XP
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(profile.level.progress * 100)}%` }]} />
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 12 }]}>
            <Text style={styles.stat}>🔥 {state.streakIncludingToday}d</Text>
            <Text style={styles.stat}>✦ {profile.sparksBalance}</Text>
            <Text style={styles.stat}>🛡 {profile.streakShields}</Text>
          </View>
        </View>

        {state.quests.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.label}>QUESTS</Text>
            {state.quests.map((q) => (
              <View key={q.id} style={{ marginTop: 8, opacity: q.completed ? 0.55 : 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.text, { flex: 1 }, q.questType === "weekly_boss" && { color: colors.ember, fontWeight: "700" }]}>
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
                      { width: `${(q.progressCount / q.targetCount) * 100}%`, backgroundColor: q.questType === "weekly_boss" ? "#EF4444" : colors.gold },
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
              <Text style={{ color: colors.obsidian, fontWeight: "800", fontSize: 18 }}>+</Text>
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
  onToggle: (i: QueueItem, stoke?: boolean) => void;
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
        <View style={[styles.check, item.done && styles.checkOn]}>{item.done && <Text style={{ color: colors.obsidian, fontWeight: "900" }}>✓</Text>}</View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, item.done && { textDecorationLine: "line-through" }]} numberOfLines={1}>
            {item.icon ? `${item.icon} ` : ""}
            {item.isMit ? "⭐ " : ""}
            {item.title}
          </Text>
          <Text style={styles.meta}>
            {item.attribute.toUpperCase()} · {item.tier.toUpperCase()}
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
          <Text style={{ color: running ? colors.ember : colors.muted }}>{running ? "⏱" : "▶"}</Text>
        </Pressable>
      )}
      {item.kind === "habit" && item.stokeValue != null && !item.done && (
        <Pressable style={styles.small} onPress={() => onToggle(item, true)} disabled={busy}>
          <Text style={[styles.meta, { color: colors.gold }]}>Stoke</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.obsidian, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  card: { backgroundColor: colors.forge, borderColor: colors.slag, borderWidth: 1, borderRadius: 14, padding: 16 },
  label: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  stage: { color: colors.ember, fontSize: 20, fontWeight: "800" },
  text: { color: colors.text, fontSize: 15 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 12 },
  meta: { color: colors.dim, fontSize: 11, marginTop: 2 },
  stat: { color: colors.text, fontWeight: "700", fontSize: 15 },
  section: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  track: { height: 8, backgroundColor: colors.obsidian, borderRadius: 999, overflow: "hidden", marginTop: 6 },
  fill: { height: "100%", backgroundColor: colors.ember },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.forge,
    borderColor: colors.slag,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: "#52525B", alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.ember, borderColor: colors.ember },
  small: { borderWidth: 1, borderColor: colors.slag, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  input: {
    flex: 1,
    backgroundColor: colors.forge,
    borderColor: colors.slag,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addBtn: { backgroundColor: colors.ember, borderRadius: 10, width: 46, alignItems: "center", justifyContent: "center" },
  banner: {
    position: "absolute",
    top: 8,
    left: 16,
    right: 16,
    zIndex: 10,
    backgroundColor: colors.forge,
    borderColor: colors.gold,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  bannerText: { color: colors.gold, fontWeight: "700", textAlign: "center" },
});
