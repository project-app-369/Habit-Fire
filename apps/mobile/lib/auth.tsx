import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { isLocale, type Locale } from "@habit-fire/core";
import { api, getToken, setToken } from "./api";
import { useI18n } from "./i18n";
import { activeLocale } from "./locale";

interface AuthState {
  ready: boolean;
  signedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const { setLocale } = useI18n();

  /** Follow the language saved on the account (it may have been changed on the web). */
  const adopt = useCallback(
    (user: { locale?: string | null } | undefined) => {
      if (isLocale(user?.locale)) setLocale(user.locale as Locale);
    },
    [setLocale],
  );

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (token) {
        try {
          const me = await api<{ user?: { locale?: string | null } }>("/api/me");
          adopt(me.user);
          setSignedIn(true);
        } catch {
          await setToken(null);
        }
      }
      setReady(true);
    })();
  }, [adopt]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api<{
        token: string;
        user?: { locale?: string | null };
      }>("/api/auth/login", { body: { email, password } });
      await setToken(res.token);
      adopt(res.user);
      setSignedIn(true);
    },
    [adopt],
  );

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const res = await api<{ token: string }>("/api/auth/register", {
      body: {
        email,
        password,
        displayName,
        timezone,
        locale: activeLocale(),
      },
    });
    await setToken(res.token);
    setSignedIn(true);
  }, []);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    await setToken(null);
    setSignedIn(false);
  }, []);

  return <AuthContext.Provider value={{ ready, signedIn, signIn, register, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
