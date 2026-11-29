import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { LOCALES, LOCALE_INFO, type Locale } from "@habit-fire/core";
import { useI18n } from "./i18n";
import { colors, radius } from "./theme";

/** Selector buttons, one per language, each written in its own language. */
export function LanguagePicker({ onChange }: { onChange?: (l: Locale) => void }) {
  const { locale, setLocale, m } = useI18n();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={m.profile.language}>
      {LOCALES.map((l) => {
        const on = l === locale;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.option, on && styles.optionOn]}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              setLocale(l);
              onChange?.(l);
            }}
          >
            <Text style={[styles.text, on && { color: colors.accent }]}>{LOCALE_INFO[l].label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: radius.control + 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  option: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: radius.control,
    paddingHorizontal: 8,
  },
  optionOn: { backgroundColor: "rgba(139,147,255,0.15)" },
  text: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
});
