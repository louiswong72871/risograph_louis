import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { authMessage, recoveryOwner, singleExchange, type Action } from "./member-login";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { apiBaseUrl, loadConfig, loadSiteContent } from "@/lib/api";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import type { PublicConfig, SiteContent } from "@/lib/types";

import { pendingOrderKey } from "@/lib/pending-order";
import { draftKey } from "./order-draft";

export const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const callback = "risograph://auth/callback";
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
  userId: string | null;
  email: string | null;
  refresh: () => Promise<void>;
  continueAsDemoCustomer: () => Promise<void>;
  emailAuth: typeof emailAuth;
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

function clientOrThrow() {
  const client = getSupabase();
  if (!client) throw new Error("會員服務暫時無法使用。");
  return client;
}

async function emailAuth(action: Action, address: string, password: string) {
  const { auth } = clientOrThrow();
  const email = address.trim().toLowerCase();
  const options = expoGo ? {} : { emailRedirectTo: callback };
  if (action === "login") {
    const { data, error } = await auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      const failure = new Error(authMessage(error?.code, error?.status));
      if (error?.code === "email_not_confirmed") failure.name = "UnconfirmedEmail";
      throw failure;
    }
    return;
  }
  const result = action === "register"
    ? await auth.signUp({ email, password, options })
    : await auth.resend({ type: "signup", email, options });
  const { error } = result;
  if (error && !["email_exists", "user_already_exists"].includes(error.code ?? "")) {
    throw new Error(authMessage(error.code, error.status));
  }
  if (result.data.session) {
    await auth.signOut({ scope: "local" });
    throw new Error("會員服務尚未啟用電郵確認，請聯絡工作室。");
  }
}

export async function requestReset(email: string) {
  const { error } = await clientOrThrow().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: callback });
  if (error && error.code !== "user_not_found") throw new Error(authMessage(error.code, error.status));
}

export async function updatePassword(password: string, owner: string) {
  const { auth } = clientOrThrow();
  const identity = await auth.getUser();
  if (identity.error || identity.data.user?.id !== owner) throw new Error("重設連結已失效，請重新申請。");
  const { error } = await auth.updateUser({ password });
  if (error) throw new Error(authMessage(error.code, error.status));
  const result = await auth.signOut({ scope: "local" });
  if (result.error) throw new Error("已更新密碼，請到「我的」登出後再登入。");
}

export const finishLogin = singleExchange(async (code, flowId) => {
  const { data, error } = await clientOrThrow().auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) throw new Error("連結已失效或未能在此裝置驗證。請重新登入。");
  return recoveryOwner(data);
});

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
      setConfigError("服務暫時無法使用，請稍後再試。");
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
      setConfigError(error instanceof Error ? error.message : "未能連線，請重試。");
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
    if (expoGo) throw new Error("請使用電郵登入。");
    const client = clientOrThrow();
    const redirectTo = callback;
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) throw error ?? new Error("沒有取得登入網址。");
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") throw new Error("登入已取消，請重試。");
    const url = new URL(result.url);
    const code = url.searchParams.get("code");
    if (result.url.split("?")[0] !== callback || !code || url.searchParams.has("error")) {
      throw new Error("Google 登入未完成，請重試。");
    }
    await finishLogin(code, url.searchParams.get("sb_flow_id") ?? undefined);
  }, []);

  const signOut = useCallback(async () => {
    await AsyncStorage.multiRemove([DEMO_KEY, draftKey, pendingOrderKey]).catch(() => undefined);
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
      userId: session?.user.id ?? null,
      email: session?.user.email ?? null,
      refresh,
      continueAsDemoCustomer,
      emailAuth,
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
