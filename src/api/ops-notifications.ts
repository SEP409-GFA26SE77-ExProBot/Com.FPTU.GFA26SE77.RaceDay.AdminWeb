import api from "@/config/axios";

/** Race-day notifications stored by the server (cut-off warnings have their own API). */
export type OpsNotificationType = "KitNotReceived" | "RunnerDns" | "RunnerDnf" | "RunnerDq" | "BroomArrived";

export type OpsNotification = {
  id: string;
  eventId: string;
  eventName: string;
  type: OpsNotificationType;
  registrationId: string | null;
  bibNumber: string | null;
  runnerName: string | null;
  distanceName: string | null;
  detail: string | null;
  occurredAtUtc: string;
};

/** SSE item on the cut-off stream, event name "OpsNotification". */
export type OpsNotificationStreamItem = OpsNotification & { kind: "OpsNotification" };

export type OpsNotificationList = {
  items: OpsNotification[];
  total: number;
  page: number;
  pageSize: number;
  events: { eventId: string; eventName: string; count: number }[];
};

export const OPS_NOTIFICATION_LABELS: Record<OpsNotificationType, string> = {
  KitNotReceived: "VĐV báo chưa nhận kit",
  RunnerDns: "DNS · Không xuất phát",
  RunnerDnf: "DNF · Không hoàn thành",
  RunnerDq: "DQ · Truất quyền",
  BroomArrived: "Xe chốt đoàn tới checkpoint",
};

/** GET /api/v1/race-monitoring/notifications */
export const listOpsNotifications = (params: {
  eventId?: string;
  type?: OpsNotificationType;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<OpsNotificationList> => api.get("api/v1/race-monitoring/notifications", { params });
