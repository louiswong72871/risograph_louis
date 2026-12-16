"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import type { PublicConfig } from "@/lib/public-config";
import type { Actor } from "@/lib/types";

type StudioContextValue = {
  loading: boolean;
  error: string | null;
  config: PublicConfig;
  user: Actor | null;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const StudioContext = createContext<StudioContextValue | null>(null);

async function loadMe(): Promise<Actor | null> {
  const response = await fetch("/api/me", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("讀取工作室狀態失敗。");
  }
  const me = (await response.json()) as { user: Actor | null };
  return me.user;
}

export function StudioProvider({
  children,
  initialConfig,
}: {
  children: React.ReactNode;
  initialConfig: PublicConfig;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<Actor | null>(null);

  const refresh = useCallback(async () => {
    const nextUser = await loadMe();
    setUser(nextUser);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadMe()
      .then((nextUser) => {
        if (cancelled) return;
        setUser(nextUser);
        setError(null);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "讀取工作室狀態失敗。");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/demo-session", { method: "DELETE" });
    if (!initialConfig.demoMode) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (url && key) {
        const supabase = createBrowserClient(url, key);
        await supabase.auth.signOut();
      }
    }
    try {
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "讀取工作室狀態失敗。");
      setLoading(false);
    }
  }, [initialConfig.demoMode, refresh]);

  const value = useMemo(
    () => ({ loading, error, config: initialConfig, user, refresh, logout }),
    [loading, error, initialConfig, user, refresh, logout],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio() {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio must be used inside StudioProvider");
  return value;
}
