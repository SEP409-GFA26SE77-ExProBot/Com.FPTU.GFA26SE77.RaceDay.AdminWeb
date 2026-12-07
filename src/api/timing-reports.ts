import api from "@/config/axios";

const EVENT_API = "api/v1/event";

/** Khiếu nại (dùng chung bảng) — với Race-staff: source = "race-staff". */
export type TimingReport = {
  id: string;
  eventId: string;
  eventName: string;
  distanceId: string;
  distanceName: string;
  title: string;
  content: string;
  evidenceLinks: string[];
  /** Pending | Accepted | Rejected (không phân biệt hoa thường) */
  status: string;
  responseContent: string | null;
  createdAtUtc: string;
  repliedAtUtc: string | null;
  source?: string;
  bibNumber?: string | null;
};

type MyComplaintsPage = { items: TimingReport[]; page: number; pageSize: number; totalCount: number };

/** POST /api/v1/event/{eventId}/timing-reports — Race-staff báo lỗi thời gian cho BTC. */
export async function createTimingReport(
  eventId: string,
  body: { distanceId: string; bibNumber?: string; title: string; content: string; evidenceLinks?: string[] }
): Promise<TimingReport> {
  return api.post(`${EVENT_API}/${encodeURIComponent(eventId)}/timing-reports`, {
    distanceId: body.distanceId,
    bibNumber: body.bibNumber?.trim() || null,
    title: body.title.trim(),
    content: body.content.trim(),
    evidenceLinks: (body.evidenceLinks ?? []).map((l) => l.trim()).filter(Boolean),
  });
}

/** GET /api/v1/event/complaints/mine?eventId= — báo cáo đã gửi (chỉ lấy source = race-staff). */
export async function listMyTimingReports(eventId: string): Promise<TimingReport[]> {
  const data = (await api.get(`${EVENT_API}/complaints/mine`, {
    params: { eventId, page: 1, pageSize: 50 },
  })) as MyComplaintsPage;
  return (data?.items ?? []).filter((item) => item.source === "race-staff");
}
