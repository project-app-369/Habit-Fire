import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { badgeText, getTrait, messagesFor, tierName, traitShort, type Locale } from "@habit-fire/core";
import { api, type ProfileData, type TraitOverview } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cancelDailyReminder, isReminderScheduled, scheduleDailyReminder } from "../lib/reminders";
import { colors, type, radius } from "../lib/theme";
import { useT } from "../lib/i18n";
import { LanguagePicker } from "../lib/LanguagePicker";

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const m = useT();
  const [data, setData] = useState<ProfileData | null>(null);
  const [reminder, setReminder] = useState(false);
  const [overview, setOverview] = useState<TraitOverview | null>(null);

  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e) => Alert.alert(m.mobile.couldNotLoad, e.message));
    api<TraitOverview>("/api/traits")
      .then(setOverview)
      .catch(() => {});
    isReminderScheduled()
      .then(setReminder)
      .catch(() => {});
  }, []);

  async function toggleReminder(on: boolean) {
    if (on) {
      const ok = await scheduleDailyReminder(20, 0);
      if (!ok) Alert.alert(m.mobile.notificationsOff, m.mobile.notificationsOffBody);
      setReminder(ok);
    } else {
      await cancelDailyReminder();
      setReminder(false);
    }
  }

  async function saveLocale(locale: Locale) {
    try {
      await api("/api/settings", { method: "PATCH", body: { locale } });
      // Re-schedule so the evening reminder speaks the new language too.
      if (reminder) await scheduleDailyReminder(20, 0);
    } catch (e) {
      Alert.alert(messagesFor(locale).mobile.oops, (e as Error).message);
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
        <Text style={styles.muted}>{m.mobile.profileSummary(profile.level.level, profile.totalXp, profile.longestStreak)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{m.profile.traits.toUpperCase()}</Text>
        {data.traits.map((t) => {
          const def = getTrait(t.key)!;
          const trend = overview?.traits.find((x) => x.key === t.key)?.trend;
          return (
            <View key={t.key} style={{ marginTop: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.text, { color: t.xp > 0 ? def.color : colors.dim }]}>{traitShort(m, t.key)}</Text>
                <Text style={styles.muted}>
                  {m.common.lv(t.level)} · {tierName(m, t.tier)}
                  {trend && TREND_ARROW[trend.direction] ? ` · ${TREND_ARROW[trend.direction]} ${m.trend[trend.direction]}` : ""}
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(t.progress * 100)}%`, backgroundColor: def.color }]} />
              </View>
            </View>
          );
        })}
        <Text style={[styles.muted, { marginTop: 6 }]}>{m.mobile.trendNote}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{m.profile.lifetime.toUpperCase()}</Text>
        <Text style={styles.text}>
          {m.mobile.lifetime(stats.totalHabitCompletions, stats.totalTasksCompleted, stats.completeDays, stats.questsCompleted, stats.traitsDeveloped)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{m.profile.badges(unlocked.length, data.badges.length).toUpperCase()}</Text>
        {globalBadges.map((b) => (
          <Text key={b.key} style={[styles.text, !b.unlockedAt && { color: colors.dim }]}>
            {b.unlockedAt ? "✓" : "·"} {badgeText(m, b).name}
          </Text>
        ))}
      </View>

      <View style={[styles.card, styles.rowBetween]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.text}>{m.mobile.reminderTitle}</Text>
          <Text style={styles.muted}>{m.mobile.reminderBody}</Text>
        </View>
        <Switch value={reminder} onValueChange={toggleReminder} trackColor={{ true: colors.accent }} />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{m.profile.language.toUpperCase()}</Text>
        <LanguagePicker onChange={saveLocale} />
        <Text style={styles.muted}>{m.profile.languageHint}</Text>
      </View>

      <Pressable style={styles.signOut} onPress={signOut}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>{m.profile.signOut}</Text>
      </Pressable>
    </ScrollView>
  );
}

const TREND_ARROW: Record<string, string | undefined> = {
  up: "↑",
  down: "↓",
  flat: "→",
  new: "✦",
};

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    gap: 6,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "800",
  },
  label: { ...type.eyebrow, marginBottom: 4 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { ...type.muted },
  track: { height: 5, backgroundColor: colors.bg, borderRadius: 999, overflow: "hidden", marginTop: 4 },
  fill: { height: "100%" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  signOut: { borderColor: colors.border, borderWidth: 1, borderRadius: radius.control, padding: 14, alignItems: "center" },
});
