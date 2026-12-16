"use client";

export function getWebAppInitData(): string {
  if (typeof window === "undefined") return "";
  return window.Telegram?.WebApp?.initData ?? "";
}

export async function webAppFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-telegram-init-data": getWebAppInitData(),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const data = (await res.json()) as T | { error: string };
  if (!res.ok) {
    throw new Error("error" in (data as object) ? (data as { error: string }).error : "Ошибка запроса");
  }
  return data as T;
}
