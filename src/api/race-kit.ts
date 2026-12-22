import api from "@/config/axios";

type Design = {
  name: string;
  description: string | null;
  imageUrl: string | null;
};

export type RaceKit = {
  /** imageUrl: một ảnh chứa cả mặt trước và mặt sau áo. */
  shirt: (Design & { sizeChartImageUrl: string | null }) | null;
  bib: Design | null;
};

/** GET /api/v1/event/{id}/apparel — Manager xem được cả giải đang chờ duyệt. */
export async function getEventRaceKit(eventId: string): Promise<RaceKit> {
  return api.get<RaceKit, RaceKit>(
    `api/v1/event/${encodeURIComponent(eventId)}/apparel`
  );
}
