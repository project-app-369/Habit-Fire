import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { IconRow, Wheel, range } from "../lib/Wheel";
import {
  CLOSED_LISTS,
  REPEAT_RULES,
  SMART_LISTS,
  addDays,
  groupTasksByDay,
  matchesSmartList,
  parseQuickAdd,
  relativeDay,
  remainingMinutes,
  taskGroupLabel,
  type SmartListKey,
  type Subtask,
} from "@habit-fire/core";
import { api, newKey, type CompletionResult, type Task } from "../lib/api";
import { useFocus } from "../lib/focus";
import { syncTaskReminder } from "../lib/reminders";
import { colors, type, radius } from "../lib/theme";
import { useI18n } from "../lib/i18n";

const CHIPS: SmartListKey[] = ["today", "overdue", "tomorrow", "next7", "inbox", "high", "completed"];
const PRIORITY_COLOR: Record<number, string> = {
  3: "#EF4444",
  2: colors.coin,
  1: colors.info,
  0: colors.line,
};

const localDay = (d: string | Date) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const todayLocal = () => localDay(new Date());
/** 09:00 local on the given day, as ISO. */
const dayToIso = (day: string) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 9, 0, 0).toISOString();
};

function Dots({ done, estimate }: { done: number; estimate: number }) {
  const total = Math.min(Math.max(done, estimate), 8);
  if (total === 0) return null;
  return (
    <View style={{ flexDirection: "row", gap: 3, alignItems: "center" }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, i < done ? { backgroundColor: colors.accent } : { borderWidth: 1, borderColor: colors.accent }]} />
      ))}
    </View>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const focus = useFocus();
  const { m, fmt } = useI18n();
  const formatMinutes = m.common.duration;
  const [open, setOpen] = useState<Task[] | null>(null);
  const [closed, setClosed] = useState<Task[] | null>(null);
  const [list, setList] = useState<SmartListKey>("today");
  const [listsOpen, setListsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [today, setToday] = useState(todayLocal);
  const [quick, setQuick] = useState("");
  const [estimate, setEstimate] = useState(0);

  const isClosed = CLOSED_LISTS.includes(list);

  const loadOpen = useCallback(async () => {
    try {
      const res = await api<{ tasks: Task[] }>("/api/tasks?status=inbox,today,scheduled");
      setOpen(res.tasks);
      setToday(todayLocal());
    } catch (err) {
      Alert.alert(m.mobile.couldNotLoadTasks, (err as Error).message);
    }
  }, []);

  const loadClosed = useCallback(async () => {
    if (!CLOSED_LISTS.includes(list)) return;
    const res = await api<{ tasks: Task[] }>(`/api/tasks?status=${list}`).catch(() => null);
    if (res) setClosed(res.tasks);
  }, [list]);

  useFocusEffect(
    useCallback(() => {
      void loadOpen();
    }, [loadOpen]),
  );
  useEffect(() => {
    void loadOpen();
  }, [focus.version, loadOpen]);
  useEffect(() => {
    setClosed(null);
    void loadClosed();
  }, [loadClosed]);

  const stats = useCallback(
    (key: SmartListKey) => {
      const items = (open ?? []).filter((t) => matchesSmartList(t, key, today, localDay));
      return { count: items.length, minutes: items.reduce((s, t) => s + remainingMinutes(t), 0) };
    },
    [open, today],
  );

  const visible = useMemo(
    () => ((isClosed ? closed : open) ?? []).filter((t) => matchesSmartList(t, list, today, localDay)),
    [isClosed, closed, open, list, today],
  );
  const groups = useMemo(
    () =>
      isClosed
        ? [
            {
              key: "closed",
              label: m.smartLists[list === "completed" ? "completed" : "extinguished"],
              overdue: false,
              tasks: visible,
              minutes: 0,
            },
          ]
        : groupTasksByDay(visible, today, localDay).map((g) => ({
            ...g,
            label: taskGroupLabel(m, fmt, g.key, today),
          })),
    [isClosed, visible, today, list, m, fmt],
  );
  const totalMinutes = visible.reduce((s, t) => s + remainingMinutes(t), 0);
  const all = [...(open ?? []), ...(closed ?? [])];
  const selected = all.find((t) => t.id === selectedId) ?? null;

  const replace = (row: Task) => {
    const put = (arr: Task[] | null) => (arr ? arr.map((t) => (t.id === row.id ? row : t)) : arr);
    setOpen(put);
    setClosed(put);
  };

  async function patch(t: Task, body: Partial<Task>) {
    replace({ ...t, ...body });
    try {
      const res = await api<{ task: Task }>(`/api/tasks/${t.id}`, { method: "PATCH", body });
      replace(res.task);
      if (body.reminderAt !== undefined || body.title !== undefined) void syncTaskReminder(res.task).catch(() => {});
    } catch (err) {
      Alert.alert(m.mobile.oops, (err as Error).message);
      void loadOpen();
    }
  }

  async function complete(t: Task) {
    replace({ ...t, status: "completed" });
    try {
      const res = await api<CompletionResult>("/api/completions", { body: { entityType: "task", entityId: t.id, idempotencyKey: newKey() } });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (res.leveledUp) Alert.alert(m.mobile.levelUpAlert, m.mobile.nowLevel(res.level));
      if (focus.timer?.target?.id === t.id) focus.stop();
    } catch (err) {
      Alert.alert(m.mobile.oops, (err as Error).message);
    }
    await loadOpen();
    void loadClosed();
  }

  async function undo(t: Task) {
    await api("/api/completions", {
      method: "DELETE",
      body: { entityType: "task", entityId: t.id },
    }).catch((e) => Alert.alert(m.mobile.oops, e.message));
    await loadOpen();
    void loadClosed();
  }

  async function addTask() {
    const parsed = parseQuickAdd(quick);
    if (!parsed.title) return;
    const day = list === "tomorrow" ? addDays(today, 1) : list === "today" || list === "next7" ? today : null;
    setQuick("");
    setEstimate(0);
    try {
      const res = await api<{ task: Task }>("/api/tasks", {
        body: {
          title: parsed.title,
          status: "inbox",
          priority: parsed.priority ?? (list === "high" ? 3 : 0),
          estimatedPomodoros: parsed.pomodoros ?? estimate,
          tags: parsed.tags,
          dueAt: day ? dayToIso(day) : undefined,
        },
      });
      setOpen((o) => [res.task, ...(o ?? [])]);
      void Haptics.selectionAsync();
    } catch (err) {
      Alert.alert(m.mobile.oops, (err as Error).message);
    }
  }

  function startFocus(t: Task) {
    if (focus.timer?.target?.id !== t.id) focus.start({ kind: "task", id: t.id, title: t.title }, t.pomodoroMinutes);
    setSelectedId(null);
    router.navigate("/focus");
  }

  const label = m.smartLists[list];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
        <Pressable style={styles.chip} onPress={() => setListsOpen(true)} accessibilityLabel={m.mobile.allLists}>
          <Text style={styles.chipText}>☰</Text>
        </Pressable>
        {!CHIPS.includes(list) && (
          <View style={[styles.chip, styles.chipOn]}>
            <Text style={[styles.chipText, { color: colors.accent }]}>{label}</Text>
          </View>
        )}
        {CHIPS.map((k) => {
          const s = stats(k);
          const on = list === k;
          const danger = k === "overdue" && s.count > 0;
          return (
            <Pressable key={k} onPress={() => setList(k)} style={[styles.chip, on && styles.chipOn, danger && !on && { borderColor: "rgba(239,68,68,0.5)" }]}>
              <Text style={[styles.chipText, on && { color: colors.accent }, danger && !on && { color: "#FCA5A5" }]}>
                {m.smartLists[k]}
                {!CLOSED_LISTS.includes(k) && s.count > 0 ? `  ${s.count}` : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([loadOpen(), loadClosed()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={[styles.card, { flexDirection: "row" }]}>
          <Stat label={m.tasks.estimated.toLocaleUpperCase()} value={isClosed ? "—" : formatMinutes(totalMinutes)} />
          <Stat label={(isClosed ? m.tasks.tasksLabel : m.tasks.toComplete).toLocaleUpperCase()} value={String(visible.length)} />
          <Pressable style={{ flex: 1 }} onPress={() => router.navigate("/focus")}>
            <Stat
              label={m.tasks.focusToday.toLocaleUpperCase()}
              value={formatMinutes(Math.round((focus.summary?.seconds ?? 0) / 60))}
              accent={`${focus.summary?.pomodoros ?? 0} 🍅`}
            />
          </Pressable>
        </View>

        {!isClosed && (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={styles.input}
                placeholder={m.tasks.addTaskTo(label)}
                placeholderTextColor={colors.dim}
                value={quick}
                onChangeText={setQuick}
                onSubmitEditing={addTask}
                returnKeyType="done"
              />
              <Pressable style={styles.addBtn} onPress={addTask} accessibilityLabel={m.tasks.addTask}>
                <Text style={{ color: colors.bg, fontWeight: "800", fontSize: 18 }}>+</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
              <Text style={styles.meta}>🍅</Text>
              {Array.from({ length: 8 }, (_, i) => (
                <Pressable key={i} hitSlop={6} onPress={() => setEstimate(estimate === i + 1 ? 0 : i + 1)} accessibilityLabel={m.mobile.pomodorosCount(i + 1)}>
                  <View
                    style={[
                      styles.estDot,
                      i < estimate && {
                        backgroundColor: colors.accent,
                        borderColor: colors.accent,
                      },
                    ]}
                  />
                </Pressable>
              ))}
              {estimate > 0 && <Text style={[styles.meta, { marginLeft: 4 }]}>{formatMinutes(estimate * 25)}</Text>}
            </View>
          </View>
        )}

        {(isClosed ? closed : open) === null ? (
          <Text style={styles.muted}>{m.mobile.loading}</Text>
        ) : visible.length === 0 ? (
          <Text style={[styles.muted, { textAlign: "center", marginTop: 24 }]}>{m.mobile.allClearHere}</Text>
        ) : (
          groups.map((g) => (
            <View key={g.key} style={{ gap: 8 }}>
              <Text style={[styles.section, g.overdue && { color: "#F87171" }]}>
                {g.label.toLocaleUpperCase()} · {g.tasks.length}
                {g.minutes > 0 ? ` · ${formatMinutes(g.minutes)}` : ""}
              </Text>
              {g.tasks.map((t) => {
                const done = t.status === "completed";
                const due = t.dueAt ? localDay(t.dueAt) : null;
                const overdue = !done && due !== null && due < today;
                const subs = t.subtasks as Subtask[];
                const running = focus.timer?.target?.id === t.id;
                return (
                  <View key={t.id} style={[styles.row, running && { borderColor: colors.accent }, done && { opacity: 0.55 }]}>
                    <Pressable hitSlop={8} onPress={() => (done ? undo(t) : t.status === "extinguished" ? setSelectedId(t.id) : complete(t))}>
                      <View style={[styles.check, { borderColor: PRIORITY_COLOR[t.priority] }, done && styles.checkOn]}>
                        {done && <Text style={{ color: colors.bg, fontWeight: "900" }}>✓</Text>}
                      </View>
                    </Pressable>
                    <Pressable style={{ flex: 1, gap: 3 }} onPress={() => setSelectedId(t.id)}>
                      <Text style={[styles.text, done && { textDecorationLine: "line-through" }]} numberOfLines={1}>
                        {t.icon && !t.icon.startsWith("i:") ? `${t.icon} ` : ""}
                        {t.isMit ? "⭐ " : ""}
                        {t.title}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <Dots done={t.completedPomodoros} estimate={t.estimatedPomodoros} />
                        {due && (
                          <Text
                            style={[
                              styles.meta,
                              overdue && {
                                color: "#F87171",
                                fontWeight: "700",
                              },
                            ]}
                          >
                            {relativeDay(m, fmt, due, today)}
                          </Text>
                        )}
                        {t.repeatRule && <Text style={styles.meta}>🔁</Text>}
                        {t.reminderAt && <Text style={styles.meta}>⏰</Text>}
                        {subs.length > 0 && (
                          <Text style={styles.meta}>
                            ☑ {subs.filter((s) => s.done).length}/{subs.length}
                          </Text>
                        )}
                        {t.tags.slice(0, 2).map((tag) => (
                          <Text key={tag} style={styles.meta}>
                            #{tag}
                          </Text>
                        ))}
                      </View>
                    </Pressable>
                    {!done && t.status !== "extinguished" && (
                      <Pressable hitSlop={8} onPress={() => startFocus(t)} accessibilityLabel={m.tasks.startFocus}>
                        <Text
                          style={{
                            color: running ? colors.accent : colors.dim,
                            fontSize: 18,
                          }}
                        >
                          {running ? "⏱" : "▶"}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          ))
        )}
        <Text style={[styles.muted, { textAlign: "center" }]}>{m.mobile.tip}</Text>
      </ScrollView>

      {/* All lists */}
      <Modal visible={listsOpen} transparent animationType="slide" onRequestClose={() => setListsOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setListsOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <ScrollView>
            {SMART_LISTS.map((s) => {
              const st = stats(s.key);
              const on = list === s.key;
              return (
                <Pressable
                  key={s.key}
                  style={[styles.listItem, on && { backgroundColor: colors.bg }]}
                  onPress={() => {
                    setList(s.key);
                    setListsOpen(false);
                  }}
                >
                  <Text style={[styles.text, on && { color: colors.accent }, s.key === "overdue" && st.count > 0 && { color: "#F87171" }]}>
                    {m.smartLists[s.key]}
                  </Text>
                  {!CLOSED_LISTS.includes(s.key) && (
                    <Text style={styles.meta}>
                      {st.minutes > 0 ? `${formatMinutes(st.minutes)}   ` : ""}
                      {st.count || ""}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

      <TaskSheet
        task={selected}
        today={today}
        onClose={() => setSelectedId(null)}
        onPatch={patch}
        onComplete={complete}
        onFocus={startFocus}
        onChanged={loadOpen}
      />
    </View>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {accent && <Text style={[styles.meta, { color: colors.accent }]}>{accent}</Text>}
    </View>
  );
}

function TaskSheet({
  task,
  today,
  onClose,
  onPatch,
  onComplete,
  onFocus,
  onChanged,
}: {
  task: Task | null;
  today: string;
  onClose: () => void;
  onPatch: (t: Task, body: Partial<Task>) => void;
  onComplete: (t: Task) => void;
  onFocus: (t: Task) => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [sub, setSub] = useState("");
  const [tag, setTag] = useState("");
  const { m, fmt } = useI18n();

  useEffect(() => {
    setTitle(task?.title ?? "");
    setNotes(task?.notes ?? "");
    setSub("");
    setTag("");
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) return null;
  const t = task;
  const closed = t.status === "completed" || t.status === "extinguished";
  const subs = t.subtasks as Subtask[];
  const due = t.dueAt ? localDay(t.dueAt) : null;

  const setReminder = (minutesBefore: number | null) => {
    if (minutesBefore === null) return onPatch(t, { reminderAt: null });
    const base = t.dueAt ? new Date(t.dueAt).getTime() : Date.now() + 60 * 60_000;
    onPatch(t, { reminderAt: new Date(base - minutesBefore * 60_000).toISOString() });
  };

  async function remove() {
    Alert.alert(m.mobile.deleteTask, t.title, [
      { text: m.common.cancel, style: "cancel" },
      {
        text: m.common.delete,
        style: "destructive",
        onPress: async () => {
          await api(`/api/tasks/${t.id}`, { method: "DELETE" }).catch(() => {});
          onClose();
          onChanged();
        },
      },
    ]);
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { maxHeight: "88%" }]}>
        <View style={styles.grabber} />
        <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <TextInput
            style={[styles.text, { fontSize: 19, fontWeight: "700" }]}
            value={title}
            onChangeText={setTitle}
            onEndEditing={() => title.trim() && title.trim() !== t.title && onPatch(t, { title: title.trim() })}
            multiline
            maxLength={200}
          />
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{m.mobile.iconOptional.toLocaleUpperCase()}</Text>
            <IconRow value={t.icon} onChange={(icon) => onPatch(t, { icon })} />
          </View>

          <View style={styles.block}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>🍅 {m.tasks.pomodoro}</Text>
              <Text style={styles.meta}>{m.mobile.pomodoroMeta(t.completedPomodoros, t.estimatedPomodoros, t.pomodoroMinutes)}</Text>
            </View>
            <View style={[styles.rowBetween, { marginTop: 10, alignItems: "flex-end" }]}>
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  gap: 10,
                  marginRight: 10,
                }}
              >
                <Wheel
                  label={m.tasks.estimate.toLocaleUpperCase()}
                  unit="🍅"
                  value={t.estimatedPomodoros}
                  values={range(0, 50, 1, [t.estimatedPomodoros])}
                  onChange={(v) => onPatch(t, { estimatedPomodoros: v })}
                />
                <Wheel
                  label={m.mobile.length.toLocaleUpperCase()}
                  unit={m.common.min}
                  value={t.pomodoroMinutes}
                  values={range(5, 120, 5, [t.pomodoroMinutes])}
                  onChange={(v) => onPatch(t, { pomodoroMinutes: v })}
                />
              </View>
              {!closed && (
                <Pressable style={styles.primary} onPress={() => onFocus(t)}>
                  <Text style={styles.primaryText}>▶ {m.tasks.startFocus}</Text>
                </Pressable>
              )}
            </View>
          </View>

          <Field label={`${m.tasks.due.toLocaleUpperCase()}${due ? ` · ${relativeDay(m, fmt, due, today)}` : ""}`}>
            {[
              { l: m.tasks.today, d: today },
              { l: m.tasks.tomorrow, d: addDays(today, 1) },
              { l: m.tasks.nextWeek, d: addDays(today, 7) },
            ].map((q) => (
              <Pressable key={q.l} onPress={() => onPatch(t, { dueAt: dayToIso(q.d) })} style={[styles.pill, due === q.d && styles.pillOn]}>
                <Text style={[styles.meta, due === q.d && { color: colors.accent }]}>{q.l}</Text>
              </Pressable>
            ))}
            {due && (
              <Pressable onPress={() => onPatch(t, { dueAt: null })} style={styles.pill}>
                <Text style={styles.meta}>{m.tasks.noDate}</Text>
              </Pressable>
            )}
          </Field>

          <Field label={m.tasks.priority.toLocaleUpperCase()}>
            {[3, 2, 1, 0].map((p) => (
              <Pressable key={p} onPress={() => onPatch(t, { priority: p })} style={[styles.pill, t.priority === p && { borderColor: PRIORITY_COLOR[p] }]}>
                <Text style={[styles.meta, { color: PRIORITY_COLOR[p] }]}>⚑ {m.priority[p]}</Text>
              </Pressable>
            ))}
          </Field>

          <Field
            label={`${m.tasks.reminder.toLocaleUpperCase()}${t.reminderAt ? ` · ${new Date(t.reminderAt).toLocaleString(fmt.tag, { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : ""}`}
          >
            {(t.dueAt
              ? [
                  { l: m.mobile.reminderAtDue, m: 0 },
                  { l: m.mobile.reminder30, m: 30 },
                  { l: m.mobile.reminder1d, m: 1440 },
                ]
              : [{ l: m.mobile.reminderIn1h, m: 0 }]
            ).map((r) => (
              <Pressable key={r.l} onPress={() => setReminder(r.m)} style={styles.pill}>
                <Text style={styles.meta}>{r.l}</Text>
              </Pressable>
            ))}
            {t.reminderAt && (
              <Pressable onPress={() => setReminder(null)} style={styles.pill}>
                <Text style={styles.meta}>{m.common.off}</Text>
              </Pressable>
            )}
          </Field>

          <Field label={m.tasks.repeat.toLocaleUpperCase()}>
            {[null, ...REPEAT_RULES].map((r) => (
              <Pressable key={r ?? "never"} onPress={() => onPatch(t, { repeatRule: r })} style={[styles.pill, t.repeatRule === r && styles.pillOn]}>
                <Text style={[styles.meta, t.repeatRule === r && { color: colors.accent }]}>{r ? m.repeat[r] : m.tasks.never}</Text>
              </Pressable>
            ))}
          </Field>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>
              {m.tasks.subtasks.toLocaleUpperCase()} {subs.length > 0 ? `${subs.filter((s) => s.done).length}/${subs.length}` : ""}
            </Text>
            {subs.map((s) => (
              <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Pressable hitSlop={8} onPress={() => onPatch(t, { subtasks: subs.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}>
                  <View style={[styles.subCheck, s.done && styles.checkOn]}>
                    {s.done && <Text style={{ color: colors.bg, fontSize: 10, fontWeight: "900" }}>✓</Text>}
                  </View>
                </Pressable>
                <Text style={[styles.text, { flex: 1 }, s.done && { color: colors.dim, textDecorationLine: "line-through" }]}>{s.title}</Text>
                <Pressable hitSlop={8} onPress={() => onPatch(t, { subtasks: subs.filter((x) => x.id !== s.id) })}>
                  <Text style={styles.meta}>✕</Text>
                </Pressable>
              </View>
            ))}
            <TextInput
              style={styles.input}
              placeholder={m.tasks.addSubtask}
              placeholderTextColor={colors.dim}
              value={sub}
              onChangeText={setSub}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (!sub.trim()) return;
                onPatch(t, { subtasks: [...subs, { id: newKey(), title: sub.trim(), done: false }] });
                setSub("");
              }}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{m.tasks.notes.toLocaleUpperCase()}</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
              multiline
              placeholder={m.tasks.notesPlaceholder}
              placeholderTextColor={colors.dim}
              value={notes}
              onChangeText={setNotes}
              onEndEditing={() => notes !== (t.notes ?? "") && onPatch(t, { notes: notes || null })}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{m.tasks.tags.toLocaleUpperCase()}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {t.tags.map((x) => (
                <Pressable key={x} style={styles.pill} onPress={() => onPatch(t, { tags: t.tags.filter((y) => y !== x) })}>
                  <Text style={styles.meta}>#{x} ✕</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder={m.tasks.addTag}
              placeholderTextColor={colors.dim}
              value={tag}
              onChangeText={setTag}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={() => {
                const v = tag.trim().replace(/^#/, "").toLowerCase();
                if (v && !t.tags.includes(v)) onPatch(t, { tags: [...t.tags, v].slice(0, 10) });
                setTag("");
              }}
            />
          </View>

          <View style={[styles.rowBetween, { marginTop: 4 }]}>
            <Pressable onPress={remove}>
              <Text style={{ color: colors.danger, fontWeight: "700" }}>{m.common.delete}</Text>
            </Pressable>
            {!closed && (
              <Pressable
                style={styles.primary}
                onPress={() => {
                  onClose();
                  onComplete(t);
                }}
              >
                <Text style={styles.primaryText}>✓ {m.tasks.complete}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipOn: {
    borderColor: colors.accent,
    backgroundColor: "rgba(139,147,255,0.15)",
  },
  chipText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
  },
  block: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  label: { ...type.eyebrow },
  statValue: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "800",
  },
  section: { ...type.eyebrow, marginTop: 4 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { ...type.muted },
  meta: { ...type.meta },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  subCheck: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  dot: { width: 7, height: 7, borderRadius: 4 },
  estDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.line },
  input: {
    flex: 1,
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.control,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  addBtn: { backgroundColor: colors.accent, borderRadius: radius.control, width: 46, alignItems: "center", justifyContent: "center" },
  small: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 6 },
  pill: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pillOn: { borderColor: colors.accent, backgroundColor: "rgba(139,147,255,0.12)" },
  primary: { backgroundColor: colors.accent, borderRadius: radius.control, paddingHorizontal: 14, paddingVertical: 10 },
  primaryText: { color: colors.bg, fontWeight: "800" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderColor: colors.border,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: "75%",
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  listItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: radius.control,
  },
});
