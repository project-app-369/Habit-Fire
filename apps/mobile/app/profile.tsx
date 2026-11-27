import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { api, type ProfileData } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cancelDailyReminder, isReminderScheduled, scheduleDailyReminder } from "../lib/reminders";
import { colors } from "../lib/theme";

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const [data, setData] = useState<ProfileData | null>(null);
  const [reminder, setReminder] = useState(false);

  useEffect(() => {
    api<ProfileData>("/api/profile").then(setData).catch((e) => Alert.alert("Could not load", e.message));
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

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.obsidian }} />;
  const { profile, stats } = data;
  const unlocked = data.achievements.filter((a) => a.unlockedAt);

  return (
    <ScrollView contentContainerStyle={styles.content} style={{ backgroundColor: colors.obsidian }}>
      <View style={styles.card}>
        <Text style={styles.title}>{data.user.displayName}</Text>
        <Text style={styles.muted}>
          Level {profile.level.level} · {profile.totalXp} XP · best streak {profile.longestStreak}d
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>ATTRIBUTES</Text>
        {(Object.entries(profile.attributeXp) as [string, number][]).map(([k, v]) => (
          <View key={k} style={styles.rowBetween}>
            <Text style={styles.text}>{k[0]!.toUpperCase() + k.slice(1)}</Text>
            <Text style={styles.bold}>{v} XP</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>LIFETIME</Text>
        <Text style={styles.text}>
          {stats.totalHabitCompletions} habits · {stats.totalTasksCompleted} tasks · {stats.infernoDays} perfect days · {stats.questsCompleted} quests
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          ACHIEVEMENTS {unlocked.length}/{data.achievements.length}
        </Text>
        {data.achievements.map((a) => (
          <Text key={a.key} style={[styles.text, !a.unlockedAt && { color: colors.dim }]}>
            {a.unlockedAt ? "🏅" : "🔒"} {a.name}
          </Text>
        ))}
      </View>

      <View style={[styles.card, styles.rowBetween]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.text}>Evening reminder (20:00)</Text>
          <Text style={styles.muted}>A nudge to keep your streak alive.</Text>
        </View>
        <Switch value={reminder} onValueChange={toggleReminder} trackColor={{ true: colors.ember }} />
      </View>

      <Pressable style={styles.signOut} onPress={signOut}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { backgroundColor: colors.forge, borderColor: colors.slag, borderWidth: 1, borderRadius: 14, padding: 16, gap: 6 },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
  label: { color: colors.dim, fontSize: 11, letterSpacing: 1, fontWeight: "700", marginBottom: 4 },
  text: { color: colors.text, fontSize: 15 },
  bold: { color: colors.text, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  signOut: { borderColor: colors.slag, borderWidth: 1, borderRadius: 10, padding: 14, alignItems: "center" },
});
