import api from "@/config/axios";

const RACE_STATUS_API = "api/v1/event/race-status";

export type RaceDecision = "dns" | "dnf" | "dq";

/** API race status: not_started | running | finished | dns | dnf | dq */
export type RaceStatusRunner = {
  bibNumber: string;
  fullName: string;
  /** "BIB-Họ tên" */
  label: string;
  raceStatus: string;
};

export type RaceStatusEntry = {
  bibNumber: string;
  fullName: string;
  label: string;
  previousStatus: string;
  raceStatus: string;
  reason: string;
  changedAtUtc: string;
  /** manual (staff/BTC) | auto (hệ thống) | simulation */
  source: string;
  changedByName: string | null;
  changedByMe: boolean;
};

/** GET /api/v1/event/race-status/lookup?eventId=&bib= — BIB → "BIB-Họ tên". */
export function lookupRaceStatusRunner(eventId: string, bib: string): Promise<RaceStatusRunner> {
  return api.get(`${RACE_STATUS_API}/lookup`, { params: { eventId, bib: bib.trim() } });
}

/** POST /api/v1/event/race-status — ghi nhận DNS / DNF / DQ theo BIB. */
export function recordRaceStatus(body: {
  eventId: string;
  bib: string;
  status: RaceDecision;
  reason: string;
}): Promise<RaceStatusEntry> {
  return api.post(RACE_STATUS_API, { ...body, bib: body.bib.trim(), reason: body.reason.trim() });
}

/** GET /api/v1/event/race-status?eventId= — các trường hợp đã ghi nhận trong giải, mới nhất trước. */
export async function listRaceStatusEntries(eventId: string): Promise<RaceStatusEntry[]> {
  const data = await api.get(RACE_STATUS_API, { params: { eventId } });
  return Array.isArray(data) ? (data as RaceStatusEntry[]) : [];
}
