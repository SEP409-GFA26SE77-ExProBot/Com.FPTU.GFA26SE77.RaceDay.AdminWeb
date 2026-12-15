"use client";

import { useMemo } from "react";
import type { StaffAssignmentDto, StaffStationItemDto } from "@/api/check-in";
import { useStaffEvent } from "@/context/StaffEventContext";

export function normalizeAssignmentStations(
  a?: StaffAssignmentDto | null
): { stationId: string; stationLabel: string }[] {
  if (!a) return [];
  const raw: StaffStationItemDto[] = Array.isArray(a.stations) && a.stations.length > 0
    ? a.stations
    : a.stationLabel?.trim() || a.stationId?.trim()
      ? [{ stationId: a.stationId, stationLabel: a.stationLabel }]
      : [];

  const seen = new Set<string>();
  const out: { stationId: string; stationLabel: string }[] = [];
  for (const item of raw) {
    const label = (item.stationLabel || "").trim();
    const id = (item.stationId || "").trim();
    const display = label || id;
    if (!display) continue;
    const key = `${id.toLowerCase()}::${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ stationId: id, stationLabel: display });
  }
  return out;
}

/**
 * Giải Photographer đang làm việc: đọc từ StaffEventProvider (ô chọn giải trên thanh trên),
 * nên mọi trang dùng chung một lựa chọn và lựa chọn được nhớ khi chuyển trang.
 */
export function usePhotographerEvent() {
  const { assignments, selected, select, loading, error, reload } = useStaffEvent();

  const stations = useMemo(
    () => normalizeAssignmentStations(selected),
    [selected]
  );

  return {
    assignments,
    assignment: selected,
    stations,
    eventId: selected?.eventId ?? "",
    eventName: selected?.eventName ?? "",
    selectedEventId: selected?.eventId ?? "",
    setSelectedEventId: select,
    loading,
    error:
      error ??
      (!loading && assignments.length === 0
        ? "Chưa được phân công Photographer cho giải nào."
        : null),
    reload: async () => reload(),
  };
}
