import api from "@/config/axios";
import { getApiErrorMessage } from "@/lib/error";

const EVENT_API = "api/v1/event";

export type StaffRegistration = {
  id: string;
  distanceId: string;
  fullName: string;
  bibNumber: string | null;
  distanceLabel: string | null;
  status: string;
  raceStatus: string;
  checkedInAtUtc: string | null;
  kitCollectedAtUtc: string | null;
  hasKitPhoto?: boolean;
  startedAtUtc: string | null;
  finishedAtUtc: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  heightCm: number | null;
  weightKg: number | null;
  bloodType: string | null;
  medicalCodes: string[] | null;
  shirtType: string | null;
  shirtSize: string | null;
  shirtColor: string | null;
};

export function listEventRegistrations(eventId: string) {
  return api.get<StaffRegistration[], StaffRegistration[]>(
    `${EVENT_API}/organizer/${encodeURIComponent(eventId)}/registrations`
  );
}

export type EmergencyContact = Omit<StaffRegistration,
  "id" | "fullName" | "distanceLabel" | "kitCollectedAtUtc" | "startedAtUtc" | "bibNumber"
  | "heightCm" | "weightKg"
> & {
  registrationId: string;
  eventId: string;
  bibNumber: string;
  runnerName: string;
  distanceName: string;
  distanceKm: number;
  email: string;
  idNumber: string | null;
  healthCertFileName: string | null;
  healthCertUrl: string | null;
  isProxy: boolean;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  waiverAccepted: boolean;
  waiverAcceptedAtUtc: string | null;
};

export function getEmergencyContact(eventId: string, bibNumber: string, distanceId?: string) {
  return api.get<EmergencyContact, EmergencyContact>(
    `${EVENT_API}/staff/events/${encodeURIComponent(eventId)}/emergency-contact`,
    { params: { bibNumber, distanceId } }
  );
}

export type CheckInPreview = {
  requiresTicketClaim?: boolean;
  canConfirmPresence?: boolean;
  kitCollectedAtUtc?: string | null;
  groupId?: string | null;
  isProxy?: boolean;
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
  /** "yyyy-MM-dd" */
  dateOfBirth?: string | null;
  gender?: string | null;
  /** Người giữ vé có ảnh giấy tờ trong hồ sơ, mở bằng getIdentityPhoto. */
  hasIdentityPhoto?: boolean;
  identityDocumentType?: "cccd" | "passport" | null;
  isGuardianDocument?: boolean;
  /** Ảnh CCCD đọc được QR nên BE đã so được với vé. */
  identityQrRead?: boolean;
  /** Ô trên vé khác với CCCD: fullName, dateOfBirth, gender, idNumber. */
  identityMismatches?: string[] | null;
  fromCache?: boolean;
};

/** Tra cứu chỉ đọc cho khung đối chiếu; staff bấm «Xác nhận check-in» mới POST /check-in. */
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
  confirmPresence?: boolean;
  eventId: string;
  bib?: string;
  qrPayload?: string;
  /** Số CCCD / giấy tờ VĐV khai khi đăng ký. Chỉ tra được khi online. */
  idNumber?: string;
  /** Giờ quét thật của lượt đồng bộ offline. */
  capturedAtUtc?: string;
};

export class CheckInError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = "CheckInError";
  }
}

/** Khung giờ check-in của một cự ly. */
export type DistanceCheckInWindow = {
  distanceId: string;
  name: string;
  opensAtLocal: string | null;
  closesAtLocal: string | null;
  /** Cự ly đã xuất phát thì không nhận check-in nữa, kể cả khi khung giờ còn mở. */
  startedAtUtc: string | null;
};

export type KitPickupInfo = {
  opensAtUtc: string | null;
  closesAtUtc: string | null;
  /** "yyyy-MM-ddTHH:mm" giờ Việt Nam. */
  opensAtLocal: string | null;
  closesAtLocal: string | null;
  location: string | null;
  isDefault: boolean;
  distances?: DistanceCheckInWindow[];
};

/** GET /api/v1/event/{eventId}/kit-pickup — giờ & địa điểm nhận kit (staff Active được xem). */
export async function getKitPickup(eventId: string): Promise<KitPickupInfo> {
  return (await api.get(`${EVENT_API}/${encodeURIComponent(eventId)}/kit-pickup`)) as KitPickupInfo;
}

export type CheckInResult = {
  requiresTicketClaim?: boolean;
  groupId?: string | null;
  isProxy?: boolean;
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
  /** BE tính theo ngày Việt Nam: ongoing | upcoming | past (đã kết thúc hoặc huỷ). */
  phase?: "ongoing" | "upcoming" | "past" | null;
  /** Cự ly được phân công (BTC gán); null = phân công cũ chưa gán cự ly. */
  distanceId?: string | null;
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
  requiresTicketClaim?: boolean;
  groupId?: string | null;
  isProxy?: boolean;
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
export async function confirmKitCollected(eventId: string, registrationId: string, photo: Blob): Promise<KitConfirmation> {
  const form = new FormData();
  form.append("file", photo, "kit-photo.jpg");
  return (await api.post(
    `${EVENT_API}/check-in/${encodeURIComponent(registrationId)}/kit/photo`,
    form,
    { params: { eventId }, headers: { "Content-Type": undefined } }
  )) as KitConfirmation;
}

export function getKitPhoto(registrationId: string, signal: AbortSignal) {
  return api.get<Blob, Blob>(
    `${EVENT_API}/registrations/${encodeURIComponent(registrationId)}/kit/photo`,
    { responseType: "blob", signal }
  );
}

/**
 * GET /api/v1/event/registrations/{id}/identity-photo: ảnh giấy tờ của người giữ vé.
 * Chỉ mở được trong giờ check-in của cự ly; BE ghi nhật ký mỗi lượt xem.
 */
export async function getIdentityPhoto(registrationId: string, signal?: AbortSignal): Promise<Blob> {
  try {
    return await api.get<Blob, Blob>(
      `${EVENT_API}/registrations/${encodeURIComponent(registrationId)}/identity-photo`,
      { responseType: "blob", signal }
    );
  } catch (e) {
    const response = (e as { response?: { status: number; data?: Blob } }).response;
    if (!response) throw new CheckInError("Không tải được ảnh vì mất kết nối. Hãy đóng rồi thử lại.");
    if (response.status === 404) throw new CheckInError("Không có ảnh giấy tờ để xem. Hãy xem giấy tờ thật.");
    // Ảnh tải dạng blob nên câu báo lỗi của BE cũng nằm trong blob.
    const data = await Promise.resolve(response.data?.text())
      .then((text) => JSON.parse(text ?? "") as { code?: string })
      .catch(() => undefined);
    throw new CheckInError(
      getApiErrorMessage(
        { response: { status: response.status, data } },
        "Không tải được ảnh. Hãy đóng rồi thử lại."
      ),
      data?.code
    );
  }
}

/** GET /api/v1/event/check-ins?eventId= */
export async function listEventCheckIns(
  eventId: string,
  groupId?: string
): Promise<CheckInListItem[]> {
  try {
    const data = await api.get(`${EVENT_API}/check-ins`, {
      params: { eventId, ...(groupId ? { groupId } : {}) },
    });
    return Array.isArray(data) ? (data as CheckInListItem[]) : [];
  } catch (e) {
    throw new Error(getApiErrorMessage(e, "Không tải được danh sách check-in."));
  }
}
