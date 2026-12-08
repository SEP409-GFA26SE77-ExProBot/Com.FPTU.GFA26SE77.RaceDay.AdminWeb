"use client";

import Link from "next/link";
import { ArrowRight, Camera, Clock, Loader2, MapPin, RefreshCw } from "lucide-react";
import type { StaffAssignmentDto } from "@/api/check-in";
import { normalizeAssignmentStations } from "@/hooks/usePhotographerEvent";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";

type Props = {
  assignment: StaffAssignmentDto | null;
  assignments?: StaffAssignmentDto[];
  onSelectEvent?: (eventId: string) => void;
  loading: boolean;
  error?: string | null;
  onRefresh?: () => void;
  hideAssignmentsLink?: boolean;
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
  assignments,
  onSelectEvent,
  loading,
  error,
  onRefresh,
  hideAssignmentsLink = false,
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

  const statusActive = (assignment.status || "").toLowerCase() === "active";
  const stations = normalizeAssignmentStations(assignment);

  return (
    <section
      aria-label="Thông tin giải được phân công"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-500/25 bg-card p-4 shadow-sm"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
          <Camera className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {assignments && assignments.length > 1 && onSelectEvent ? (
              <select
                value={assignment.eventId}
                onChange={(e) => onSelectEvent(e.target.value)}
                aria-label="Chọn giải được phân công"
                className="rounded-lg border border-border bg-background px-2.5 py-1 text-sm font-extrabold text-foreground outline-none focus:border-cyan-500"
              >
                {assignments.map((a) => (
                  <option key={a.eventId} value={a.eventId}>
                    {a.eventName}
                  </option>
                ))}
              </select>
            ) : (
              <h2 className="truncate text-base font-extrabold tracking-tight text-foreground">
                {assignment.eventName}
              </h2>
            )}
            <Badge variant={statusActive ? "success" : "secondary"}>
              {statusActive ? "Đang hoạt động" : assignment.status}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              {formatStart(assignment.eventDate, assignment.startTime)} →{" "}
              {formatEnd(assignment.endDate, assignment.eventDate)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <MapPin
                className="size-3.5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              Vị trí ({stations.length}):
            </span>
            {stations.length > 0 ? (
              stations.map((st, idx) => (
                <Badge
                  key={`${st.stationId}-${st.stationLabel}-${idx}`}
                  variant="cyan"
                  className="text-[11px]"
                >
                  {st.stationLabel}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                Chưa gán vị trí cụ thể
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!hideAssignmentsLink ? (
          <Button asChild size="sm" variant="outline" className="min-h-10">
            <Link href="/photographer/assignments">
              Phân công &amp; Bản đồ
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        ) : null}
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
      </div>
    </section>
  );
}
