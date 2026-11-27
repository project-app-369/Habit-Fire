import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, getToken, setToken } from "./api";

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

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (token) {
        try {
          await api("/api/me");
          setSignedIn(true);
        } catch {
          await setToken(null);
        }
      }
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api<{ token: string }>("/api/auth/login", { body: { email, password } });
    await setToken(res.token);
    setSignedIn(true);
  }, []);

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const res = await api<{ token: string }>("/api/auth/register", { body: { email, password, displayName, timezone } });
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
