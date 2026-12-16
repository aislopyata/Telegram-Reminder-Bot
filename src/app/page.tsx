"use client";

import Link from "next/link";
import { useWebAppResource } from "@/lib/webapp/useWebAppResource";
import type { MeState } from "@/lib/webapp/types";

const SECTIONS = [
  { href: "/finance", icon: "💰", title: "Финансы", description: "Расходы, категории, месячные отсечки" },
  { href: "/reminders", icon: "📋", title: "Напоминания", description: "Разовые и повторяющиеся, с друзьями" },
  { href: "/habits", icon: "✅", title: "Привычки", description: "Отметки за день и статистика" },
  { href: "/todos", icon: "📝", title: "Списки задач", description: "Общие списки с правами доступа" },
  { href: "/wishes", icon: "🎁", title: "Списки желаний", description: "Желания и ссылки, доступ друзьям" },
  { href: "/friends", icon: "👥", title: "Друзья", description: "Запросы и управление доступом" },
  { href: "/settings", icon: "⚙️", title: "Настройки", description: "Профиль и часовой пояс" },
] as const;

export default function HomePage() {
  const { data } = useWebAppResource<MeState>("/api/me");

  return (
    <main className="app-height safe-x safe-bottom safe-top bg-black text-zinc-100">
      <div className="mx-auto max-w-2xl">
        <header className="mb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-yellow-400/70">Telegram Mini App</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-yellow-400">
            {data ? `Привет, ${data.user.firstName}` : "Главное меню"}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">Выберите нужный раздел</p>
        </header>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="group rounded-2xl border border-yellow-400/25 bg-zinc-950 p-4 transition hover:border-yellow-400/70 hover:bg-zinc-900"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-2xl">{section.icon}</span>
                <span className="text-yellow-400 opacity-0 transition group-hover:opacity-100">→</span>
              </div>
              <h2 className="text-base font-semibold text-zinc-100">{section.title}</h2>
              <p className="mt-1 text-xs text-zinc-500">{section.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
