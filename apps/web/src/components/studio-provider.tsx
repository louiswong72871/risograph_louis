"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import type { Actor } from "@/lib/types";

export type PublicConfig = {
  studioName: string;
  demoMode: boolean;
  integrations: {
    supabase: boolean;
    stripe: boolean;
    r2: boolean;
    n8n: boolean;
    payme: boolean;
  };
};

type StudioContextValue = {
  loading: boolean;
  error: string | null;
  config: PublicConfig | null;
  user: Actor | null;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const StudioContext = createContext<StudioContextValue | null>(null);

async function loadStudio(): Promise<{ config: PublicConfig; user: Actor | null }> {
  const [configResponse, meResponse] = await Promise.all([fetch("/api/config"), fetch("/api/me")]);
  if (!configResponse.ok || !meResponse.ok) {
    throw new Error("讀取工作室狀態失敗。");
  }
  const config = (await configResponse.json()) as PublicConfig;
  const me = (await meResponse.json()) as { user: Actor | null };
  return { config, user: me.user };
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [user, setUser] = useState<Actor | null>(null);

  const refresh = useCallback(async () => {
    const next = await loadStudio();
    setConfig(next.config);
    setUser(next.user);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadStudio()
      .then((next) => {
        if (cancelled) return;
        setConfig(next.config);
        setUser(next.user);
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
    if (!config?.demoMode) {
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
  }, [config?.demoMode, refresh]);

  const value = useMemo(
    () => ({ loading, error, config, user, refresh, logout }),
    [loading, error, config, user, refresh, logout],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio() {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio must be used inside StudioProvider");
  return value;
}
