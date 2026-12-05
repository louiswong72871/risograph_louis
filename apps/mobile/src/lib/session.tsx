import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { apiBaseUrl, loadConfig, loadSiteContent } from "@/lib/api";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import type { PublicConfig, SiteContent } from "@/lib/types";

const DEMO_KEY = "riso.demoRole";

WebBrowser.maybeCompleteAuthSession();

type SessionValue = {
  ready: boolean;
  config: PublicConfig | null;
  configError: string | null;
  studioName: string;
  studioTagline: string;
  homeIntro: string;
  demoRole: "customer" | null;
  accessToken: string | null;
  email: string | null;
  refresh: () => Promise<void>;
  continueAsDemoCustomer: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

let supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  supabase ??= createClient(url, key, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
  return supabase;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [content, setContent] = useState<SiteContent>({
    studio_name: STUDIO_NAME,
    studio_tagline: STUDIO_TAGLINE,
    home_intro: "",
  });
  const [demoRole, setDemoRole] = useState<"customer" | null>(null);
  const [session, setSession] = useState<Session | null>(null);

  const refresh = useCallback(async () => {
    if (!apiBaseUrl()) {
      setConfig(null);
      setConfigError("尚未設定 EXPO_PUBLIC_API_URL。要用正式網站時請填 https://risograph-studio.louis72871.workers.dev。本機開發時，實體手機請用電腦的區網 IP，不要用 localhost。");
      setContent({ studio_name: STUDIO_NAME, studio_tagline: STUDIO_TAGLINE, home_intro: "" });
      setReady(true);
      return;
    }
    let nextConfig: PublicConfig | null = null;
    try {
      nextConfig = await loadConfig();
      setConfig(nextConfig);
      setConfigError(null);
    } catch (error) {
      setConfig(null);
      setConfigError(error instanceof Error ? error.message : "讀取後端設定失敗。");
    }
    try {
      setContent(await loadSiteContent());
    } catch {
      setContent({
        studio_name: nextConfig?.studioName?.trim() || STUDIO_NAME,
        studio_tagline: STUDIO_TAGLINE,
        home_intro: "",
      });
    }
    const client = getSupabase();
    if (client) {
      // Local session only supplies the access token. apps/web calls auth.getUser before trusting it.
      const { data } = await client.auth.getSession();
      setSession(data.session);
    }
    const stored = await AsyncStorage.getItem(DEMO_KEY);
    setDemoRole(stored === "customer" ? "customer" : null);
    setReady(true);
  }, []);

  useEffect(() => {
    void refresh();
    const client = getSupabase();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const continueAsDemoCustomer = useCallback(async () => {
    await AsyncStorage.setItem(DEMO_KEY, "customer");
    setDemoRole("customer");
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const client = getSupabase();
    if (!client) {
      throw new Error("請在 apps/mobile/.env 設定 EXPO_PUBLIC_SUPABASE_URL 與 EXPO_PUBLIC_SUPABASE_ANON_KEY。這是可公開的 anon key，不是 service role。");
    }
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) throw error ?? new Error("沒有取得登入網址。");
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") return;
    const code = new URL(result.url).searchParams.get("code");
    if (!code) throw new Error("登入回傳沒有授權碼。");
    const exchanged = await client.auth.exchangeCodeForSession(code);
    if (exchanged.error) throw exchanged.error;
    setSession(exchanged.data.session);
  }, []);

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(DEMO_KEY);
    setDemoRole(null);
    const client = getSupabase();
    if (client) await client.auth.signOut();
    setSession(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      config,
      configError,
      studioName: content.studio_name || config?.studioName || STUDIO_NAME,
      studioTagline: content.studio_tagline || STUDIO_TAGLINE,
      homeIntro: content.home_intro,
      demoRole: config?.demoMode ? demoRole : null,
      accessToken: session?.access_token ?? null,
      email: session?.user.email ?? null,
      refresh,
      continueAsDemoCustomer,
      signInWithGoogle,
      signOut,
    }),
    [ready, config, configError, content, demoRole, session, refresh, continueAsDemoCustomer, signInWithGoogle, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

export function authHeaders(session: { accessToken: string | null; demoRole: "customer" | null }) {
  return {
    token: session.accessToken,
    demoRole: session.accessToken ? null : session.demoRole,
  };
}
