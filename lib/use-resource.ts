"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/session";

type Request = ReturnType<typeof useSession>["request"];

export async function json<T>(request: Request, path: string, signal: AbortSignal): Promise<T> {
  return (await request(path, { signal })).json();
}

export function useResource<T>(path: string, load: (request: Request, path: string, signal: AbortSignal) => Promise<T>) {
  const { request } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ path: string; attempt: number; data?: T; error?: unknown }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(request, path, signal).then(data => {
      if (!signal.aborted) setResult({ path, attempt, data });
    }, error => {
      if (!signal.aborted) setResult({ path, attempt, error });
    });
    return () => controller.abort();
  }, [path, attempt, request, load]);
  const current = result?.path === path && result.attempt === attempt ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    retry: () => setAttempt(value => value + 1),
    replace: (data: T) => setResult({ path, attempt, data }),
  };
}
