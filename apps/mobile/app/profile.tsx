import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { getTrait } from "@habit-fire/core";
import { api, type ProfileData, type TraitOverview } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cancelDailyReminder, isReminderScheduled, scheduleDailyReminder } from "../lib/reminders";
import { colors, type, radius } from "../lib/theme";

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const [data, setData] = useState<ProfileData | null>(null);
  const [reminder, setReminder] = useState(false);
  const [overview, setOverview] = useState<TraitOverview | null>(null);

  useEffect(() => {
    api<ProfileData>("/api/profile").then(setData).catch((e) => Alert.alert("Could not load", e.message));
    api<TraitOverview>("/api/traits").then(setOverview).catch(() => {});
    isReminderScheduled().then(setReminder).catch(() => {});
  }, []);

  async function toggleReminder(on: boolean) {
    if (on) {
      const ok = await scheduleDailyReminder(20, 0);
      if (!ok) Alert.alert("Notifications are off", "Allow notifications for Habit Fire in system settings.");
      setReminder(ok);
    } else {
      await cancelDailyReminder();
      setReminder(false);
    }
  }

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  const { profile, stats } = data;
  const unlocked = data.badges.filter((b) => b.unlockedAt);
  const globalBadges = data.badges.filter((b) => b.group !== "trait");

  return (
    <ScrollView contentContainerStyle={styles.content} style={{ backgroundColor: colors.bg }}>
      <View style={styles.card}>
        <Text style={styles.title}>{data.user.displayName}</Text>
        <Text style={styles.muted}>
          Level {profile.level.level} · {profile.totalXp} XP · best streak {profile.longestStreak}d
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>TRAITS</Text>
        {data.traits.map((t) => {
          const def = getTrait(t.key)!;
          const trend = overview?.traits.find((x) => x.key === t.key)?.trend;
          return (
            <View key={t.key} style={{ marginTop: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.text, { color: t.xp > 0 ? def.color : colors.dim }]}>{def.short}</Text>
                <Text style={styles.muted}>
                  Lv {t.level} · {t.tierName}
                  {trend ? ` · ${TREND_LABEL[trend.direction] ?? ""}` : ""}
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(t.progress * 100)}%`, backgroundColor: def.color }]} />
              </View>
            </View>
          );
        })}
        <Text style={[styles.muted, { marginTop: 6 }]}>Trend compares the last 30 days with the 30 before. Open the web app for month-by-month charts.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>LIFETIME</Text>
        <Text style={styles.text}>
          {stats.totalHabitCompletions} habits · {stats.totalTasksCompleted} tasks · {stats.completeDays} complete days · {stats.questsCompleted} quests · {stats.traitsDeveloped} traits developed
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          BADGES {unlocked.length}/{data.badges.length}
        </Text>
        {globalBadges.map((b) => (
          <Text key={b.key} style={[styles.text, !b.unlockedAt && { color: colors.dim }]}>
            {b.unlockedAt ? "✓" : "·"} {b.name}
          </Text>
        ))}
      </View>

      <View style={[styles.card, styles.rowBetween]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.text}>Evening reminder (20:00)</Text>
          <Text style={styles.muted}>A nudge to keep your streak alive.</Text>
        </View>
        <Switch value={reminder} onValueChange={toggleReminder} trackColor={{ true: colors.accent }} />
      </View>

      <Pressable style={styles.signOut} onPress={signOut}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const TREND_LABEL: Record<string, string> = { up: "↑ rising", down: "↓ easing", flat: "→ steady", new: "new", idle: "" };

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 6 },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
  label: { ...type.eyebrow, marginBottom: 4 },
  text: { color: colors.text, fontSize: 15 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { ...type.muted },
  track: { height: 5, backgroundColor: colors.bg, borderRadius: 999, overflow: "hidden", marginTop: 4 },
  fill: { height: "100%" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  signOut: { borderColor: colors.border, borderWidth: 1, borderRadius: radius.control, padding: 14, alignItems: "center" },
});
