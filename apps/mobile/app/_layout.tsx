import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Tabs, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import { AuthProvider, useAuth } from "../lib/auth";
import { I18nProvider, useT } from "../lib/i18n";
import { FocusProvider } from "../lib/focus";
import { colors } from "../lib/theme";

function TabIcon({ glyph, focused }: { glyph: string; focused: boolean }) {
  return (
    <View
      style={{
        width: 52,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? "rgba(139,147,255,0.15)" : "transparent",
        transform: [{ scale: focused ? 1.08 : 1 }],
      }}
    >
      <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.6 }}>{glyph}</Text>
    </View>
  );
}

function Gate() {
  const { ready, signedIn } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const m = useT();

  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === "login";
    if (!signedIn && !onLogin) router.replace("/login");
    if (signedIn && onLogin) router.replace("/");
  }, [ready, signedIn, segments, router]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        // Screens slide and fade sideways when switching tabs (react-navigation bottom-tabs v7).
        animation: "shift",
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border, height: undefined, paddingTop: 6 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.dim,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
      screenListeners={{
        tabPress: () => void Haptics.selectionAsync(),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: m.nav.today,
          tabBarIcon: ({ focused }) => <TabIcon glyph="🔥" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: m.nav.tasks,
          tabBarIcon: ({ focused }) => <TabIcon glyph="☑️" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: m.focus.phase.focus,
          tabBarIcon: ({ focused }) => <TabIcon glyph="🍅" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: m.nav.profile,
          tabBarIcon: ({ focused }) => <TabIcon glyph="👤" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="login"
        options={{
          href: null,
          headerShown: false,
          tabBarStyle: { display: "none" },
        }}
      />
      <Tabs.Screen name="login" options={{ href: null, headerShown: false, tabBarStyle: { display: "none" } }} />
    </Tabs>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <AuthProvider>
        <FocusProvider>
          <StatusBar style="light" />
          <Gate />
        </FocusProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
