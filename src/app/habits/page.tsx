"use client";

import { useState } from "react";
import { AppShell } from "@/components/webapp/AppShell";
import {
  Button,
  Empty,
  ErrorBox,
  FieldInput,
  IconButton,
  Loading,
  Panel,
  Progress,
  TelegramGate,
} from "@/components/webapp/ui";
import { useWebAppResource } from "@/lib/webapp/useWebAppResource";
import type { HabitsState } from "@/lib/webapp/types";

export default function HabitsPage() {
  const { data, error, loading, authed, run } = useWebAppResource<HabitsState>("/api/habits");
  const [dateInput, setDateInput] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [reminderTime, setReminderTime] = useState("09:00");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const date = dateInput ?? data?.date ?? new Date().toISOString().slice(0, 10);

  const reloadDate = async (next: string) => {
    setDateInput(next);
    await run<HabitsState>(`/api/habits?date=${encodeURIComponent(next)}`);
  };

  const create = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await run<HabitsState>("/api/habits", {
        method: "POST",
        body: JSON.stringify({ action: "create", name: name.trim(), date }),
      });
      setName("");
    } finally {
      setSaving(false);
    }
  };

  const setCompleted = async (habitId: string, completed: boolean) => {
    setBusyId(habitId);
    try {
      await run<HabitsState>("/api/habits", {
        method: "PATCH",
        body: JSON.stringify({ habitId, date, completed }),
      });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (habitId: string) => {
    if (!confirm("Удалить привычку?")) return;
    setBusyId(habitId);
    try {
      await run<HabitsState>("/api/habits", {
        method: "DELETE",
        body: JSON.stringify({ id: habitId, date }),
      });
    } finally {
      setBusyId(null);
    }
  };

  const saveReminder = async (enabled: boolean) => {
    setSaving(true);
    try {
      await run<HabitsState>("/api/habits", {
        method: "POST",
        body: JSON.stringify({
          action: enabled ? "setReminder" : "disableReminder",
          time: reminderTime,
          date,
        }),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Привычки" subtitle={`Отметки за день · статистика · ${data?.zone ?? "UTC"}`}>
      {!authed ? (
        <TelegramGate />
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <div className="flex items-center gap-3 rounded-2xl border border-yellow-400/25 bg-zinc-950 p-4">
                <span className="shrink-0 text-xs uppercase tracking-wide text-zinc-500">Дата</span>
                <input
                  type="date"
                  value={date}
                  onChange={(event) => void reloadDate(event.target.value)}
                  className="w-full min-w-0 flex-1 rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none focus:border-yellow-400 [color-scheme:dark]"
                />
              </div>

              <Panel title="Новая привычка">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Например, чтение 20 минут"
                    maxLength={100}
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-black px-3 py-2 text-sm text-zinc-100 outline-none focus:border-yellow-400"
                  />
                  <Button disabled={saving} onClick={() => void create()}>Добавить</Button>
                </div>
              </Panel>

              <Panel title={`Отметки за ${date}`}>
                {data.habits.length === 0 ? (
                  <Empty>Активных привычек пока нет.</Empty>
                ) : (
                  <div className="space-y-2">
                    {data.habits.map((habit) => (
                      <div
                        key={habit.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 px-3 py-2"
                      >
                        <label className="flex min-w-0 cursor-pointer items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={habit.completed}
                            disabled={busyId === habit.id}
                            onChange={(event) => void setCompleted(habit.id, event.target.checked)}
                            className="h-4 w-4 accent-yellow-400"
                          />
                          <span className={habit.completed ? "text-zinc-500 line-through" : "text-zinc-100"}>
                            {habit.name}
                          </span>
                        </label>
                        <IconButton
                          label="Удалить привычку"
                          variant="danger"
                          disabled={busyId === habit.id}
                          onClick={() => void remove(habit.id)}
                        >
                          ×
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel title="Напоминание о привычках" hint={data.reminder.reminderTime ?? "выключено"}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <FieldInput label="Время" type="time" value={reminderTime} onChange={(event) => setReminderTime(event.target.value)} />
                  <Button disabled={saving} onClick={() => void saveReminder(true)}>Включить / изменить</Button>
                  <Button variant="ghost" disabled={saving} onClick={() => void saveReminder(false)}>
                    Выключить
                  </Button>
                </div>
              </Panel>

              <Panel title="Статистика" hint={`${data.stats.weekStart} — ${data.stats.weekEnd}`}>
                {data.stats.habits.length === 0 ? (
                  <Empty>Статистика появится после добавления привычек.</Empty>
                ) : (
                  <div className="space-y-4">
                    {data.stats.habits.map((item) => (
                      <div key={item.id}>
                        <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate text-zinc-200">{item.name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                            неделя {item.weekRate}% · всего {item.totalRate}%
                          </span>
                        </div>
                        <Progress value={item.weekRate} />
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
