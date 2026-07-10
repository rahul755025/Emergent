import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { storage } from "@/src/utils/storage";
import { api, AUTH_TOKEN_KEY } from "@/src/api/client";

export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  provider?: string;
  xp?: number;
  level?: number;
  streak?: number;
  badges?: string[];
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const persistToken = async (token: string) => {
    await storage.secureSet(AUTH_TOKEN_KEY, token);
  };

  const refresh = useCallback(async () => {
    try {
      const token = await storage.secureGet<string>(AUTH_TOKEN_KEY, "");
      if (!token) { setUser(null); return; }
      const me = await api.get("/auth/me");
      setUser(me);
    } catch {
      await storage.secureRemove(AUTH_TOKEN_KEY);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const loginWithEmail = async (email: string, password: string) => {
    const res = await api.post("/auth/login", { email, password });
    await persistToken(res.token);
    setUser(res.user);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const res = await api.post("/auth/register", { name, email, password });
    await persistToken(res.token);
    setUser(res.user);
  };

  const processSessionId = async (session_id: string) => {
    const res = await api.post("/auth/google/session", { session_id });
    await persistToken(res.token);
    setUser(res.user);
  };

  const loginWithGoogle = async () => {
    const redirectUrl =
      Platform.OS === "web"
        // eslint-disable-next-line no-undef
        ? (typeof window !== "undefined" ? window.location.origin + "/" : "")
        : Linking.createURL("");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

    if (Platform.OS === "web") {
      // eslint-disable-next-line no-undef
      window.location.href = authUrl;
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type !== "success" || !result.url) return;
    const url = result.url;
    // support both #session_id= and ?session_id=
    const m = url.match(/[#?&]session_id=([^&]+)/);
    if (m && m[1]) {
      await processSessionId(decodeURIComponent(m[1]));
    }
  };

  const logout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    await storage.secureRemove(AUTH_TOKEN_KEY);
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, loading, loginWithEmail, registerWithEmail, loginWithGoogle, logout, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
