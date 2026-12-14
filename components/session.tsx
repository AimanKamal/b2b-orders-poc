"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { identitySchema, type Identity } from "@/contracts/auth";
import { Button } from "./ui/button";

type Session = {
  account: Identity | null | undefined;
  login: (accountId: string) => Promise<void>;
  logout: () => Promise<void>;
  request: (path: string, options?: RequestInit) => Promise<Response>;
};

const Context = createContext<Session | null>(null);

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error("Missing session provider");
  return session;
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    super("Request failed");
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  // Undefined during restoration. Null only after a confirmed anonymous session.
  const [account, setAccount] = useState<Identity | null>();
  const [failed, setFailed] = useState(false);
  const version = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const changing = useRef(false);
  const scope = useRef<AbortController | null>(null);
  const identityKey = useRef("");

  const publish = useCallback((identity: Identity | null | undefined) => {
    const key = identity ? JSON.stringify([identity.accountId, identity.role, identity.companyId]) : "";
    if (key !== identityKey.current) {
      scope.current?.abort();
      scope.current = identity ? new AbortController() : null;
      identityKey.current = key;
    }
    setAccount(identity);
  }, []);

  const restore = useCallback(async (hide = false) => {
    if (changing.current) return;
    const current = ++version.current;
    if (hide) {
      publish(undefined);
      setFailed(false);
    }
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      if (!response.ok && response.status !== 401) throw new ApiError(response.status);
      const identity = response.ok ? identitySchema.parse(await response.json()) : null;
      if (current === version.current) {
        publish(identity);
      }
    } catch {
      if (current === version.current) {
        publish(undefined);
        setFailed(true);
      }
    }
  }, [publish]);

  useEffect(() => {
    const activate = () => { if (!document.hidden) void restore(); };
    const invalidate = () => void restore(true);
    const show = (event: PageTransitionEvent) => { if (event.persisted) invalidate(); };
    const hide = () => { version.current++; publish(undefined); };
    const bus = typeof BroadcastChannel === "function" ? new BroadcastChannel("b2b-auth") : null;
    channel.current = bus;
    bus?.addEventListener("message", invalidate);
    window.addEventListener("focus", activate);
    document.addEventListener("visibilitychange", activate);
    window.addEventListener("pageshow", show);
    window.addEventListener("pagehide", hide);
    window.addEventListener("popstate", activate);
    let active = true;
    queueMicrotask(() => { if (active) void restore(); });
    return () => {
      active = false;
      bus?.close();
      window.removeEventListener("focus", activate);
      document.removeEventListener("visibilitychange", activate);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("popstate", activate);
    };
  }, [restore, publish]);

  async function change(accountId?: string) {
    if (changing.current) return;
    changing.current = true;
    ++version.current;
    try {
      const response = await fetch(accountId ? "/api/auth/login" : "/api/auth/logout", {
        method: "POST",
        ...(accountId && { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId }) }),
      });
      if (!response.ok) throw new ApiError(response.status);
      publish(accountId ? identitySchema.parse(await response.json()) : null);
      channel.current?.postMessage("changed");
    } finally {
      changing.current = false;
    }
  }

  const request = useCallback(async (path: string, options?: RequestInit) => {
    const session = scope.current;
    if (!session) throw new ApiError(401);
    const signal = options?.signal ? AbortSignal.any([session.signal, options.signal]) : session.signal;
    const response = await fetch(path, { cache: "no-store", ...options, signal });
    signal.throwIfAborted();
    if (response.status === 401) {
      ++version.current;
      publish(null);
    }
    if (!response.ok) throw new ApiError(response.status);
    return response;
  }, [publish]);

  if (failed) return <div role="alert">Unable to verify your session. <Button onClick={() => restore(true)}>Retry</Button></div>;
  return (
    <Context.Provider key={account ? JSON.stringify([account.accountId, account.role, account.companyId]) : "anonymous"} value={{ account, login: change, logout: () => change(), request }}>
      {children}
    </Context.Provider>
  );
}
