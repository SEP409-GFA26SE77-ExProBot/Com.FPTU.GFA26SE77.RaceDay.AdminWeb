import type { StaffAssignmentDto } from "@/api/check-in";
import { mapAppRole } from "./role";
import { Role } from "@/interfaces/role";

export function isActiveRaceStaffAssignment(assignment: StaffAssignmentDto): boolean {
  return mapAppRole(assignment.role) === Role.RACE_STAFF
    && assignment.status.toLowerCase() === "active";
}

export function isActivePhotographerAssignment(assignment: StaffAssignmentDto): boolean {
  return (assignment.role || "").toLowerCase() === "photographer"
    && (assignment.status || "").toLowerCase() === "active";
}

export type StaffAssignmentPhase = "ongoing" | "upcoming" | "past";

export const STAFF_PHASE_LABELS: Record<StaffAssignmentPhase, string> = {
  ongoing: "Đang diễn ra",
  upcoming: "Sắp tới",
  past: "Đã qua",
};

export const STAFF_PHASE_ORDER: StaffAssignmentPhase[] = ["ongoing", "upcoming", "past"];

/** Hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd. */
export function vietnamToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function day(value?: string | null): string {
  return (value || "").slice(0, 10);
}

function lastDay(a: StaffAssignmentDto): string {
  const start = day(a.eventDate);
  const end = day(a.endDate);
  return end && end > start ? end : start;
}

/** Dùng phase của BE; BE cũ chưa trả phase thì tự tính theo ngày (khớp StaffAssignmentPhase.Of). */
export function assignmentPhase(a: StaffAssignmentDto, today = vietnamToday()): StaffAssignmentPhase {
  if (a.phase === "ongoing" || a.phase === "upcoming" || a.phase === "past") return a.phase;
  const start = day(a.eventDate);
  if (!start) return "upcoming";
  if (lastDay(a) < today) return "past";
  return start <= today ? "ongoing" : "upcoming";
}

/** Đang diễn ra → sắp tới (gần nhất trước) → đã qua (mới nhất trước), giống thứ tự /staff/me. */
export function sortStaffAssignments(items: StaffAssignmentDto[], today = vietnamToday()): StaffAssignmentDto[] {
  const rank = (a: StaffAssignmentDto) => STAFF_PHASE_ORDER.indexOf(assignmentPhase(a, today));
  return [...items].sort((a, b) => {
    const byPhase = rank(a) - rank(b);
    if (byPhase !== 0) return byPhase;
    if (assignmentPhase(a, today) === "past") {
      const byEnd = lastDay(b).localeCompare(lastDay(a));
      if (byEnd !== 0) return byEnd;
    } else {
      const byStart = (day(a.eventDate) || "9999").localeCompare(day(b.eventDate) || "9999");
      if (byStart !== 0) return byStart;
    }
    return a.eventName.localeCompare(b.eventName, "vi");
  });
}

/** "14/10/2027" hoặc "14/10/2027 – 17/10/2027". */
export function staffEventDateLabel(a: StaffAssignmentDto): string {
  const fmt = (v: string) => v.split("-").reverse().join("/");
  const start = day(a.eventDate);
  if (!start) return "";
  const end = lastDay(a);
  return end !== start ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
}

/** Giải đang chọn, nhớ giữa các trang và lần mở lại. */
const SELECTED_EVENT_KEY = "raceday.staff.selectedEventId.v1";

export function readSelectedStaffEventId(): string {
  try {
    return typeof window === "undefined" ? "" : localStorage.getItem(SELECTED_EVENT_KEY) || "";
  } catch {
    return "";
  }
}

export function saveSelectedStaffEventId(eventId: string) {
  try {
    if (typeof window !== "undefined" && eventId) localStorage.setItem(SELECTED_EVENT_KEY, eventId);
  } catch {
    /* ignore */
  }
}

/** Giải đã chọn nếu còn trong danh sách, nếu không thì giải đầu tiên (đang diễn ra / sắp tới gần nhất). */
export function pickStaffAssignment(
  items: StaffAssignmentDto[],
  preferredEventId?: string | null
): StaffAssignmentDto | null {
  return items.find((a) => a.eventId === preferredEventId) ?? items[0] ?? null;
}

/**
 * Cự ly được phân công: lấy từ BE, phân công cũ thì suy ra từ checkpoint dạng map:{distanceId}:{checkpointId}.
 * null = chưa gán cự ly (xem được mọi cự ly như trước).
 */
export function assignmentDistanceId(assignment: StaffAssignmentDto): string | null {
  if (assignment.distanceId) return assignment.distanceId;
  const ids = [assignment.stationId, ...(assignment.stations ?? []).map((s) => s.stationId)];
  for (const id of ids) {
    const match = /^map:([^:]+):/.exec(id ?? "");
    if (match) return match[1];
  }
  return null;
}

/** Staff / photographer chỉ xem bản đồ của cự ly được phân công. */
export function limitToAssignedDistance<T extends { id?: string | null }>(
  distances: T[],
  distanceId: string | null
): T[] {
  return distanceId ? distances.filter((d) => d.id === distanceId) : distances;
}
