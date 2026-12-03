"use client";

type Props = {
  label: string;
  percent: number;
  etaSeconds?: number | null;
  detail?: string | null;
};

function formatEta(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "Đang ước lượng…";
  }
  if (seconds < 5) return "Sắp xong";
  if (seconds < 60) return `~${Math.ceil(seconds)}s còn lại`;
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return `~${m}p ${s}s còn lại`;
}

export function TaskProgressBar({
  label,
  percent,
  etaSeconds,
  detail,
}: Props) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div className="rounded-2xl border border-border bg-card/95 px-4 py-3 text-card-foreground backdrop-blur-md">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-extrabold text-foreground">{label}</p>
        <p className="text-xs font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
          {pct}% · {formatEta(etaSeconds)}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-[width] duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      {detail ? (
        <p className="mt-2 text-xs leading-snug text-muted-foreground">{detail}</p>
      ) : null}
    </div>
  );
}
