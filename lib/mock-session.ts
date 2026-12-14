"use client";

import { useSyncExternalStore } from "react";
import { accounts, type MockAccount } from "./mock-accounts";

const key = "b2b-orders.demo-account";

export function readAccount() {
  try {
    const id = sessionStorage.getItem(key);
    return accounts.find((account) => account.id === id) ?? null;
  } catch {
    return null;
  }
}

function subscribe(refresh: () => void) {
  window.addEventListener("demo-session-change", refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("demo-session-change", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}

export function setAccount(account: MockAccount | null) {
  try {
    if (account) sessionStorage.setItem(key, account.id);
    else sessionStorage.removeItem(key);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event("demo-session-change"));
  return true;
}

// Undefined while hydrating, null when signed out. This is only a UI guard.
export function useMockAccount() {
  return useSyncExternalStore(subscribe, readAccount, () => undefined);
}
