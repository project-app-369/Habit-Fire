import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "../lib/auth";
import { API_URL } from "../lib/api";
import { colors, radius } from "../lib/theme";
import { useT } from "../lib/i18n";
import { LanguagePicker } from "../lib/LanguagePicker";

export default function LoginScreen() {
  const { signIn, register } = useAuth();
  const m = useT();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await signIn(email.trim(), password);
      else await register(email.trim(), password, name.trim());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Text style={styles.logo}>◆</Text>
      <Text style={styles.title}>{m.common.appName}</Text>
      <Text style={styles.subtitle}>{m.common.tagline}</Text>

      <View style={styles.card}>
        {mode === "register" && (
          <TextInput style={styles.input} placeholder={m.login.name} placeholderTextColor={colors.dim} value={name} onChangeText={setName} />
        )}
        <TextInput
          style={styles.input}
          placeholder={m.login.email}
          placeholderTextColor={colors.dim}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder={m.login.password}
          placeholderTextColor={colors.dim}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={[styles.button, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>
          <Text style={styles.buttonText}>{mode === "login" ? m.login.signIn : m.login.createAccount}</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => setMode(mode === "login" ? "register" : "login")}>
        <Text style={styles.link}>{mode === "login" ? m.login.toRegister : m.login.toLogin}</Text>
      </Pressable>
      <LanguagePicker />
      <Text style={styles.server}>{m.mobile.server(API_URL)}</Text>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: 24, gap: 12 },
  logo: { fontSize: 40, textAlign: "center", color: colors.accent },
  title: { color: colors.text, fontSize: 26, fontWeight: "800", textAlign: "center" },
  subtitle: { color: colors.muted, textAlign: "center", marginBottom: 8 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 10 },
  input: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  error: { color: colors.danger },
  button: { backgroundColor: colors.accent, borderRadius: radius.control, paddingVertical: 12, alignItems: "center" },
  buttonText: { color: colors.bg, fontWeight: "700" },
  link: { color: colors.muted, textAlign: "center", marginTop: 8 },
  server: { color: colors.dim, fontSize: 11, textAlign: "center", marginTop: 12 },
});
