import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import {
  calculateCompletionReward,
  calculateFlameStage,
  calculateLevelFromXp,
  type DifficultyTier,
} from "@habit-fire/core";

interface MobileQueueItem {
  id: string;
  title: string;
  tier: DifficultyTier;
  done: boolean;
}

const INITIAL_ITEMS: MobileQueueItem[] = [
  { id: "1", title: "Ship Habit Fire MVP", tier: "flame", done: false },
  { id: "2", title: "25m Deep Work Sprint", tier: "ember", done: false },
  { id: "3", title: "Morning Mobility", tier: "spark", done: false },
];

export default function TodayScreen() {
  const [items, setItems] = useState(INITIAL_ITEMS);
  const [xp, setXp] = useState(120);

  const completedCount = items.filter((i) => i.done).length;
  const ratio = items.length > 0 ? completedCount / items.length : 0;
  const flame = useMemo(() => calculateFlameStage(ratio), [ratio]);
  const levelInfo = useMemo(() => calculateLevelFromXp(xp), [xp]);

  function toggleItem(id: string) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextDone = !item.done;
        if (nextDone) {
          const reward = calculateCompletionReward({
            tier: item.tier,
            dailyCompletionRatio: (completedCount + 1) / prev.length,
            recentCompletionsInWindow: completedCount,
          });
          setXp((v) => v + reward.xpAwarded);
        }
        return { ...item, done: nextDone };
      }),
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Habit Fire" }} />

      <View style={styles.flameCard}>
        <Text style={styles.eyebrow}>FLAME STAGE</Text>
        <Text style={styles.flameTitle}>{flame.label}</Text>
        <Text style={styles.meta}>
          LVL {levelInfo.level} • {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp} XP •{" "}
          {Math.round(ratio * 100)}% Ignited
        </Text>
      </View>

      <View style={styles.list}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => toggleItem(item.id)}
            style={[styles.card, item.done && styles.cardDone]}
          >
            <Text style={[styles.cardTitle, item.done && styles.cardTitleDone]}>{item.title}</Text>
            <Text style={styles.tierBadge}>{item.tier.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B0C10" },
  content: { padding: 16, gap: 16 },
  flameCard: {
    backgroundColor: "#14161D",
    borderColor: "#262936",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  eyebrow: { color: "#A1A1AA", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  flameTitle: { color: "#FF6B2C", fontSize: 22, fontWeight: "800", marginTop: 4 },
  meta: { color: "#D4D4D8", fontSize: 12, marginTop: 6 },
  list: { gap: 10 },
  card: {
    backgroundColor: "#14161D",
    borderColor: "#262936",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardDone: { opacity: 0.5 },
  cardTitle: { color: "#F4F4F5", fontSize: 15, fontWeight: "600" },
  cardTitleDone: { textDecorationLine: "line-through" },
  tierBadge: { color: "#FFB84D", fontSize: 11, fontWeight: "700" },
});
