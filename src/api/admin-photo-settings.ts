import api from "@/config/axios";
import { getApiErrorMessage } from "@/lib/error";

const ADMIN_OCR_API = "api/v1/photo/admin/ocr-settings";

export type PhotoOcrConfigDefaultsDto = {
  thresholdAuto: number;
  thresholdReviewMin: number;
  weightModel: number;
  weightMatch: number;
  matchAutoMin: number;
  matchReviewMin: number;
  matchBoostMax: number;
  ambiguousPenalty: number;
  ambiguousDelta: number;
  reportSoftCap: number;
  workerMaxParallel: number;
};

export type PhotoOcrConfigDto = PhotoOcrConfigDefaultsDto & {
  updatedAtUtc: string;
  updatedByUserId?: string | null;
  defaults: PhotoOcrConfigDefaultsDto;
};

export type UpdatePhotoOcrConfigPayload = {
  thresholdAuto: number;
  thresholdReviewMin: number;
  weightModel: number;
  matchAutoMin: number;
  matchReviewMin: number;
  matchBoostMax: number;
  ambiguousPenalty: number;
  ambiguousDelta: number;
  reportSoftCap: number;
  workerMaxParallel: number;
};

export async function getAdminPhotoOcrConfig(): Promise<PhotoOcrConfigDto> {
  try {
    return (await api.get(ADMIN_OCR_API)) as PhotoOcrConfigDto;
  } catch (e) {
    throw new Error(
      getApiErrorMessage(e, "Không tải được cấu hình hệ thống AI Photo OCR.")
    );
  }
}

export async function updateAdminPhotoOcrConfig(
  payload: UpdatePhotoOcrConfigPayload
): Promise<PhotoOcrConfigDto> {
  try {
    return (await api.put(ADMIN_OCR_API, payload)) as PhotoOcrConfigDto;
  } catch (e) {
    throw new Error(
      getApiErrorMessage(e, "Cập nhật cấu hình AI Photo OCR thất bại.")
    );
  }
}

export async function resetAdminPhotoOcrConfig(): Promise<PhotoOcrConfigDto> {
  try {
    return (await api.post(`${ADMIN_OCR_API}/reset`)) as PhotoOcrConfigDto;
  } catch (e) {
    throw new Error(
      getApiErrorMessage(e, "Khôi phục cấu hình mặc định thất bại.")
    );
  }
}
