"use client";

import { useState } from "react";
import { AppShell } from "@/components/webapp/AppShell";
import {
  Button,
  Empty,
  ErrorBox,
  FieldInput,
  FieldSelect,
  Loading,
  Panel,
  TelegramGate,
} from "@/components/webapp/ui";
import { useWebAppResource } from "@/lib/webapp/useWebAppResource";
import type { RemindersState } from "@/lib/webapp/types";

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("ru-RU");
}

const WEEKDAY_OPTIONS = [
  { value: 1, label: "пн" },
  { value: 2, label: "вт" },
  { value: 3, label: "ср" },
  { value: 4, label: "чт" },
  { value: 5, label: "пт" },
  { value: 6, label: "сб" },
  { value: 7, label: "вс" },
] as const;

export default function RemindersPage() {
  const { data, error, loading, authed, run, setError } = useWebAppResource<RemindersState>("/api/reminders");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [type, setType] = useState<"ONCE" | "RECURRING">("ONCE");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [recurrenceType, setRecurrenceType] = useState<"WEEKLY" | "MONTHLY">("WEEKLY");
  const [days, setDays] = useState<string>("");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([]);
  const [friendUserId, setFriendUserId] = useState("");
  const [saving, setSaving] = useState(false);

  const refreshPage = async (page = 1) => {
    await run<RemindersState>(`/api/reminders?page=${page}`);
  };

  const toggleWeekday = (day: number) => {
    setSelectedWeekdays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b),
    );
  };

  const submit = async () => {
    if (!text.trim()) return setError("Введите текст напоминания");
    if (type === "RECURRING" && recurrenceType === "WEEKLY" && selectedWeekdays.length === 0) {
      return setError("Выберите хотя бы один день недели");
    }
    setSaving(true);
    try {
      const recurrenceDays =
        type === "RECURRING"
          ? recurrenceType === "WEEKLY"
            ? selectedWeekdays
            : days
                .split(",")
                .map((item) => Number(item.trim()))
                .filter((item) => Number.isInteger(item) && item > 0)
          : undefined;
      await run<RemindersState>("/api/reminders", {
        method: "POST",
        body: JSON.stringify({
          action: "create",
          text: text.trim(),
          type,
          timeZone: data?.zone,
          date: type === "ONCE" ? date : undefined,
          time,
          recurrenceType: type === "RECURRING" ? recurrenceType : undefined,
          recurrenceDays,
          friendUserId: friendUserId || undefined,
        }),
      });
      setText("");
      setDate("");
      setDays("");
      setSelectedWeekdays([]);
    } finally {
      setSaving(false);
    }
  };

  const setEnabled = async (id: string, enabled: boolean) => {
    setBusyId(id);
    try {
      await run<RemindersState>("/api/reminders", {
        method: "POST",
        body: JSON.stringify({ action: "setEnabled", id, enabled, page: data?.page ?? 1 }),
      });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Удалить напоминание?")) return;
    setBusyId(id);
    try {
      await run<RemindersState>("/api/reminders", {
        method: "DELETE",
        body: JSON.stringify({ id, page: data?.page ?? 1 }),
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell title="Напоминания" subtitle="Разовые и повторяющиеся">
      {!authed ? (
        <TelegramGate />
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <Panel title="Новое напоминание" hint={`Часовой пояс: ${data.zone}`}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <FieldInput label="Текст" value={text} maxLength={2000} onChange={(event) => setText(event.target.value)} placeholder="Например, позвонить маме" />
                  </div>
                  <FieldSelect label="Тип" value={type} onChange={(event) => setType(event.target.value as "ONCE" | "RECURRING")}>
                    <option value="ONCE">Один раз</option>
                    <option value="RECURRING">Повторяющееся</option>
                  </FieldSelect>
                  <FieldInput label="Время" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
                  {type === "ONCE" ? (
                    <FieldInput label="Дата" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="[color-scheme:dark]" />
                  ) : (
                    <>
                      <FieldSelect
                        label="Повтор"
                        value={recurrenceType}
                        onChange={(event) => setRecurrenceType(event.target.value as "WEEKLY" | "MONTHLY")}
                      >
                        <option value="WEEKLY">Еженедельно</option>
                        <option value="MONTHLY">Ежемесячно</option>
                      </FieldSelect>
                      <div className="sm:col-span-2">
                        {recurrenceType === "WEEKLY" ? (
                          <div>
                            <p className="mb-2 text-sm font-medium text-zinc-200">Дни недели</p>
                            <div className="flex flex-wrap gap-2">
                              {WEEKDAY_OPTIONS.map((day) => {
                                const selected = selectedWeekdays.includes(day.value);
                                return (
                                  <button
                                    key={day.value}
                                    type="button"
                                    aria-pressed={selected}
                                    aria-label={day.label}
                                    onClick={() => toggleWeekday(day.value)}
                                    className={`flex h-11 w-11 items-center justify-center rounded-full border text-sm font-semibold transition-colors ${
                                      selected
                                        ? "border-yellow-400 bg-yellow-400 text-black"
                                        : "border-zinc-700 bg-black text-zinc-200 hover:border-zinc-500"
                                    }`}
                                  >
                                    {day.label}
                                  </button>
                                );
                              })}
                            </div>
                            <p className="mt-2 text-xs text-zinc-500">
                              {selectedWeekdays.length > 0 ? "Жёлтый — выбрано, чёрный — не выбрано." : "Выберите один или несколько дней."}
                            </p>
                          </div>
                        ) : (
                          <FieldInput
                            label="Дни месяца (1–31, через запятую)"
                            value={days}
                            onChange={(event) => setDays(event.target.value)}
                            placeholder="1,15"
                          />
                        )}
                      </div>
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <FieldSelect label="Друг (необязательно)" value={friendUserId} onChange={(event) => setFriendUserId(event.target.value)}>
                      <option value="">Без друга</option>
                      {data.friends.map((friend) => (
                        <option key={friend.id} value={friend.id}>
                          {friend.firstName}
                          {friend.telegramUsername ? ` @${friend.telegramUsername}` : ""}
                        </option>
                      ))}
                    </FieldSelect>
                  </div>
                </div>
                <Button type="button" className="mt-4 w-full" disabled={saving} onClick={() => void submit()}>
                  {saving ? "Сохраняем…" : "Добавить напоминание"}
                </Button>
              </Panel>

              <Panel title="Список" hint={`Страница ${data.page}/${data.totalPages}`}>
                {data.items.length === 0 ? (
                  <Empty>Напоминаний пока нет.</Empty>
                ) : (
                  <div className="space-y-3">
                    {data.items.map((item) => (
                      <div key={item.id} className="rounded-xl border border-zinc-800 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-zinc-100">{item.text}</p>
                            <p className="mt-1 text-xs text-zinc-500">
                              {item.type === "ONCE" ? "Один раз" : item.recurrenceType === "WEEKLY" ? "Еженедельно" : "Ежемесячно"}
                              {item.friend ? ` · друг: ${item.friend.firstName}` : ""}
                              {" · "}
                              <span className={item.status === "ACTIVE" ? "text-yellow-300" : "text-zinc-400"}>
                                {item.status === "ACTIVE" ? "активно" : "выключено"}
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-zinc-500">
                              {item.type === "ONCE"
                                ? `Дата: ${formatDate(item.scheduledAtUtc)}`
                                : `Время: ${item.localTime ?? "—"} · дни: ${(item.recurrenceDays ?? []).join(", ") || "—"}`}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <Button
                              variant="ghost"
                              disabled={busyId === item.id}
                              onClick={() => void setEnabled(item.id, item.status !== "ACTIVE")}
                            >
                              {item.status === "ACTIVE" ? "Выключить" : "Включить"}
                            </Button>
                            <Button variant="danger" disabled={busyId === item.id} onClick={() => void remove(item.id)}>
                              Удалить
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {data.totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <Button
                      variant="ghost"
                      disabled={data.page <= 1}
                      onClick={() => void refreshPage(data.page - 1)}
                    >
                      Назад
                    </Button>
                    <span className="text-xs text-zinc-500">
                      {data.page} / {data.totalPages}
                    </span>
                    <Button
                      variant="ghost"
                      disabled={data.page >= data.totalPages}
                      onClick={() => void refreshPage(data.page + 1)}
                    >
                      Вперёд
                    </Button>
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
