"use client";

import { useCallback, useEffect, useState } from "react";
import { webAppFetch } from "./client";
import { useWebApp } from "./useWebApp";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Ошибка запроса";
}

export function useWebAppResource<T>(path: string | null) {
  const { authed } = useWebApp();
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    setError(null);
    try {
      setDataState(await webAppFetch<T>(path));
    } catch (error) {
      setError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    if (!authed || !path) {
      void Promise.resolve().then(() => setLoading(false));
      return;
    }
    void Promise.resolve().then(load);
  }, [authed, load, path]);

  const run = useCallback(async <R,>(url: string, init?: RequestInit): Promise<R> => {
    setError(null);
    try {
      const next = await webAppFetch<R>(url, init);
      setDataState(next as unknown as T);
      return next;
    } catch (error) {
      setError(messageOf(error));
      throw error;
    }
  }, []);

  const setData = useCallback((next: T | null) => setDataState(next), []);

  return { data, error, loading, authed, load, run, setData, setError };
}
