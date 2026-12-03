"use client";

import { Camera, Clock, Loader2, MapPin, RefreshCw } from "lucide-react";
import type { StaffAssignmentDto } from "@/api/check-in";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";

type Props = {
  assignment: StaffAssignmentDto | null;
  loading: boolean;
  error?: string | null;
  onRefresh?: () => void;
};

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("vi-VN");
}

function formatStart(
  eventDate?: string | null,
  startTime?: string | null
): string {
  const date = formatDate(eventDate);
  if (!startTime) return date;
  const time = startTime.length >= 5 ? startTime.slice(0, 5) : startTime;
  return date === "—" ? time : `${date} ${time}`;
}

function formatEnd(endDate?: string | null, eventDate?: string | null): string {
  if (endDate) return formatDate(endDate);
  return formatDate(eventDate);
}

export function AssignmentBanner({
  assignment,
  loading,
  error,
  onRefresh,
}: Props) {
  if (loading) {
    return (
      <div
        role="status"
        className="flex h-14 items-center gap-2.5 rounded-2xl border border-border bg-card px-4 text-sm text-muted-foreground shadow-sm"
      >
        <Loader2 className="size-4 animate-spin text-cyan-600 dark:text-cyan-400" />
        Đang tải giải được phân công…
      </div>
    );
  }

  if (!assignment) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
      >
        <span className="flex-1 font-medium">
          {error || "Chưa có giải Photographer Active được phân công."}
        </span>
        {onRefresh ? (
          <Button type="button" size="sm" variant="outline" onClick={onRefresh}>
            <RefreshCw className="size-3.5" />
            Thử lại
          </Button>
        ) : null}
      </div>
    );
  }

  const statusActive = assignment.status === "active";

  return (
    <section
      aria-label="Thông tin giải được phân công"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-500/25 bg-card p-4 shadow-sm"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
          <Camera className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-extrabold tracking-tight text-foreground">
              {assignment.eventName}
            </h2>
            <Badge variant={statusActive ? "success" : "secondary"}>
              {statusActive ? "Đang hoạt động" : assignment.status}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span className="font-semibold text-foreground">
                {assignment.stationLabel?.trim() || "Chưa gán khu vực"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {formatStart(assignment.eventDate, assignment.startTime)} →{" "}
              {formatEnd(assignment.endDate, assignment.eventDate)}
            </span>
          </div>
        </div>
      </div>

      {onRefresh ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRefresh}
          className="min-h-10 shrink-0"
        >
          <RefreshCw className="size-3.5" />
          Làm mới
        </Button>
      ) : null}
    </section>
  );
}
