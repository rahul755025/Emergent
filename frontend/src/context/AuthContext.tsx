import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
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

// Module-scoped so it survives AuthProvider remounts (React StrictMode / route remounts).
const processedSessionIds = new Set<string>();

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Guard against React StrictMode double-invocation processing the same session_id twice.
  const processedSids = useRef<Set<string>>(processedSessionIds);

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

  // Try to pick a session_id from a redirect URL (works for both `#session_id=...` and `?session_id=...`)
  const extractSessionId = (url: string | null | undefined): string | null => {
    if (!url) return null;
    const m = url.match(/[#?&]session_id=([^&]+)/);
    return m && m[1] ? decodeURIComponent(m[1]) : null;
  };

  const processSessionId = useCallback(async (session_id: string) => {
    if (processedSids.current.has(session_id)) return;
    processedSids.current.add(session_id);
    const res = await api.post("/auth/google/session", { session_id });
    await persistToken(res.token);
    setUser(res.user);
  }, []);

  useEffect(() => {
    let mounted = true;
    let sub: any;

    (async () => {
      try {
        // 1) On WEB: after Google redirects back, session_id lives in URL hash/query.
        //    Process it BEFORE checking stored tokens to avoid a race that punts back to login.
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const fromUrl = extractSessionId(window.location.hash) || extractSessionId(window.location.search);
          if (fromUrl) {
            try {
              await processSessionId(fromUrl);
              // Strip session_id from the URL so a refresh doesn't reprocess it.
              window.history.replaceState(null, "", window.location.pathname);
              if (mounted) setLoading(false);
              return;
            } catch (e) {
              console.log("web google session_id process failed", e);
            }
          }
        }

        // 2) On NATIVE: cold-start via a deep link (app was killed & reopened by OAuth redirect).
        if (Platform.OS !== "web") {
          const initial = await Linking.getInitialURL();
          const fromInitial = extractSessionId(initial);
          if (fromInitial) {
            try {
              await processSessionId(fromInitial);
              if (mounted) setLoading(false);
              return;
            } catch (e) {
              console.log("native cold-start session_id process failed", e);
            }
          }
          // Hot deep link listener (fallback when app is already open).
          sub = Linking.addEventListener("url", async ({ url }) => {
            const sid = extractSessionId(url);
            if (sid) {
              try { await processSessionId(sid); } catch (e) { console.log("hot url sid err", e); }
            }
          });
        }

        // 3) Fall back to any stored token.
        await refresh();
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      if (sub && sub.remove) sub.remove();
    };
  }, [refresh, processSessionId]);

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
    const sid = extractSessionId(result.url);
    if (sid) {
      await processSessionId(sid);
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
