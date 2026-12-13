import api from "@/config/axios";
import { getApiErrorMessage } from "@/lib/error";

const EVENT_API = "api/v1/event";

export type CheckInPreview = {
  registrationId: string;
  eventId: string;
  bibNumber: string;
  fullName: string;
  idNumber?: string | null;
  status: string;
  checkedIn: boolean;
  checkedInAtUtc?: string | null;
  distanceLabel?: string | null;
  distanceKm?: number | null;
  shirtType?: string | null;
  shirtSize?: string | null;
  shirtColor?: string | null;
  fromCache?: boolean;
};

/** Tra cứu chỉ đọc; chỉ POST /check-in sau khi staff bấm Verify. */
export async function previewCheckIn(body: CheckInRequest): Promise<CheckInPreview> {
  try {
    return (await api.post(`${EVENT_API}/check-in/preview`, body)) as CheckInPreview;
  } catch (e) {
    const source = e as { response?: unknown; code?: string };
    throw Object.assign(new Error(getApiErrorMessage(e, "Không tra được thông tin runner.")), {
      response: source?.response,
      code: source?.code,
    });
  }
}

export type CheckInRequest = {
  eventId: string;
  bib?: string;
  qrPayload?: string;
  /** Số CCCD / giấy tờ VĐV khai khi đăng ký. Chỉ tra được khi online. */
  idNumber?: string;
  /** Người nhận kit hộ: cần cả họ tên và CCCD. */
  proxyName?: string;
  proxyIdNumber?: string;
  /** Lý do phát kit ngoài giờ nhận kit (khi API trả code KIT_OUTSIDE_WINDOW). */
  outsideWindowReason?: string;
  /** Giờ quét thật của lượt đồng bộ offline. */
  capturedAtUtc?: string;
};

/** API trả code này khi staff phát kit ngoài khung giờ mà chưa nhập lý do. */
export const KIT_OUTSIDE_WINDOW = "KIT_OUTSIDE_WINDOW";

export class CheckInError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = "CheckInError";
  }
}

export type KitPickupInfo = {
  opensAtUtc: string | null;
  closesAtUtc: string | null;
  /** "yyyy-MM-ddTHH:mm" giờ Việt Nam. */
  opensAtLocal: string | null;
  closesAtLocal: string | null;
  location: string | null;
  isDefault: boolean;
};

/** GET /api/v1/event/{eventId}/kit-pickup — giờ & địa điểm nhận kit (staff Active được xem). */
export async function getKitPickup(eventId: string): Promise<KitPickupInfo> {
  return (await api.get(`${EVENT_API}/${encodeURIComponent(eventId)}/kit-pickup`)) as KitPickupInfo;
}

export type CheckInResult = {
  registrationId: string;
  eventId: string;
  bibNumber: string;
  fullName: string;
  status: string;
  checkedInAtUtc: string;
  alreadyCheckedIn: boolean;
  distanceLabel?: string | null;
  distanceKm?: number | null;
  shirtType?: string | null;
  shirtSize?: string | null;
  shirtColor?: string | null;
  proxyName?: string | null;
  /** 4 số cuối CCCD người nhận hộ. */
  proxyIdNumberLast4?: string | null;
  outsideWindow?: boolean;
  outsideWindowReason?: string | null;
  /** Có khi staff đã bấm «Xác nhận đã nhận kit». */
  kitCollectedAtUtc?: string | null;
};

export type StaffStationItemDto = {
  stationId?: string | null;
  stationLabel?: string | null;
};

export type StaffAssignmentDto = {
  eventId: string;
  eventName: string;
  role: string;
  status: string;
  stationId?: string | null;
  stationLabel?: string | null;
  stations?: StaffStationItemDto[];
  eventDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
};

export async function listMyStaffAssignments(): Promise<StaffAssignmentDto[]> {
  try {
    const data = await api.get(`${EVENT_API}/staff/me`);
    return Array.isArray(data) ? (data as StaffAssignmentDto[]) : [];
  } catch (e) {
    throw new Error(getApiErrorMessage(e, "Không tải được phân công."));
  }
}

export async function checkInRegistration(
  body: CheckInRequest
): Promise<CheckInResult> {
  try {
    return (await api.post(`${EVENT_API}/check-in`, body)) as CheckInResult;
  } catch (e) {
    const data = (e as { response?: { data?: { code?: unknown } } })?.response?.data;
    const code = data && typeof data.code === "string" ? data.code : undefined;
    throw new CheckInError(getApiErrorMessage(e, "Check-in thất bại."), code);
  }
}

export type CheckInListItem = {
  registrationId: string;
  bibNumber: string;
  fullName: string;
  status: string;
  checkedIn: boolean;
  checkedInAtUtc?: string | null;
  distanceLabel?: string | null;
  distanceKm?: number | null;
  raceStatus?: string;
  kitCollectedAtUtc?: string | null;
  /** VĐV bấm «Chưa nhận kit» trên UserWeb. */
  kitNotReceivedReportedAtUtc?: string | null;
};

export type KitConfirmation = {
  registrationId: string;
  bibNumber: string;
  fullName: string;
  kitCollectedAtUtc: string;
  alreadyConfirmed: boolean;
  proxyName?: string | null;
};

/** POST /api/v1/event/check-in/{registrationId}/kit?eventId= — bước 2 sau check-in. */
export async function confirmKitCollected(eventId: string, registrationId: string): Promise<KitConfirmation> {
  return (await api.post(
    `${EVENT_API}/check-in/${encodeURIComponent(registrationId)}/kit`,
    null,
    { params: { eventId } }
  )) as KitConfirmation;
}

/** GET /api/v1/event/check-ins?eventId= */
export async function listEventCheckIns(
  eventId: string
): Promise<CheckInListItem[]> {
  try {
    const data = await api.get(`${EVENT_API}/check-ins`, {
      params: { eventId },
    });
    return Array.isArray(data) ? (data as CheckInListItem[]) : [];
  } catch (e) {
    throw new Error(getApiErrorMessage(e, "Không tải được danh sách check-in."));
  }
}
