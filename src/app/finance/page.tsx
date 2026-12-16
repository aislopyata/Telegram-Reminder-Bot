"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type FinanceState = {
  user: { id: string; firstName: string; telegramUsername: string | null };
  month: string;
  trackers: Array<{
    trackerId: string;
    ownerUserId: string;
    ownerFirstName: string;
    ownerUsername: string | null;
    isOwner: boolean;
  }>;
  trackerId: string;
  isOwner: boolean;
  categories: Array<{ id: string; name: string }>;
  expenses: Array<{
    id: string;
    category: string;
    amount: number;
    description: string | null;
    spentOn: string;
    createdByUserId: string;
  }>;
  summary: Array<{ category: string; total: number }>;
  shares: Array<{ userId: string; firstName: string; telegramUsername: string | null }>;
  friends: Array<{ id: string; firstName: string; telegramUsername: string | null }>;
};

type ExpenseSortKey = "spentOn" | "category" | "amount" | "description";
type ExpenseSort = { key: ExpenseSortKey; dir: "asc" | "desc" };

const SORT_LABELS: Record<ExpenseSortKey, string> = {
  spentOn: "дата",
  category: "категория",
  amount: "сумма",
  description: "описание",
};

const ACCENT_COLORS = [
  "#facc15",
  "#fb923c",
  "#f472b6",
  "#a78bfa",
  "#38bdf8",
  "#4ade80",
  "#f87171",
  "#eab308",
  "#c084fc",
  "#2dd4bf",
];

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split("-").map(Number);
  const d = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function SortableHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
}: {
  label: string;
  sortKey: ExpenseSortKey;
  sort: ExpenseSort;
  onSort: (key: ExpenseSortKey) => void;
  align?: "left" | "right";
}) {
  const active = sort.key === sortKey;
  return (
    <th
      className={`px-4 py-2 ${align === "right" ? "text-right" : ""}`}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide transition hover:text-yellow-300 ${align === "right" ? "w-full justify-end" : ""}`}
      >
        {label}
        <span className={active ? "text-yellow-400" : "text-zinc-600"}>
          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </button>
    </th>
  );
}

function getInitData(): string {
  if (typeof window === "undefined") return "";
  return window.Telegram?.WebApp?.initData ?? "";
}

export default function FinancePage() {
  const [month, setMonth] = useState(currentMonth);
  const [state, setState] = useState<FinanceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initDataReady, setInitDataReady] = useState(false);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [spentOn, setSpentOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(null);
  const [selectedTrackerId, setSelectedTrackerId] = useState<string | null>(null);
  const [sort, setSort] = useState<ExpenseSort>({ key: "amount", dir: "desc" });

  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    if (webApp) {
      webApp.ready();
      webApp.expand();
      webApp.setHeaderColor?.("#000000");
      webApp.setBackgroundColor?.("#000000");
    }
    void Promise.resolve().then(() => setInitDataReady(Boolean(webApp?.initData)));
  }, []);

  const load = useCallback(async (targetMonth: string, trackerId: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ month: targetMonth });
      if (trackerId) params.set("trackerId", trackerId);
      const res = await fetch(`/api/finance?${params.toString()}`, {
        headers: { "x-telegram-init-data": getInitData() },
        cache: "no-store",
      });
      const data = (await res.json()) as FinanceState | { error: string };
      if (!res.ok) throw new Error("error" in data ? data.error : "Ошибка загрузки");
      setState(data as FinanceState);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initDataReady) void Promise.resolve().then(() => load(month, selectedTrackerId));
    else void Promise.resolve().then(() => setLoading(false));
  }, [initDataReady, load, month, selectedTrackerId]);

  const categories = useMemo(() => state?.categories ?? [], [state?.categories]);
  const matchingCategories = useMemo(() => {
    const q = category.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, category]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!state) return;
    if (!amount || !category.trim()) {
      setFormError("Укажите сумму и категорию");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-telegram-init-data": getInitData() },
        body: JSON.stringify({
          trackerId: state.trackerId,
          month,
          amount,
          category: category.trim(),
          description: description.trim() || null,
          spentOn,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не удалось сохранить расход");
      setAmount("");
      setCategory("");
      setDescription("");
      setSpentOn(month === currentMonth() ? new Date().toISOString().slice(0, 10) : `${month}-01`);
      await load(month, state.trackerId);
    } catch (e2) {
      setFormError(e2 instanceof Error ? e2.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  const deleteExpenseById = async (expenseId: string) => {
    if (!state) return;
    setDeletingExpenseId(expenseId);
    setError(null);
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", "x-telegram-init-data": getInitData() },
        body: JSON.stringify({ trackerId: state.trackerId, expenseId, month }),
      });
      const data = (await res.json()) as FinanceState | { error: string };
      if (!res.ok) throw new Error("error" in data ? data.error : "Не удалось удалить расход");
      setState(data as FinanceState);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка удаления");
    } finally {
      setDeletingExpenseId(null);
    }
  };

  const toggleShare = async (friendId: string, currentlyShared: boolean) => {
    if (!state) return;
    setBusyFriendId(friendId);
    setError(null);
    try {
      const res = await fetch("/api/finance/shares", {
        method: currentlyShared ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json", "x-telegram-init-data": getInitData() },
        body: JSON.stringify({ trackerId: state.trackerId, friendId, month }),
      });
      const data = (await res.json()) as FinanceState | { error: string };
      if (!res.ok) throw new Error("error" in data ? data.error : "Не удалось изменить доступ");
      setState(data as FinanceState);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusyFriendId(null);
    }
  };

  const collator = useMemo(() => new Intl.Collator("ru", { numeric: true, sensitivity: "base" }), []);
  const sortedExpenses = useMemo(() => {
    const items = [...(state?.expenses ?? [])];
    const multiplier = sort.dir === "asc" ? 1 : -1;
    items.sort((a, b) => {
      let result =
        sort.key === "amount"
          ? a.amount - b.amount
          : collator.compare(String(a[sort.key] ?? ""), String(b[sort.key] ?? ""));
      if (result === 0) {
        result = a.spentOn.localeCompare(b.spentOn) || collator.compare(a.category, b.category);
      }
      return result * multiplier;
    });
    return items;
  }, [state?.expenses, sort, collator]);

  if (!initDataReady) {
    return (
      <main className="app-height safe-x safe-bottom safe-top bg-black text-zinc-100">
        <div className="mx-auto max-w-lg rounded-2xl border border-yellow-400/30 bg-zinc-950 p-6">
          <h1 className="text-xl font-semibold text-yellow-400">Финансовый трекер</h1>
          <p className="mt-3 text-sm text-zinc-400">Откройте это приложение из Telegram, чтобы войти.</p>
        </div>
      </main>
    );
  }

  const pie = buildPie(state?.summary ?? []);
  const toggleSort = (key: ExpenseSortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "amount" ? "desc" : "asc" },
    );
  };

  return (
    <main className="app-height safe-x safe-bottom safe-top bg-black text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-yellow-400">Финансы</h1>
            <p className="text-xs text-zinc-500">Трекер расходов · месячные отсечки</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-yellow-400/30 bg-zinc-950 px-3 py-2">
            <button onClick={() => setMonth(shiftMonth(month, -1))} className="px-2 text-lg text-yellow-400 hover:text-yellow-300" aria-label="Предыдущий месяц">‹</button>
            <span className="min-w-[76px] text-center text-sm font-medium tabular-nums">{month}</span>
            <button onClick={() => setMonth(shiftMonth(month, 1))} className="px-2 text-lg text-yellow-400 hover:text-yellow-300" aria-label="Следующий месяц">›</button>
          </div>
        </header>

        {state && state.trackers.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-wide text-zinc-500">Трекер:</span>
            {state.trackers.map((t) => {
              const active = t.trackerId === state.trackerId;
              const label = t.isOwner
                ? "Мой трекер"
                : `Трекер ${t.ownerFirstName}${t.ownerUsername ? ` @${t.ownerUsername}` : ""}`;
              return (
                <button
                  key={t.trackerId}
                  onClick={() => setSelectedTrackerId(t.trackerId)}
                  disabled={loading}
                  className={`max-w-[220px] truncate rounded-full px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                    active
                      ? "bg-yellow-400 text-black"
                      : "border border-zinc-700 text-zinc-300 hover:border-yellow-400 hover:text-yellow-300"
                  }`}
                  title={label}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {error && <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-300">{error}</div>}

        {loading && !state ? (
          <div className="rounded-2xl border border-yellow-400/20 bg-zinc-950 p-6 text-center text-sm text-zinc-400">Загрузка…</div>
        ) : state ? (
          <>
            <section className="rounded-2xl border border-yellow-400/30 bg-zinc-950 p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-yellow-400">Новый расход</h2>
              <form onSubmit={addExpense} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs text-zinc-400">
                  Сумма *
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none focus:border-yellow-400" />
                </label>
                <label className="block text-xs text-zinc-400">
                  Дата *
                  <input type="date" value={spentOn} min={`${month}-01`} max={`${month}-${new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()}`} onChange={(e) => setSpentOn(e.target.value)} className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none focus:border-yellow-400 [color-scheme:dark]" />
                </label>
                <label className="block text-xs text-zinc-400 sm:col-span-2">
                  Категория *
                  <input value={category} onChange={(e) => setCategory(e.target.value)} list="finance-categories" placeholder="Например, еда" maxLength={80} className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none focus:border-yellow-400" />
                  <datalist id="finance-categories">
                    {categories.map((c) => <option key={c.id} value={c.name} />)}
                  </datalist>
                </label>
                {matchingCategories.length > 0 && category.trim() && (
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <span className="text-[11px] text-zinc-500">Существующие лейблы:</span>
                    {matchingCategories.slice(0, 8).map((c) => (
                      <button type="button" key={c.id} onClick={() => setCategory(c.name)} className="rounded-full border border-yellow-400/60 bg-yellow-400/15 px-2.5 py-1 text-[11px] text-yellow-300 hover:bg-yellow-400/25">
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
                <label className="block text-xs text-zinc-400 sm:col-span-2">
                  Описание (необязательно)
                  <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="Короткая заметка" className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none focus:border-yellow-400" />
                </label>
                <div className="sm:col-span-2">
                  {formError && <p className="mb-2 text-xs text-red-400">{formError}</p>}
                  <button type="submit" disabled={saving} className="w-full rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-yellow-300 disabled:opacity-50">
                    {saving ? "Сохраняем…" : "Добавить расход"}
                  </button>
                </div>
              </form>
            </section>

            <section className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
              <div className="rounded-2xl border border-yellow-400/30 bg-zinc-950 p-4">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-yellow-400">Распределение</h2>
                {pie.segments.length === 0 ? (
                  <p className="text-sm text-zinc-500">Нет расходов за месяц</p>
                ) : (
                  <>
                    <div className="mx-auto h-44 w-44 rounded-full" style={{ background: pie.gradient }} role="img" aria-label="Pie chart расходов по категориям" />
                    <div className="mt-4 space-y-1.5">
                      {pie.segments.map((s) => (
                        <div key={s.category} className="flex items-center justify-between gap-3 text-xs">
                          <span className="flex min-w-0 items-center gap-2 text-zinc-300">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
                            <span className="truncate">{s.category}</span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
                            <span className="font-semibold text-yellow-300">{formatMoney(s.amount)} ₽</span>
                            <span className="ml-2 text-zinc-500">{Math.round(s.percent)}%</span>
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-t border-zinc-800 pt-3 text-xs">
                        <span className="uppercase tracking-wide text-zinc-500">Всего</span>
                        <span className="font-semibold tabular-nums text-yellow-400">{formatMoney(pie.total)} ₽</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-yellow-400/30 bg-zinc-950">
                <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-yellow-400">Расходы</h2>
                  <span className="text-xs text-zinc-500">
                    сортировка: {SORT_LABELS[sort.key]} {sort.dir === "asc" ? "↑" : "↓"}
                  </span>
                </div>
                {state.expenses.length === 0 ? (
                  <p className="p-4 text-sm text-zinc-500">За этот месяц расходов нет.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-[11px] uppercase tracking-wide text-zinc-500">
                        <tr>
                          <SortableHeader label="Дата" sortKey="spentOn" sort={sort} onSort={toggleSort} />
                          <SortableHeader label="Категория" sortKey="category" sort={sort} onSort={toggleSort} />
                          <SortableHeader label="Сумма" sortKey="amount" sort={sort} onSort={toggleSort} align="right" />
                          <SortableHeader label="Описание" sortKey="description" sort={sort} onSort={toggleSort} />
                          <th className="px-2 py-2" aria-label="Удаление" />
                        </tr>
                      </thead>
                      <tbody>
                        {sortedExpenses.map((e) => (
                          <tr key={e.id} className="border-t border-zinc-900">
                            <td className="whitespace-nowrap px-4 py-2 text-xs tabular-nums text-zinc-400">{e.spentOn}</td>
                            <td className="px-4 py-2">
                              <span className="rounded-full border border-yellow-400/40 bg-yellow-400/10 px-2 py-0.5 text-xs text-yellow-300">{e.category}</span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right font-medium tabular-nums text-zinc-100">{formatMoney(e.amount)}</td>
                            <td className="max-w-[180px] truncate px-4 py-2 text-xs text-zinc-500">{e.description ?? "—"}</td>
                            <td className="px-2 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => void deleteExpenseById(e.id)}
                                disabled={deletingExpenseId === e.id}
                                title="Удалить расход"
                                aria-label={`Удалить расход ${e.category} ${e.amount}`}
                                className="rounded-md border border-zinc-800 px-2 py-1 text-sm leading-none text-zinc-500 transition hover:border-red-500/60 hover:text-red-400 disabled:opacity-40"
                              >
                                {deletingExpenseId === e.id ? "…" : "×"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-yellow-400/30 bg-zinc-950 p-4">
              <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-yellow-400">Доступ друзьям</h2>
              <p className="mb-3 text-xs text-zinc-500">
                {state.isOwner ? "Друзья смогут просматривать и добавлять расходы в ваш трекер." : "Этот трекер расшарен с вами его владельцем."}
              </p>
              {state.isOwner ? (
                state.friends.length === 0 ? (
                  <p className="text-sm text-zinc-500">У вас пока нет друзей в боте. Добавьте их в разделе «Друзья».</p>
                ) : (
                  <div className="space-y-2">
                    {state.friends.map((f) => {
                      const shared = state.shares.some((s) => s.userId === f.id);
                      return (
                        <div key={f.id} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-black px-3 py-2">
                          <span className="truncate text-sm text-zinc-200">
                            {f.firstName}{f.telegramUsername ? <span className="text-zinc-500"> @{f.telegramUsername}</span> : null}
                          </span>
                          <button
                            onClick={() => void toggleShare(f.id, shared)}
                            disabled={busyFriendId === f.id}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${shared ? "border border-zinc-700 text-zinc-300 hover:border-red-400 hover:text-red-300" : "bg-yellow-400 text-black hover:bg-yellow-300"}`}
                          >
                            {busyFriendId === f.id ? "…" : shared ? "Убрать доступ" : "Поделиться"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <p className="text-sm text-zinc-400">Вы можете просматривать и добавлять расходы, но не можете менять доступ.</p>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}

function buildPie(items: Array<{ category: string; total: number }>) {
  const valid = items.filter((i) => i.total > 0);
  const total = valid.reduce((acc, i) => acc + i.total, 0);
  if (total === 0 || valid.length === 0) {
    return { gradient: "", total: 0, segments: [] as Array<{ category: string; color: string; percent: number; amount: number }> };
  }
  let start = 0;
  const segments = valid.map((item, index) => {
    const percent = (item.total / total) * 100;
    const end = start + percent;
    const color = ACCENT_COLORS[index % ACCENT_COLORS.length]!;
    const segment = { category: item.category, color, percent, amount: item.total, start, end };
    start = end;
    return segment;
  });
  const gradient = `conic-gradient(${segments.map((s) => `${s.color} ${s.start}% ${s.end}%`).join(", ")})`;
  return { gradient, total, segments };
}
