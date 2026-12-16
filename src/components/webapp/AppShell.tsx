import Link from "next/link";

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="app-height safe-x safe-bottom safe-top bg-black text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-4">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs text-yellow-400 hover:text-yellow-300"
            >
              ← Главная
            </Link>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-yellow-400">{title}</h1>
            {subtitle && <p className="text-xs text-zinc-500">{subtitle}</p>}
          </div>
          <Link
            href="/"
            aria-label="На главную"
            className="rounded-xl border border-yellow-400/30 px-3 py-2 text-sm text-yellow-400 hover:border-yellow-400 hover:text-yellow-300"
          >
            🏠
          </Link>
        </header>
        {children}
      </div>
    </main>
  );
}
