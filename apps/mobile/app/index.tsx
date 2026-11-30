import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { api, newKey, type CompletionResult, type ProgressResult, type QueueItem, type TodayState } from "../lib/api";
import { colors, type, radius } from "../lib/theme";
import { useRouter } from "expo-router";
import { useFocus } from "../lib/focus";
import { LOOP_STAGES, badgeText, effortLabel, getTrait, questTitle, rhythmLabel, stageName, tierName, traitShort, type QuestMetric } from "@habit-fire/core";
import { useT } from "../lib/i18n";
import { syncReasonReminders } from "../lib/reminders";

const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;

export default function TodayScreen() {
  const [state, setState] = useState<TodayState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [quick, setQuick] = useState("");
  const m = useT();

  const load = useCallback(async () => {
    try {
      const next = await api<TodayState>("/api/state");
      setState(next);
      void syncReasonReminders(next.loop.chapter?.why || next.loop.reason?.why).catch(() => {});
    } catch (err) {
      Alert.alert(m.mobile.couldNotLoad, (err as Error).message);
    }
  }, [m]);

  useEffect(() => {
    void load();
  }, [load]);

  function flash(text: string) {
    setBanner(text);
    setTimeout(() => setBanner(null), 2500);
  }

  function celebrate(res: CompletionResult) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const g_ = m.mobile.gain;
    const extras = [
      ...res.traitGains.map((g) => {
        const name = traitShort(m, g.trait);
        return g.evolvedTo ? g_.evolved(name, tierName(m, g.evolvedTo.tier)) : g.leveledUp ? g_.level(name, g.level) : g_.xp(name, g.xp);
      }),
      res.momentumMultiplier > 1 ? g_.momentum(res.momentumMultiplier) : null,
      ...res.questsCompleted.map((q) => g_.quest(questTitle(m, { ...q, metric: q.metric as QuestMetric }))),
      ...res.badgesUnlocked.map((b) => g_.badge(badgeText(m, b).name)),
      res.leveledUp ? g_.levelUp(res.level) : null,
      res.comeback ? g_.comeback(res.comeback.daysAway) : null,
      res.chapterGoalReached ? g_.chapterGoal(res.chapterGoalReached.title) : null,
    ].filter(Boolean);
    flash(`${m.common.plusXp(res.xpAwarded)} · ${m.common.plusCoins(res.coinsAwarded)}${extras.length ? `  ·  ${extras.join(" · ")}` : ""}`);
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
      Alert.alert(m.mobile.oops, (err as Error).message);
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
      Alert.alert(m.mobile.oops, (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function addTask() {
    const title = quick.trim();
    if (!title) return;
    setQuick("");
    await api("/api/tasks", { body: { title, status: "today" } }).catch((e) => Alert.alert(m.mobile.oops, e.message));
    await load();
  }

  if (!state) {
    return (
      <View style={styles.screen}>
        <Text style={styles.muted}>{m.mobile.loadingDay}</Text>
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
              <Text style={styles.label}>{m.today.rhythm.toUpperCase()}</Text>
              <Text style={styles.stage}>{rhythmLabel(m, day.rhythm)}</Text>
              <Text style={styles.muted}>
                {m.today.doneOfShort(day.completedCount, day.dueCount)}
                {day.xpMultiplier > 1 ? ` · ${m.mobile.xpMultiplier(day.xpMultiplier)}` : ""}
              </Text>
            </View>
            <Text style={[styles.stat, { fontSize: 22 }]}>{Math.round(day.ratio * 100)}%</Text>
          </View>
          <View style={{ marginTop: 14 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>{m.common.level(profile.level.level)}</Text>
              <Text style={styles.muted}>
                {profile.level.currentLevelXp} / {profile.level.nextLevelXp} XP
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(profile.level.progress * 100)}%` }]} />
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 12 }]}>
            <Text style={styles.stat}>{m.today.habitStreak(state.streakIncludingToday)}</Text>
            <Text style={[styles.stat, { color: colors.coin }]}>{m.common.coins(profile.coins)}</Text>
            <Text style={[styles.stat, { color: colors.info }]}>{m.mobile.shields(profile.streakShields)}</Text>
          </View>
        </View>

        {state.loop.reason && <ReasonCard reason={state.loop.reason} />}
        <LoopCard state={state} busy={busy !== null} onComplete={toggle} onChanged={load} />

        {training.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.label}>{m.today.trainingToday.toUpperCase()}</Text>
            {training.map((t) => {
              const def = getTrait(t.key)!;
              return (
                <View key={t.key} style={{ marginTop: 10 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { color: def.color }]}>{traitShort(m, t.key)}</Text>
                    <Text style={styles.muted}>
                      {m.common.lv(t.level)} · {tierName(m, t.tier)}
                      {t.gated ? ` · ${m.today.atGate}` : ""}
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
            <Text style={styles.label}>{m.today.quests.toUpperCase()}</Text>
            {state.quests.map((q) => (
              <View key={q.id} style={{ marginTop: 8, opacity: q.completed ? 0.55 : 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.text, { flex: 1 }, q.questType === "weekly" && { fontWeight: "700" }]}>
                    {q.completed ? "✓ " : ""}
                    {questTitle(m, { ...q, metric: q.metric as QuestMetric })}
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
          const items = state.queue.filter((q) => q.kind === "habit" && q.timeBucket === b);
          if (items.length === 0) return null;
          return (
            <View key={b} style={{ gap: 8 }}>
              <Text style={styles.section}>{m.buckets[b].toUpperCase()}</Text>
              {items.map((item) => (
                <Row key={item.id} item={item} busy={busy === item.id} onToggle={toggle} onProgress={progress} />
              ))}
            </View>
          );
        })}

        <View style={{ gap: 8 }}>
          <Text style={styles.section}>{m.today.tasks.toUpperCase()}</Text>
          {state.queue
            .filter((q) => q.kind === "task")
            .map((item) => (
              <Row key={item.id} item={item} busy={busy === item.id} onToggle={toggle} onProgress={progress} />
            ))}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              style={styles.input}
              placeholder={m.today.addTaskPlaceholder}
              placeholderTextColor={colors.dim}
              value={quick}
              onChangeText={setQuick}
              onSubmitEditing={addTask}
              returnKeyType="done"
            />
            <Pressable style={styles.addBtn} onPress={addTask} accessibilityLabel={m.today.addTask}>
              <Text style={{ color: colors.bg, fontWeight: "800", fontSize: 18 }}>+</Text>
            </Pressable>
          </View>
        </View>
        <Text style={[styles.muted, { textAlign: "center", marginTop: 8 }]}>{m.mobile.todayFooter}</Text>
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
  const step = 1;
  const focus = useFocus();
  const router = useRouter();
  const running = focus.timer?.target?.id === item.id;
  const m = useT();
  return (
    <View style={[styles.row, item.done && { opacity: 0.55 }]}>
      <Pressable style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }} onPress={() => onToggle(item)} disabled={busy}>
        <View style={[styles.check, item.done && styles.checkOn]}>{item.done && <Text style={{ color: colors.bg, fontWeight: "900" }}>✓</Text>}</View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, item.done && { textDecorationLine: "line-through" }]} numberOfLines={1}>
            {item.icon && !item.icon.startsWith("i:") ? `${item.icon} ` : ""}
            {item.isMit ? "⭐ " : ""}
            {item.title}
          </Text>
          <Text style={styles.meta}>
            {[...item.traits.map((t) => traitShort(m, t)), effortLabel(m, item.effort)].join(" · ").toLocaleUpperCase()}
            {measured ? ` · ${item.progressValue}/${item.targetValue}${item.trackingType === "pomodoro" ? " ×" : item.unit ? ` ${item.unit}` : ""}` : ""}
            {item.habitStreak > 0 ? ` · ${m.common.daysShort(item.habitStreak)}` : ""}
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
          accessibilityLabel={running ? m.today.openTimer : m.today.startFocusOn(item.title)}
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
          <Text style={[styles.meta, { color: colors.coin }]}>{m.mobile.min}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The growth loop: current stage, and the one thing it asks for (comeback, next small step, or a prompt). */
/** After days away: the user's own answers, shown gently until tapped away. */
function ReasonCard({ reason }: { reason: NonNullable<TodayState["loop"]["reason"]> }) {
  const m = useT();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const intro = m.chapterPlan.reason.intro[reason.level] ?? m.chapterPlan.reason.intro[1]!;
  const lines = (["why", "identity", "want"] as const).filter((q) => reason[q].trim());
  return (
    <View style={[styles.card, { gap: 8 }]}>
      <Text style={styles.bold}>{m.chapterPlan.reason.title}</Text>
      <Text style={styles.muted}>{intro(reason.daysAway)}</Text>
      {lines.map((q) => (
        <View key={q}>
          <Text style={styles.muted}>{m.chapterPlan.questions[q]}</Text>
          <Text style={styles.bold}>“{reason[q]}”</Text>
        </View>
      ))}
      <Pressable
        onPress={() => {
          setHidden(true);
          void api("/api/journey/reason", { method: "POST", body: {} }).catch(() => {});
        }}
      >
        <Text style={[styles.bold, { color: colors.accent }]}>{m.chapterPlan.reason.ok}</Text>
      </Pressable>
    </View>
  );
}

function LoopCard({
  state,
  busy,
  onComplete,
  onChanged,
}: {
  state: TodayState;
  busy: boolean;
  onComplete: (item: QueueItem, minimum?: boolean) => void;
  onChanged: () => void;
}) {
  const loop = state.loop;
  const index = LOOP_STAGES.findIndex((s) => s.key === loop.stage);
  const m = useT();
  const step = loop.nextStep ? state.queue.find((q) => q.kind === loop.nextStep!.kind && q.id === loop.nextStep!.id) : undefined;

  async function plan(habitId: string) {
    try {
      await api("/api/comeback", { body: { habitId, inDays: 1 } });
      void Haptics.selectionAsync();
      onChanged();
    } catch (err) {
      Alert.alert(m.mobile.oops, (err as Error).message);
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
        <Text style={styles.bold}>{stageName(m, loop.stage)}</Text>
      </View>

      {loop.comebackNow && loop.stage !== "aspiration" && loop.stage !== "inspiration" && loop.stage !== "achievement" ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={styles.bold}>{loop.slip.reason === "streak_lost" ? m.loopCard.streakPaused : m.loopCard.daysAway(loop.slip.daysAway)}</Text>
          <Text style={styles.muted}>{m.mobile.resilienceBody}</Text>
          {loop.slip.habits.map((h) => {
            const item = state.queue.find((q) => q.kind === "habit" && q.id === h.id);
            return (
              <View key={h.id} style={styles.rowBetween}>
                <Text style={[styles.text, { flex: 1 }]} numberOfLines={1}>
                  {h.title}
                </Text>
                <Pressable style={styles.small} onPress={() => plan(h.id)}>
                  <Text style={styles.muted}>{m.loopCard.tomorrow}</Text>
                </Pressable>
                {item && !item.done && (
                  <Pressable
                    style={[
                      styles.small,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.accent,
                      },
                    ]}
                    disabled={busy}
                    onPress={() => onComplete(item, h.minimumValue != null)}
                  >
                    <Text style={{ color: colors.bg, fontWeight: "700" }}>{h.minimumValue != null ? m.today.minimum : m.mobile.doIt}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      ) : loop.stage === "inspiration" || loop.stage === "aspiration" || loop.stage === "achievement" ? (
        <View style={{ marginTop: 12, gap: 4 }}>
          <Text style={styles.bold}>
            {loop.stage === "inspiration"
              ? m.loopCard.inspirationTitle
              : loop.stage === "aspiration"
                ? m.loopCard.aspirationTitle
                : m.loopCard.goalReached(loop.chapter?.title ?? "")}
          </Text>
          <Text style={styles.muted}>{loop.stage === "achievement" ? m.mobile.achievementBody : m.mobile.startBody}</Text>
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
              {loop.stage === "motivation" && loop.chapter.why ? (
                <Text style={[styles.muted, { marginTop: 6 }]}>{m.loopCard.why(loop.chapter.why)}</Text>
              ) : null}
            </View>
          )}
          {step ? (
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{m.loopCard.nextStep.toUpperCase()}</Text>
                <Text style={styles.text} numberOfLines={1}>
                  {step.title}
                </Text>
              </View>
              {(step.kind === "task" || step.trackingType === "binary") && (
                <Pressable
                  style={[
                    styles.small,
                    {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                  disabled={busy}
                  onPress={() => onComplete(step)}
                >
                  <Text style={{ color: colors.bg, fontWeight: "700" }}>{m.common.done}</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Text style={styles.muted}>{m.loopCard.allDone}</Text>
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
  stage: {
    color: colors.accent,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "800",
  },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { ...type.muted },
  meta: { ...type.meta, marginTop: 2 },
  stat: { color: colors.text, fontWeight: "700", fontSize: 15, lineHeight: 22 },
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
