import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { colors } from "./theme";

const ITEM = 36;

export function range(from: number, to: number, step = 1, extra: number[] = []): number[] {
  const s = new Set<number>();
  for (let n = from; n <= to; n += step) s.add(n);
  extra.forEach((e) => s.add(e));
  return Array.from(s).sort((a, b) => a - b);
}

/** iOS-style dial: a snapping drum with a haptic tick per row. Replaces number steppers/inputs. */
export function Wheel({
  value,
  values,
  onChange,
  label,
  unit,
  format = String,
  rows = 3,
}: {
  value: number;
  values: number[];
  onChange: (v: number) => void;
  label?: string;
  unit?: string;
  format?: (n: number) => string;
  rows?: 3 | 5;
}) {
  const scroll = useRef<ScrollView>(null);
  const y = useRef(new Animated.Value(0)).current;
  const tick = useRef(-1);
  const [ready, setReady] = useState(false);
  const index = Math.max(0, values.indexOf(value));
  const pad = ((rows - 1) / 2) * ITEM;

  useEffect(() => {
    scroll.current?.scrollTo({ y: index * ITEM, animated: ready });
    tick.current = index;
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.y / ITEM);
    if (i !== tick.current && i >= 0 && i < values.length) {
      tick.current = i;
      Haptics.selectionAsync().catch(() => {});
    }
  }

  function onEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.max(0, Math.min(values.length - 1, Math.round(e.nativeEvent.contentOffset.y / ITEM)));
    if (values[i] !== value) onChange(values[i]!);
  }

  return (
    <View style={{ flex: 1, gap: 4 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View
        style={[styles.box, { height: rows * ITEM }]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${format(value)}${unit ? ` ${unit}` : ""}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const next = index + (e.nativeEvent.actionName === "increment" ? 1 : -1);
          if (next >= 0 && next < values.length) onChange(values[next]!);
        }}
      >
        <View pointerEvents="none" style={[styles.band, { top: pad }]} />
        <Animated.ScrollView
          ref={scroll as never}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM}
          decelerationRate="fast"
          contentContainerStyle={{ paddingVertical: pad }}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true, listener: onScroll })}
          onMomentumScrollEnd={onEnd}
          onScrollEndDrag={(e) => {
            // No momentum (slow drag): settle right away.
            if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.y) < 0.05) onEnd(e);
          }}
          nestedScrollEnabled
        >
          {values.map((v, i) => {
            const d = Animated.subtract(y, i * ITEM);
            const opacity = d.interpolate({ inputRange: [-2 * ITEM, 0, 2 * ITEM], outputRange: [0.2, 1, 0.2], extrapolate: "clamp" });
            const rotateX = d.interpolate({ inputRange: [-2 * ITEM, 0, 2 * ITEM], outputRange: ["44deg", "0deg", "-44deg"], extrapolate: "clamp" });
            return (
              <Pressable key={v} onPress={() => onChange(v)}>
                <Animated.View style={[styles.item, { opacity, transform: [{ perspective: 400 }, { rotateX }] }]}>
                  <Text style={[styles.value, v === value && styles.valueOn]}>{format(v)}</Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </Animated.ScrollView>
        {unit && (
          <View pointerEvents="none" style={[styles.unitWrap, { top: pad, height: ITEM }]}>
            <Text style={styles.unit}>{unit}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** Emoji the user can put before a task/habit title. Nothing is assigned automatically. */
export const ICONS = [
  "💧",
  "🏃",
  "🚶",
  "💪",
  "🧘",
  "🥗",
  "😴",
  "🦷",
  "📚",
  "🧠",
  "✍️",
  "🎯",
  "🙏",
  "🌱",
  "💻",
  "📧",
  "📞",
  "📈",
  "💰",
  "⏰",
  "🚀",
  "✅",
  "🔥",
  "🧹",
  "🍳",
  "🛒",
  "🐶",
  "🎨",
  "🎸",
  "🎮",
];

export function IconRow({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <View style={styles.icons}>
      <Pressable onPress={() => onChange(null)} style={[styles.iconCell, !value && styles.iconOn]} accessibilityLabel="No icon">
        <Text style={{ color: colors.dim, fontSize: 12 }}>None</Text>
      </Pressable>
      {ICONS.map((ic) => (
        <Pressable key={ic} onPress={() => onChange(ic)} style={[styles.iconCell, value === ic && styles.iconOn]} accessibilityLabel={ic}>
          <Text style={{ fontSize: 20 }}>{ic}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.dim, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  box: { borderWidth: 1, borderColor: colors.slag, borderRadius: 12, backgroundColor: colors.obsidian, overflow: "hidden" },
  band: {
    position: "absolute",
    left: 4,
    right: 4,
    height: ITEM,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,107,44,0.4)",
    backgroundColor: "rgba(255,107,44,0.1)",
    shadowColor: colors.ember,
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  item: { height: ITEM, alignItems: "center", justifyContent: "center" },
  value: { color: colors.dim, fontSize: 16, fontVariant: ["tabular-nums"] },
  valueOn: { color: colors.text, fontWeight: "800" },
  unitWrap: { position: "absolute", right: 12, justifyContent: "center" },
  unit: { color: colors.ember, fontSize: 11, fontWeight: "700" },
  icons: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  iconCell: { width: 42, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  iconOn: { backgroundColor: "rgba(255,107,44,0.15)", borderWidth: 1, borderColor: colors.ember },
});
