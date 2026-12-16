"use client";

import { useEffect, useState } from "react";

export function useWebApp() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const webApp = window.Telegram?.WebApp;
    if (webApp) {
      // Lets CSS scope Telegram-only tweaks (e.g. room for the expanding menu).
      root.classList.add("tg-webapp");
      webApp.ready();
      // Expand to the maximum available height first. On Bot API 8.0+ also
      // request true fullscreen (transparent Telegram header), which is what
      // users expect from a Mini App on iOS.
      webApp.expand();
      webApp.disableVerticalSwipes?.();
      if (
        typeof webApp.requestFullscreen === "function" &&
        webApp.isFullscreen === false &&
        (typeof webApp.isVersionAtLeast !== "function" || webApp.isVersionAtLeast("8.0"))
      ) {
        try {
          webApp.requestFullscreen();
        } catch {
          // Older clients can reject the request; expanded mode still works.
        }
      }
      webApp.setHeaderColor?.("#000000");
      webApp.setBackgroundColor?.("#000000");
      webApp.setBottomBarColor?.("#000000");
    } else {
      root.classList.remove("tg-webapp");
    }
    // Defer the state update so hydration and effects do not race.
    void Promise.resolve().then(() => setReady(true));
  }, []);

  const initData =
    typeof window === "undefined" ? "" : window.Telegram?.WebApp?.initData ?? "";

  return { ready, initData, authed: ready && initData.length > 0 };
}
