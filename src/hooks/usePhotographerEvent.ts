"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  listMyStaffAssignments,
  type StaffAssignmentDto,
  type StaffStationItemDto,
} from "@/api/check-in";
import { getApiErrorMessage } from "@/lib/error";

const SELECTED_EVENT_KEY = "raceday.photographer.selectedEventId.v1";

function isPhotographer(a: StaffAssignmentDto) {
  return (a.role || "").toLowerCase() === "photographer";
}

function isActive(a: StaffAssignmentDto) {
  return (a.status || "").toLowerCase() === "active";
}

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
 * Tải phân công Photographer của tài khoản hiện tại.
 * Hỗ trợ nhiều giải & nhiều vị trí chụp (`stations[]`) cho mỗi giải.
 */
export function usePhotographerEvent() {
  const [assignments, setAssignments] = useState<StaffAssignmentDto[]>([]);
  const [selectedEventId, setSelectedEventIdState] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setSelectedEventId = useCallback((eid: string) => {
    setSelectedEventIdState(eid);
    try {
      if (typeof window !== "undefined" && eid) {
        sessionStorage.setItem(SELECTED_EVENT_KEY, eid);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const applyAssignments = useCallback((items: StaffAssignmentDto[]) => {
    const pho = items.filter(isPhotographer);
    const list = pho.length > 0 ? pho : items;
    const sorted = [...list].sort(
      (a, b) => Number(isActive(b)) - Number(isActive(a))
    );
    setAssignments(sorted);

    let savedId = "";
    try {
      if (typeof window !== "undefined") {
        savedId = sessionStorage.getItem(SELECTED_EVENT_KEY) || "";
      }
    } catch {
      /* ignore */
    }

    const matchedSaved = sorted.find((x) => x.eventId === savedId);
    const pick = matchedSaved ?? sorted[0] ?? null;
    if (pick) {
      setSelectedEventIdState(pick.eventId);
    } else {
      setSelectedEventIdState("");
      setError("Chưa được phân công Photographer cho giải nào.");
    }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listMyStaffAssignments();
      applyAssignments(items);
    } catch (e) {
      setAssignments([]);
      setSelectedEventIdState("");
      setError(getApiErrorMessage(e, "Không tải được phân công giải."));
    } finally {
      setLoading(false);
    }
  }, [applyAssignments]);

  useEffect(() => {
    let cancelled = false;
    listMyStaffAssignments()
      .then((items) => {
        if (cancelled) return;
        setError(null);
        applyAssignments(items);
      })
      .catch((e) => {
        if (cancelled) return;
        setAssignments([]);
        setSelectedEventIdState("");
        setError(getApiErrorMessage(e, "Không tải được phân công giải."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyAssignments]);

  const assignment = useMemo(
    () =>
      assignments.find((x) => x.eventId === selectedEventId) ??
      assignments[0] ??
      null,
    [assignments, selectedEventId]
  );

  const stations = useMemo(
    () => normalizeAssignmentStations(assignment),
    [assignment]
  );

  return {
    assignments,
    assignment,
    stations,
    eventId: assignment?.eventId ?? "",
    eventName: assignment?.eventName ?? "",
    selectedEventId: assignment?.eventId ?? "",
    setSelectedEventId,
    loading,
    error,
    reload,
  };
}
