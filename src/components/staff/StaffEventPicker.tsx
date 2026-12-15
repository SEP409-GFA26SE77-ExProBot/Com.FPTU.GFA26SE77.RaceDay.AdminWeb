"use client";

import { CalendarDays } from "lucide-react";
import { useOptionalStaffEvent } from "@/context/StaffEventContext";
import {
  STAFF_PHASE_LABELS,
  STAFF_PHASE_ORDER,
  assignmentPhase,
  staffEventDateLabel,
} from "@/lib/staff-assignment";
import type { StaffAssignmentDto } from "@/api/check-in";

function optionLabel(a: StaffAssignmentDto) {
  return [a.eventName, staffEventDateLabel(a)].filter(Boolean).join(" · ");
}

/**
 * Ô chọn giải trên thanh trên của workspace staff/photographer.
 * Nhóm theo Đang diễn ra / Sắp tới / Đã qua; chọn ở đây thì mọi trang đổi theo.
 */
export default function StaffEventPicker({ className = "" }: { className?: string }) {
  const ctx = useOptionalStaffEvent();
  if (!ctx || ctx.loading || ctx.assignments.length === 0 || !ctx.selected) return null;
  const { assignments, selected, select, offline } = ctx;
  const phase = assignmentPhase(selected);

  if (assignments.length === 1) {
    return (
      <p className={`flex min-w-0 items-center gap-2 text-sm font-semibold ${className}`} title={optionLabel(selected)}>
        <CalendarDays className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
        <span className="truncate">{optionLabel(selected)}</span>
        {phase !== "upcoming" ? (
          <span className="hidden shrink-0 text-xs font-medium text-[var(--text-secondary)] md:inline">
            · {STAFF_PHASE_LABELS[phase]}
          </span>
        ) : null}
      </p>
    );
  }

  return (
    <label className={`flex min-w-0 items-center gap-2 ${className}`}>
      <CalendarDays className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
      <span className="sr-only">Giải đang làm việc</span>
      <select
        value={selected.eventId}
        onChange={(e) => select(e.target.value)}
        title={offline ? "Đang dùng danh sách đã lưu (mất mạng)" : optionLabel(selected)}
        className="h-9 w-full min-w-0 truncate rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-orange-500"
      >
        {STAFF_PHASE_ORDER.map((group) => {
          const rows = assignments.filter((a) => assignmentPhase(a) === group);
          if (rows.length === 0) return null;
          return (
            <optgroup key={group} label={STAFF_PHASE_LABELS[group]}>
              {rows.map((a) => (
                <option key={a.eventId} value={a.eventId}>
                  {optionLabel(a)}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
    </label>
  );
}
