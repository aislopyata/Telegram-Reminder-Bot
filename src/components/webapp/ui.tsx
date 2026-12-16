const INPUT_CLASS =
  "mt-1 w-full min-w-0 max-w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-base text-zinc-100 outline-none transition focus:border-yellow-400";

export function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-yellow-400/25 bg-zinc-950 p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-yellow-400">{title}</h2>
        {hint && <span className="text-[11px] text-zinc-500">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const variants = {
    primary: "bg-yellow-400 text-black hover:bg-yellow-300 font-semibold",
    secondary: "border border-yellow-400/50 text-yellow-300 hover:bg-yellow-400/10",
    danger: "border border-red-500/40 text-red-300 hover:bg-red-500/10",
    ghost: "border border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:text-zinc-100",
  } as const;
  return (
    <button
      {...props}
      className={`rounded-lg px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
    />
  );
}

export function IconButton({
  label,
  variant = "ghost",
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      {...props}
      variant={variant}
      aria-label={label}
      title={label}
      className={`min-w-9 px-2 py-1.5 leading-none ${props.className ?? ""}`}
    >
      {props.children}
    </Button>
  );
}

export function FieldInput({
  label,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-xs text-zinc-400">
      {label}
      <input {...props} className={`${INPUT_CLASS} ${className}`} />
    </label>
  );
}

export function FieldTextarea({
  label,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block text-xs text-zinc-400">
      {label}
      <textarea {...props} className={`${INPUT_CLASS} min-h-16 resize-y`} />
    </label>
  );
}

export function FieldSelect({
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block text-xs text-zinc-400">
      {label}
      <select {...props} className={INPUT_CLASS}>
        {children}
      </select>
    </label>
  );
}

export function Loading() {
  return (
    <div className="rounded-2xl border border-yellow-400/20 bg-zinc-950 p-6 text-center text-sm text-zinc-400">
      Загрузка…
    </div>
  );
}

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-300">
      {children}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-zinc-500">{children}</p>;
}

export function TelegramGate() {
  return (
    <div className="rounded-2xl border border-yellow-400/30 bg-zinc-950 p-6 text-center">
      <h2 className="text-lg font-semibold text-yellow-400">Откройте приложение в Telegram</h2>
      <p className="mt-2 text-sm text-zinc-400">
        Для входа используется подпись мини-приложения Telegram.
      </p>
    </div>
  );
}

export function Chip({
  active,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <Button
      {...props}
      variant={active ? "primary" : "ghost"}
      className="rounded-full px-3 py-1.5 text-xs"
    >
      {children}
    </Button>
  );
}

export function Progress({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
      <div className="h-full rounded-full bg-yellow-400" style={{ width: `${pct}%` }} />
    </div>
  );
}
