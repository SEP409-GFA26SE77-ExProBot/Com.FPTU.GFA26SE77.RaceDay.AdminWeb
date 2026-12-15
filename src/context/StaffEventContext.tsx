"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { listMyStaffAssignments, type StaffAssignmentDto } from "@/api/check-in";
import { isProbablyOffline, readCachedAssignment } from "@/lib/check-in-offline";
import { getApiErrorMessage } from "@/lib/error";
import {
  isActivePhotographerAssignment,
  isActiveRaceStaffAssignment,
  pickStaffAssignment,
  readSelectedStaffEventId,
  saveSelectedStaffEventId,
  sortStaffAssignments,
} from "@/lib/staff-assignment";

export type StaffEventKind = "race-staff" | "photographer";

export interface StaffEventValue {
  kind: StaffEventKind;
  /** Phân công đang hoạt động, đã sắp: đang diễn ra → sắp tới → đã qua. */
  assignments: StaffAssignmentDto[];
  selected: StaffAssignmentDto | null;
  eventId: string;
  select: (eventId: string) => void;
  loading: boolean;
  error: string | null;
  /** Đang dùng danh sách lưu sẵn vì mất mạng. */
  offline: boolean;
  reload: () => void;
}

const StaffEventContext = createContext<StaffEventValue | null>(null);

const CACHE_KEY = "raceday.staff.assignments.v1";

function readCache(kind: StaffEventKind): StaffAssignmentDto[] {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}:${kind}`);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed) ? (parsed as StaffAssignmentDto[]) : [];
  } catch {
    return [];
  }
}

/** Bản cache cũ của trang check-in (một phân công) — dùng khi chưa có cache danh sách. */
function readOfflineFallback(kind: StaffEventKind): StaffAssignmentDto[] {
  const items = readCache(kind);
  if (items.length || kind !== "race-staff") return items;
  const legacy = readCachedAssignment();
  return legacy && isActiveRaceStaffAssignment(legacy) ? [legacy] : [];
}

function writeCache(kind: StaffEventKind, items: StaffAssignmentDto[]) {
  try {
    localStorage.setItem(`${CACHE_KEY}:${kind}`, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

type LoadResult = {
  revision: number;
  items: StaffAssignmentDto[];
  error: string | null;
  offline: boolean;
};

/**
 * Giải đang làm việc của staff, dùng chung cho mọi trang trong workspace.
 * Lựa chọn được nhớ (localStorage) nên chuyển trang hay mở lại vẫn giữ giải đã chọn;
 * mặc định là giải hôm nay hoặc giải sắp tới gần nhất.
 */
export function StaffEventProvider({ kind, children }: { kind: StaffEventKind; children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const keep = kind === "photographer" ? isActivePhotographerAssignment : isActiveRaceStaffAssignment;
    listMyStaffAssignments()
      .then((rows) => {
        if (!active) return;
        const items = sortStaffAssignments(rows.filter(keep));
        writeCache(kind, items);
        setResult({ revision, items, error: null, offline: false });
      })
      .catch((e) => {
        if (!active) return;
        const cached = isProbablyOffline(e) ? sortStaffAssignments(readOfflineFallback(kind)) : [];
        setResult({
          revision,
          items: cached,
          error: cached.length ? null : getApiErrorMessage(e, "Không tải được phân công."),
          offline: cached.length > 0,
        });
      });
    return () => {
      active = false;
    };
  }, [kind, revision]);

  const select = useCallback((eventId: string) => {
    setChosenId(eventId);
    saveSelectedStaffEventId(eventId);
  }, []);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  const value = useMemo<StaffEventValue>(() => {
    const current = result?.revision === revision ? result : null;
    const assignments = current?.items ?? result?.items ?? [];
    const selected = pickStaffAssignment(assignments, chosenId ?? readSelectedStaffEventId());
    return {
      kind,
      assignments,
      selected,
      eventId: selected?.eventId ?? "",
      select,
      loading: !current,
      error: current?.error ?? null,
      offline: current?.offline ?? false,
      reload,
    };
  }, [kind, result, revision, chosenId, select, reload]);

  return <StaffEventContext.Provider value={value}>{children}</StaffEventContext.Provider>;
}

export function useStaffEvent(): StaffEventValue {
  const value = useContext(StaffEventContext);
  if (!value) throw new Error("StaffEventProvider is missing");
  return value;
}

export function useOptionalStaffEvent(): StaffEventValue | null {
  return useContext(StaffEventContext);
}
