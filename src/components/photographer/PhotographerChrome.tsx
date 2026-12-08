"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { statusLabel } from "@/api/photo";

export function PhotographerPageHeader({
  title,
  description,
  icon: Icon,
  actions,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
          Workspace nhiếp ảnh · Photographer
        </p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-foreground">
          <Icon
            className="size-6 shrink-0 text-cyan-600 dark:text-cyan-400"
            aria-hidden="true"
          />
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </header>
  );
}

export function PhotoStatusBadge({ status }: { status: string }) {
  const label = statusLabel(status);
  switch (status) {
    case "matched":
    case "manual_corrected":
      return <Badge variant="success">{label}</Badge>;
    case "queued":
    case "processing":
    case "needs_review":
      return <Badge variant="pending">{label}</Badge>;
    case "runner_reported":
    case "failed":
    case "discarded":
      return <Badge variant="live">{label}</Badge>;
    default:
      return <Badge variant="secondary">{label}</Badge>;
  }
}
