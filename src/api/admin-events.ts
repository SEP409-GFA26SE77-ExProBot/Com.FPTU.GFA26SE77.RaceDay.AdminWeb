import api from "@/config/axios";
import { RaceEventDto } from "@/dto/event.dto";

/** Manager event review — BE prefix /api/v1/event/manager */
const MANAGER_EVENT_API = "api/v1/event/manager";

/** GET /api/v1/event/manager/pending */
export async function listPendingEvents(): Promise<RaceEventDto[]> {
  const data = await api.get(`${MANAGER_EVENT_API}/pending`);
  return Array.isArray(data) ? data : [];
}

/** GET /api/v1/event/manager/{id} */
export async function getAdminEventById(
  eventId: string
): Promise<RaceEventDto> {
  return api.get(`${MANAGER_EVENT_API}/${eventId}`);
}

export type AdminEventStaffMember = {
  id: string;
  eventId: string;
  role: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status: string;
  stationId?: string | null;
  stationLabel?: string | null;
};

/** GET /api/v1/event/manager/{id}/staff */
export async function listManagerEventStaff(
  eventId: string
): Promise<AdminEventStaffMember[]> {
  const data = await api.get(`${MANAGER_EVENT_API}/${eventId}/staff`);
  return Array.isArray(data) ? (data as AdminEventStaffMember[]) : [];
}

/**
 * POST /api/v1/event/manager/{id}/approve
 * openRegistration false → approved (Sắp mở); true → registration-open (Đang mở)
 */
export async function approveEvent(
  eventId: string,
  openRegistration = false
): Promise<RaceEventDto> {
  return api.post(`${MANAGER_EVENT_API}/${eventId}/approve`, {
    openRegistration,
  });
}

/** POST /api/v1/event/manager/{id}/reject */
export async function rejectEvent(
  eventId: string,
  reason: string
): Promise<RaceEventDto> {
  return api.post(`${MANAGER_EVENT_API}/${eventId}/reject`, { reason });
}

/** Manager: danh sách giải, đình chỉ, kháng cáo — BE prefix /api/v1/event/manager */

export type ManagerEventListItem = {
  id: string;
  name: string;
  location: string;
  /** yyyy-MM-dd */
  date: string;
  /** API status: pending | approved | registration-open | closed | completed | suspended | rejected | cancelled */
  status: string;
  organizerName: string;
  organizerEmail: string;
  activeRunners: number;
  /** Chỉ giải đã duyệt / đang mở / đã đóng đăng ký mới đình chỉ được. */
  canSuspend: boolean;
  /** Manager đình chỉ (có hồ sơ); false khi khoá do hết hạn gói. */
  suspendedByManager: boolean;
  /** Số đơn kháng cáo của lần đình chỉ hiện tại; > 0 thì hiện nút Chi tiết. */
  appealCount: number;
  hasPendingAppeal: boolean;
};

export type ManagerEventPage = {
  items: ManagerEventListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** GET /api/v1/event/manager/events — mọi trạng thái trừ nháp. */
export async function listManagerEvents(params: {
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<ManagerEventPage> {
  return api.get(`${MANAGER_EVENT_API}/events`, {
    params: {
      status: params.status && params.status !== "all" ? params.status : undefined,
      search: params.search?.trim() || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
}

/** POST /api/v1/event/manager/{id}/suspend — chỉ đổi trạng thái giải, không xoá đăng ký/thanh toán/kết quả. */
export async function suspendEvent(eventId: string, reason: string): Promise<RaceEventDto> {
  return api.post(`${MANAGER_EVENT_API}/${eventId}/suspend`, { reason });
}

export type SuspensionAppeal = {
  id: string;
  message: string;
  evidenceLinks: string[];
  submittedAtUtc: string;
  /** pending | approved | declined */
  status: string;
  decidedAtUtc: string | null;
  decisionNote: string | null;
};

export type SuspensionRecord = {
  id: string;
  reason: string;
  suspendedAtUtc: string;
  /** Trạng thái giải trước khi đình chỉ (khôi phục khi gỡ). */
  previousStatus: string;
  /** active | lifted */
  status: string;
  liftedAtUtc: string | null;
  appeals: SuspensionAppeal[];
};

export type ManagerSuspensionDetail = {
  eventId: string;
  eventName: string;
  location: string;
  date: string;
  status: string;
  organizerName: string;
  organizerEmail: string;
  organizerPhone: string;
  activeRunners: number;
  current: SuspensionRecord | null;
  history: SuspensionRecord[];
};

/** GET /api/v1/event/manager/{id}/suspension */
export async function getManagerSuspension(eventId: string): Promise<ManagerSuspensionDetail> {
  return api.get(`${MANAGER_EVENT_API}/${eventId}/suspension`);
}

/** Approve = gỡ đình chỉ (khôi phục trạng thái trước đó). Chỉ gỡ đình chỉ được qua đây. */
export async function approveSuspensionAppeal(appealId: string, note?: string): Promise<ManagerSuspensionDetail> {
  return api.post(`${MANAGER_EVENT_API}/suspension-appeals/${appealId}/approve`, { note: note?.trim() || null });
}

/** Decline = giữ đình chỉ, BTC có thể kháng cáo lại. Bắt buộc ghi chú. */
export async function declineSuspensionAppeal(appealId: string, note: string): Promise<ManagerSuspensionDetail> {
  return api.post(`${MANAGER_EVENT_API}/suspension-appeals/${appealId}/decline`, { note: note.trim() });
}

export type EventReport = {
  id: string;
  eventId: string;
  eventName: string;
  /** safety | fraud | misinformation | organization | other */
  category: string;
  title: string;
  content: string;
  evidenceLinks: string[];
  /** open | resolved | dismissed */
  status: string;
  managerNote: string | null;
  createdAtUtc: string;
  handledAtUtc: string | null;
  reporterName: string | null;
  reporterEmail: string | null;
};

export type EventReportPage = {
  items: EventReport[];
  total: number;
  openCount: number;
  page: number;
  pageSize: number;
};

/** GET /api/v1/event/manager/reports */
export async function listEventReports(params: {
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<EventReportPage> {
  return api.get(`${MANAGER_EVENT_API}/reports`, {
    params: {
      status: params.status || undefined,
      search: params.search?.trim() || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
}

/** POST /api/v1/event/manager/reports/{id}/handle */
export async function handleEventReport(
  reportId: string,
  decision: "resolved" | "dismissed",
  note: string
): Promise<EventReport> {
  return api.post(`${MANAGER_EVENT_API}/reports/${reportId}/handle`, { decision, note: note.trim() });
}
