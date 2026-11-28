import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  CLOSED_LISTS,
  REPEAT_LABELS,
  REPEAT_RULES,
  SMART_LISTS,
  addDays,
  formatMinutes,
  groupTasksByDay,
  matchesSmartList,
  parseQuickAdd,
  relativeDayLabel,
  remainingMinutes,
  type SmartListKey,
  type Subtask,
} from "@habit-fire/core";
import { api, newKey, type CompletionResult, type Task } from "../lib/api";
import { useFocus } from "../lib/focus";
import { syncTaskReminder } from "../lib/reminders";
import { colors } from "../lib/theme";

const CHIPS: SmartListKey[] = ["today", "overdue", "tomorrow", "next7", "inbox", "high", "completed"];
const PRIORITY_COLOR: Record<number, string> = { 3: "#EF4444", 2: colors.gold, 1: colors.inferno, 0: "#52525B" };
const PRIORITY_LABEL: Record<number, string> = { 3: "High", 2: "Med", 1: "Low", 0: "None" };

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
        <View key={i} style={[styles.dot, i < done ? { backgroundColor: colors.ember } : { borderWidth: 1, borderColor: colors.ember }]} />
      ))}
    </View>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const focus = useFocus();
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
      Alert.alert("Could not load tasks", (err as Error).message);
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

  const visible = useMemo(() => ((isClosed ? closed : open) ?? []).filter((t) => matchesSmartList(t, list, today, localDay)), [isClosed, closed, open, list, today]);
  const groups = useMemo(
    () => (isClosed ? [{ key: "closed", label: list === "completed" ? "Completed" : "Burnt out", overdue: false, tasks: visible, minutes: 0 }] : groupTasksByDay(visible, today, localDay)),
    [isClosed, visible, today, list],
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
      Alert.alert("Oops", (err as Error).message);
      void loadOpen();
    }
  }

  async function complete(t: Task) {
    replace({ ...t, status: "completed" });
    try {
      const res = await api<CompletionResult>("/api/completions", { body: { entityType: "task", entityId: t.id, idempotencyKey: newKey() } });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (res.leveledUp) Alert.alert("Level up!", `You are now level ${res.level}`);
      if (focus.timer?.target?.id === t.id) focus.stop();
    } catch (err) {
      Alert.alert("Oops", (err as Error).message);
    }
    await loadOpen();
    void loadClosed();
  }

  async function undo(t: Task) {
    await api("/api/completions", { method: "DELETE", body: { entityType: "task", entityId: t.id } }).catch((e) => Alert.alert("Oops", e.message));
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
      Alert.alert("Oops", (err as Error).message);
    }
  }

  function startFocus(t: Task) {
    if (focus.timer?.target?.id !== t.id) focus.start({ kind: "task", id: t.id, title: t.title }, t.pomodoroMinutes);
    setSelectedId(null);
    router.navigate("/focus");
  }

  const label = SMART_LISTS.find((s) => s.key === list)!.label;

  return (
    <View style={{ flex: 1, backgroundColor: colors.obsidian }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
        <Pressable style={styles.chip} onPress={() => setListsOpen(true)} accessibilityLabel="All lists">
          <Text style={styles.chipText}>☰</Text>
        </Pressable>
        {!CHIPS.includes(list) && (
          <View style={[styles.chip, styles.chipOn]}>
            <Text style={[styles.chipText, { color: colors.ember }]}>{label}</Text>
          </View>
        )}
        {CHIPS.map((k) => {
          const s = stats(k);
          const on = list === k;
          const danger = k === "overdue" && s.count > 0;
          return (
            <Pressable key={k} onPress={() => setList(k)} style={[styles.chip, on && styles.chipOn, danger && !on && { borderColor: "rgba(239,68,68,0.5)" }]}>
              <Text style={[styles.chipText, on && { color: colors.ember }, danger && !on && { color: "#FCA5A5" }]}>
                {SMART_LISTS.find((x) => x.key === k)!.label}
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
            tintColor={colors.ember}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([loadOpen(), loadClosed()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={[styles.card, { flexDirection: "row" }]}>
          <Stat label="ESTIMATED" value={isClosed ? "—" : formatMinutes(totalMinutes)} />
          <Stat label={isClosed ? "TASKS" : "TO COMPLETE"} value={String(visible.length)} />
          <Pressable style={{ flex: 1 }} onPress={() => router.navigate("/focus")}>
            <Stat label="FOCUS TODAY" value={formatMinutes(Math.round((focus.summary?.seconds ?? 0) / 60))} accent={`${focus.summary?.pomodoros ?? 0} 🍅`} />
          </Pressable>
        </View>

        {!isClosed && (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={styles.input}
                placeholder={`Add task to "${label}"`}
                placeholderTextColor={colors.dim}
                value={quick}
                onChangeText={setQuick}
                onSubmitEditing={addTask}
                returnKeyType="done"
              />
              <Pressable style={styles.addBtn} onPress={addTask} accessibilityLabel="Add task">
                <Text style={{ color: colors.obsidian, fontWeight: "800", fontSize: 18 }}>+</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
              <Text style={styles.meta}>🍅</Text>
              {Array.from({ length: 8 }, (_, i) => (
                <Pressable key={i} hitSlop={6} onPress={() => setEstimate(estimate === i + 1 ? 0 : i + 1)} accessibilityLabel={`${i + 1} pomodoros`}>
                  <View style={[styles.estDot, i < estimate && { backgroundColor: colors.ember, borderColor: colors.ember }]} />
                </Pressable>
              ))}
              {estimate > 0 && <Text style={[styles.meta, { marginLeft: 4 }]}>{formatMinutes(estimate * 25)}</Text>}
            </View>
          </View>
        )}

        {(isClosed ? closed : open) === null ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : visible.length === 0 ? (
          <Text style={[styles.muted, { textAlign: "center", marginTop: 24 }]}>All clear here.</Text>
        ) : (
          groups.map((g) => (
            <View key={g.key} style={{ gap: 8 }}>
              <Text style={[styles.section, g.overdue && { color: "#F87171" }]}>
                {g.label.toUpperCase()} · {g.tasks.length}
                {g.minutes > 0 ? ` · ${formatMinutes(g.minutes)}` : ""}
              </Text>
              {g.tasks.map((t) => {
                const done = t.status === "completed";
                const due = t.dueAt ? localDay(t.dueAt) : null;
                const overdue = !done && due !== null && due < today;
                const subs = t.subtasks as Subtask[];
                const running = focus.timer?.target?.id === t.id;
                return (
                  <View key={t.id} style={[styles.row, running && { borderColor: colors.ember }, done && { opacity: 0.55 }]}>
                    <Pressable hitSlop={8} onPress={() => (done ? undo(t) : t.status === "extinguished" ? setSelectedId(t.id) : complete(t))}>
                      <View style={[styles.check, { borderColor: PRIORITY_COLOR[t.priority] }, done && styles.checkOn]}>
                        {done && <Text style={{ color: colors.obsidian, fontWeight: "900" }}>✓</Text>}
                      </View>
                    </Pressable>
                    <Pressable style={{ flex: 1, gap: 3 }} onPress={() => setSelectedId(t.id)}>
                      <Text style={[styles.text, done && { textDecorationLine: "line-through" }]} numberOfLines={1}>
                        {t.isMit ? "⭐ " : ""}
                        {t.title}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <Dots done={t.completedPomodoros} estimate={t.estimatedPomodoros} />
                        {due && <Text style={[styles.meta, overdue && { color: "#F87171", fontWeight: "700" }]}>{relativeDayLabel(due, today)}</Text>}
                        {t.repeatRule && <Text style={styles.meta}>🔁</Text>}
                        {t.reminderAt && <Text style={styles.meta}>⏰</Text>}
                        {subs.length > 0 && <Text style={styles.meta}>☑ {subs.filter((s) => s.done).length}/{subs.length}</Text>}
                        {t.tags.slice(0, 2).map((tag) => (
                          <Text key={tag} style={styles.meta}>
                            #{tag}
                          </Text>
                        ))}
                      </View>
                    </Pressable>
                    {!done && t.status !== "extinguished" && (
                      <Pressable hitSlop={8} onPress={() => startFocus(t)} accessibilityLabel="Start focus">
                        <Text style={{ color: running ? colors.ember : colors.dim, fontSize: 18 }}>{running ? "⏱" : "▶"}</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          ))
        )}
        <Text style={[styles.muted, { textAlign: "center" }]}>Tip: !3 high priority · *4 pomodoros · #tag</Text>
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
                  style={[styles.listItem, on && { backgroundColor: colors.obsidian }]}
                  onPress={() => {
                    setList(s.key);
                    setListsOpen(false);
                  }}
                >
                  <Text style={[styles.text, on && { color: colors.ember }, s.key === "overdue" && st.count > 0 && { color: "#F87171" }]}>{s.label}</Text>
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

      <TaskSheet task={selected} today={today} onClose={() => setSelectedId(null)} onPatch={patch} onComplete={complete} onFocus={startFocus} onChanged={loadOpen} />
    </View>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {accent && <Text style={[styles.meta, { color: colors.ember }]}>{accent}</Text>}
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
    Alert.alert("Delete task?", t.title, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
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

          <View style={styles.block}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>🍅 Pomodoro</Text>
              <Text style={styles.meta}>
                {t.completedPomodoros}/{t.estimatedPomodoros} · {t.pomodoroMinutes} min each
              </Text>
            </View>
            <View style={[styles.rowBetween, { marginTop: 10 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable style={styles.small} onPress={() => onPatch(t, { estimatedPomodoros: Math.max(0, t.estimatedPomodoros - 1) })}>
                  <Text style={styles.text}>−</Text>
                </Pressable>
                <Text style={[styles.bold, { fontSize: 18 }]}>{t.estimatedPomodoros}</Text>
                <Pressable style={styles.small} onPress={() => onPatch(t, { estimatedPomodoros: Math.min(50, t.estimatedPomodoros + 1) })}>
                  <Text style={styles.text}>+</Text>
                </Pressable>
              </View>
              {!closed && (
                <Pressable style={styles.primary} onPress={() => onFocus(t)}>
                  <Text style={styles.primaryText}>▶ Start focus</Text>
                </Pressable>
              )}
            </View>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              {[15, 25, 30, 45, 50].map((m) => (
                <Pressable key={m} onPress={() => onPatch(t, { pomodoroMinutes: m })} style={[styles.pill, t.pomodoroMinutes === m && styles.pillOn]}>
                  <Text style={[styles.meta, t.pomodoroMinutes === m && { color: colors.ember }]}>{m}m</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Field label={`DUE${due ? ` · ${relativeDayLabel(due, today)}` : ""}`}>
            {[
              { l: "Today", d: today },
              { l: "Tomorrow", d: addDays(today, 1) },
              { l: "Next week", d: addDays(today, 7) },
            ].map((q) => (
              <Pressable key={q.l} onPress={() => onPatch(t, { dueAt: dayToIso(q.d) })} style={[styles.pill, due === q.d && styles.pillOn]}>
                <Text style={[styles.meta, due === q.d && { color: colors.ember }]}>{q.l}</Text>
              </Pressable>
            ))}
            {due && (
              <Pressable onPress={() => onPatch(t, { dueAt: null })} style={styles.pill}>
                <Text style={styles.meta}>No date</Text>
              </Pressable>
            )}
          </Field>

          <Field label="PRIORITY">
            {[3, 2, 1, 0].map((p) => (
              <Pressable key={p} onPress={() => onPatch(t, { priority: p })} style={[styles.pill, t.priority === p && { borderColor: PRIORITY_COLOR[p] }]}>
                <Text style={[styles.meta, { color: PRIORITY_COLOR[p] }]}>⚑ {PRIORITY_LABEL[p]}</Text>
              </Pressable>
            ))}
          </Field>

          <Field label={`REMINDER${t.reminderAt ? ` · ${new Date(t.reminderAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : ""}`}>
            {(t.dueAt
              ? [
                  { l: "At due time", m: 0 },
                  { l: "30m before", m: 30 },
                  { l: "1 day before", m: 1440 },
                ]
              : [{ l: "In 1 hour", m: 0 }]
            ).map((r) => (
              <Pressable key={r.l} onPress={() => setReminder(r.m)} style={styles.pill}>
                <Text style={styles.meta}>{r.l}</Text>
              </Pressable>
            ))}
            {t.reminderAt && (
              <Pressable onPress={() => setReminder(null)} style={styles.pill}>
                <Text style={styles.meta}>Off</Text>
              </Pressable>
            )}
          </Field>

          <Field label="REPEAT">
            {[null, ...REPEAT_RULES].map((r) => (
              <Pressable key={r ?? "never"} onPress={() => onPatch(t, { repeatRule: r })} style={[styles.pill, t.repeatRule === r && styles.pillOn]}>
                <Text style={[styles.meta, t.repeatRule === r && { color: colors.ember }]}>{r ? REPEAT_LABELS[r] : "Never"}</Text>
              </Pressable>
            ))}
          </Field>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>
              SUBTASKS {subs.length > 0 ? `${subs.filter((s) => s.done).length}/${subs.length}` : ""}
            </Text>
            {subs.map((s) => (
              <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Pressable hitSlop={8} onPress={() => onPatch(t, { subtasks: subs.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}>
                  <View style={[styles.subCheck, s.done && styles.checkOn]}>{s.done && <Text style={{ color: colors.obsidian, fontSize: 10, fontWeight: "900" }}>✓</Text>}</View>
                </Pressable>
                <Text style={[styles.text, { flex: 1 }, s.done && { color: colors.dim, textDecorationLine: "line-through" }]}>{s.title}</Text>
                <Pressable hitSlop={8} onPress={() => onPatch(t, { subtasks: subs.filter((x) => x.id !== s.id) })}>
                  <Text style={styles.meta}>✕</Text>
                </Pressable>
              </View>
            ))}
            <TextInput
              style={styles.input}
              placeholder="Add a subtask"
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
            <Text style={styles.label}>NOTES</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
              multiline
              placeholder="Details, links, ideas…"
              placeholderTextColor={colors.dim}
              value={notes}
              onChangeText={setNotes}
              onEndEditing={() => notes !== (t.notes ?? "") && onPatch(t, { notes: notes || null })}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>TAGS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {t.tags.map((x) => (
                <Pressable key={x} style={styles.pill} onPress={() => onPatch(t, { tags: t.tags.filter((y) => y !== x) })}>
                  <Text style={styles.meta}>#{x} ✕</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Add tag"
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
              <Text style={{ color: colors.danger, fontWeight: "700" }}>Delete</Text>
            </Pressable>
            {!closed && (
              <Pressable
                style={styles.primary}
                onPress={() => {
                  onClose();
                  onComplete(t);
                }}
              >
                <Text style={styles.primaryText}>✓ Complete</Text>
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
  chip: { borderWidth: 1, borderColor: colors.slag, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { borderColor: colors.ember, backgroundColor: "rgba(255,107,44,0.15)" },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  card: { backgroundColor: colors.forge, borderColor: colors.slag, borderWidth: 1, borderRadius: 14, padding: 14 },
  block: { backgroundColor: colors.obsidian, borderColor: colors.slag, borderWidth: 1, borderRadius: 12, padding: 12 },
  label: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  statValue: { color: colors.text, fontSize: 20, fontWeight: "800" },
  section: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700", marginTop: 4 },
  text: { color: colors.text, fontSize: 15 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 12 },
  meta: { color: colors.dim, fontSize: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.forge,
    borderColor: colors.slag,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.ember, borderColor: colors.ember },
  subCheck: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: "#52525B", alignItems: "center", justifyContent: "center" },
  dot: { width: 7, height: 7, borderRadius: 4 },
  estDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: "#52525B" },
  input: {
    flex: 1,
    backgroundColor: colors.obsidian,
    borderColor: colors.slag,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  addBtn: { backgroundColor: colors.ember, borderRadius: 10, width: 46, alignItems: "center", justifyContent: "center" },
  small: { borderWidth: 1, borderColor: colors.slag, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  pill: { borderWidth: 1, borderColor: colors.slag, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pillOn: { borderColor: colors.ember, backgroundColor: "rgba(255,107,44,0.12)" },
  primary: { backgroundColor: colors.ember, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  primaryText: { color: colors.obsidian, fontWeight: "800" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    backgroundColor: colors.forge,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderColor: colors.slag,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: "75%",
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.slag, marginBottom: 12 },
  listItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, paddingHorizontal: 8, borderRadius: 10 },
});
