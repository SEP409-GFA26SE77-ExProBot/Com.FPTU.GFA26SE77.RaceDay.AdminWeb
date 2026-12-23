"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calculator,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ScanSearch,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { OcrAcademicReferencePanel } from "@/components/photographer/OcrAcademicReferencePanel";
import {
  getAdminPhotoOcrConfig,
  resetAdminPhotoOcrConfig,
  updateAdminPhotoOcrConfig,
  type PhotoOcrConfigDto,
  type UpdatePhotoOcrConfigPayload,
} from "@/api/admin-photo-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/Badge";
import { toastError, toastSuccess } from "@/lib/toast";
import { cn } from "@/lib/utils";

const DEFAULT_FORM: UpdatePhotoOcrConfigPayload = {
  thresholdAuto: 0.85,
  thresholdReviewMin: 0.5,
  weightModel: 0.7,
  matchAutoMin: 0.95,
  matchReviewMin: 0.7,
  matchBoostMax: 0.04,
  ambiguousPenalty: 0.08,
  ambiguousDelta: 0.05,
  reportSoftCap: 0.95,
  workerMaxParallel: 3,
};

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export default function AdminPhotoOcrSettingsPage() {
  const [config, setConfig] = useState<PhotoOcrConfigDto | null>(null);
  const [form, setForm] = useState<UpdatePhotoOcrConfigPayload>(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Sandbox kiểm thử công thức trực tiếp
  const [simModel, setSimModel] = useState(0.88);
  const [simMatch, setSimMatch] = useState(1.0);
  const [simAmbiguous, setSimAmbiguous] = useState(false);

  const applyDto = useCallback((dto: PhotoOcrConfigDto) => {
    setConfig(dto);
    setForm({
      thresholdAuto: dto.thresholdAuto,
      thresholdReviewMin: dto.thresholdReviewMin,
      weightModel: dto.weightModel,
      matchAutoMin: dto.matchAutoMin,
      matchReviewMin: dto.matchReviewMin,
      matchBoostMax: dto.matchBoostMax,
      ambiguousPenalty: dto.ambiguousPenalty,
      ambiguousDelta: dto.ambiguousDelta,
      reportSoftCap: dto.reportSoftCap,
      workerMaxParallel: dto.workerMaxParallel,
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const dto = await getAdminPhotoOcrConfig();
      applyDto(dto);
    } catch (e) {
      toastError(e, "Không tải được cấu hình AI Photo OCR.");
    } finally {
      setLoading(false);
    }
  }, [applyDto]);

  useEffect(() => {
    void load();
  }, [load]);

  const weightMatch = useMemo(
    () => round4(Math.max(0, 1 - form.weightModel)),
    [form.weightModel]
  );

  const validationError = useMemo(() => {
    if (form.thresholdReviewMin < 0.3 || form.thresholdReviewMin >= form.thresholdAuto) {
      return "Ngưỡng cần duyệt (ThresholdReviewMin) phải ≥ 0.30 và nhỏ hơn Ngưỡng khớp tự động (ThresholdAuto).";
    }
    if (form.reportSoftCap < form.thresholdAuto || form.reportSoftCap > 0.99) {
      return "Trần hiệu chuẩn (ReportSoftCap) phải ≥ ThresholdAuto và ≤ 0.99 (tránh báo cáo 100% ảo).";
    }
    if (form.weightModel < 0.5 || form.weightModel > 0.9) {
      return "Trọng số mô hình thị giác (WeightModel) phải nằm trong khoảng [0.50, 0.90].";
    }
    if (form.matchReviewMin < 0.5 || form.matchReviewMin >= form.matchAutoMin || form.matchAutoMin > 1.0) {
      return "Ngưỡng khớp Roster cần duyệt (MatchReviewMin) phải ≥ 0.50 và nhỏ hơn MatchAutoMin (≤ 1.00).";
    }
    if (form.matchBoostMax < 0 || form.matchBoostMax > 0.15) {
      return "Biên cộng tối đa từ Roster (MatchBoostMax) phải nằm trong [0.00, 0.15].";
    }
    if (form.ambiguousPenalty < 0.01 || form.ambiguousPenalty > 0.3) {
      return "Mức phạt nhập nhằng (AmbiguousPenalty) phải nằm trong [0.01, 0.30].";
    }
    if (form.ambiguousDelta < 0.01 || form.ambiguousDelta > 0.2) {
      return "Khoảng cách phát hiện nhập nhằng (AmbiguousDelta) phải nằm trong [0.01, 0.20].";
    }
    if (form.workerMaxParallel < 1 || form.workerMaxParallel > 8) {
      return "Số luồng Worker song song phải từ 1 đến 8.";
    }
    return null;
  }, [form]);

  const sandbox = useMemo(() => {
    const rawModel = Math.max(0, Math.min(1, simModel));
    const calibratedModel = rawModel >= 0.999 ? form.reportSoftCap : rawModel;
    const match = Math.max(0, Math.min(1, simMatch));
    const weighted =
      form.weightModel * calibratedModel +
      weightMatch * match -
      (simAmbiguous ? form.ambiguousPenalty : 0);
    const boostCap = calibratedModel + form.matchBoostMax;
    const afterBoostCap = Math.min(weighted, boostCap);
    const finalConf = Math.max(
      0,
      Math.min(form.reportSoftCap, round4(afterBoostCap))
    );

    let decision: "matched" | "needs_review" | "discarded" = "discarded";
    let decisionLabel = "Loại bỏ (Discarded)";
    let decisionDesc =
      "Điểm đối soát Roster dưới sàn hoặc độ tin cậy thấp hơn ngưỡng hậu kiểm.";

    if (
      !simAmbiguous &&
      match >= form.matchAutoMin &&
      finalConf >= form.thresholdAuto
    ) {
      decision = "matched";
      decisionLabel = "Tự động Khớp (Matched)";
      decisionDesc =
        "Đủ độ tin cậy thị giác + khớp chính xác BIB trong Roster giải → sẵn sàng cho Photographer xuất bản.";
    } else if (
      match >= form.matchReviewMin &&
      (finalConf >= form.thresholdReviewMin ||
        simAmbiguous ||
        match < form.matchAutoMin)
    ) {
      decision = "needs_review";
      decisionLabel = "Chuyển Hậu kiểm (NeedsReview)";
      decisionDesc =
        "Có tín hiệu BIB thuộc giải nhưng bị khuất một phần, nhập nhằng hoặc độ tin cậy trung bình → Photographer kiểm tra tay.";
    }

    return {
      calibratedModel,
      weighted: round4(weighted),
      boostCap: round4(boostCap),
      finalConf,
      decision,
      decisionLabel,
      decisionDesc,
    };
  }, [form, weightMatch, simModel, simMatch, simAmbiguous]);

  const handleSave = async () => {
    if (validationError) {
      toastError(validationError);
      return;
    }
    setSaving(true);
    try {
      const updated = await updateAdminPhotoOcrConfig(form);
      applyDto(updated);
      toastSuccess(
        "Đã lưu cấu hình AI Photo OCR mới và ghi vào Nhật ký hệ thống (AuditLog)."
      );
    } catch (e) {
      toastError(e, "Không thể lưu cấu hình.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const updated = await resetAdminPhotoOcrConfig();
      applyDto(updated);
      toastSuccess("Đã khôi phục bộ thông số chuẩn mặc định.");
    } catch (e) {
      toastError(e, "Không thể khôi phục mặc định.");
    } finally {
      setResetting(false);
    }
  };

  const setNum = (key: keyof UpdatePhotoOcrConfigPayload, val: string) => {
    const parsed = Number(val);
    if (Number.isNaN(parsed)) return;
    setForm((prev) => ({
      ...prev,
      [key]: key === "workerMaxParallel" ? Math.round(parsed) : parsed,
    }));
  };

  return (
    <RouteTab tab="settings">
      <div className="mx-auto max-w-6xl space-y-6 px-1 py-2 animate-slide-up">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                <ScanSearch className="size-5" />
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-foreground">
                Cấu hình Hệ thống AI Photo OCR &amp; Roster Fusion
              </h1>
              <Badge
                variant="secondary"
                className="bg-violet-500/15 text-violet-700 dark:text-violet-300"
              >
                ADMIN ONLY
              </Badge>
            </div>
            <p className="max-w-3xl text-xs text-muted-foreground">
              Quản trị tập trung toàn bộ ngưỡng phân luồng tự động, trần hiệu chuẩn xác suất (Soft-Cap) và trọng số hợp nhất giữa mô hình thị giác (YOLOv8n + PaddleOCR PP-OCRv5) với danh sách BIB của giải đấu.
            </p>
            {config?.updatedAtUtc ? (
              <p className="text-[11px] text-muted-foreground">
                Cập nhật gần nhất:{" "}
                <span className="font-semibold text-foreground">
                  {new Date(config.updatedAtUtc).toLocaleString("vi-VN")}
                </span>{" "}
                ·{" "}
                <Link
                  href="/audit"
                  className="inline-flex items-center gap-1 font-semibold text-violet-600 hover:underline dark:text-violet-400"
                >
                  <ClipboardList className="size-3.5" />
                  Xem vết thay đổi trong Nhật ký hệ thống
                </Link>
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading || saving || resetting}
              onClick={() => void load()}
            >
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
              Tải lại
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loading || saving || resetting}
              onClick={() => void handleReset()}
              className="border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
            >
              {resetting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RotateCcw className="size-4" />
              )}
              Khôi phục chuẩn mặc định
            </Button>
            <Button
              type="button"
              disabled={loading || saving || resetting || Boolean(validationError)}
              onClick={() => void handleSave()}
              className="bg-violet-600 text-white hover:bg-violet-500"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Lưu cấu hình
            </Button>
          </div>
        </div>

        {/* Phân tách vai trò Quản trị (Governance Rationale) */}
        <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 text-xs leading-relaxed text-foreground">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-400" />
            <div className="space-y-1">
              <p className="font-extrabold text-violet-900 dark:text-violet-200">
                Nguyên tắc phân quyền quản trị tham số AI (Separation of Duties)
              </p>
              <p className="text-muted-foreground">
                Cấu hình này được đặt tại{" "}
                <strong className="text-foreground">Quản trị viên hệ thống (ADMIN)</strong>, không mở cho{" "}
                <strong className="text-foreground">Photographer</strong> (tránh xung đột lợi ích khi nhân sự hiện trường tự hạ ngưỡng để bỏ qua bước hậu kiểm thủ công) và tách khỏi{" "}
                <strong className="text-foreground">Manager</strong> (vốn phụ trách nghiệp vụ duyệt giải, gói dịch vụ và tài chính). Mọi thao tác chỉnh sửa đều lưu vết trước/sau vào{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">audit.audit_entries</code>.
              </p>
            </div>
          </div>
        </div>

        {validationError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
          >
            {validationError}
          </div>
        ) : null}

        {/* Công thức đang áp dụng */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Info className="size-4 text-violet-600 dark:text-violet-400" />
            Công thức Hợp nhất Độ tin cậy (Roster-Aware Confidence Fusion) đang áp dụng
          </h2>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed">
              <p className="text-[11px] font-sans font-bold uppercase tracking-wide text-muted-foreground">
                Bước 1 — Tổ hợp tuyến tính có phạt nhập nhằng
              </p>
              <p className="mt-1 font-bold text-foreground">
                C_raw = {form.weightModel.toFixed(2)} × C_model +{" "}
                {weightMatch.toFixed(2)} × S_match − (I_amb ×{" "}
                {form.ambiguousPenalty.toFixed(2)})
              </p>
              <p className="mt-2 text-[11px] font-sans font-bold uppercase tracking-wide text-muted-foreground">
                Bước 2 — Chống kích ảo từ Roster &amp; Trần hiệu chuẩn Soft-Cap
              </p>
              <p className="mt-1 font-bold text-violet-700 dark:text-violet-300">
                C_final = clamp( min(C_raw, C_model +{" "}
                {form.matchBoostMax.toFixed(2)}), 0,{" "}
                {form.reportSoftCap.toFixed(2)} )
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3.5 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Quy tắc phân luồng 3 nhánh sau khi tính C_final
              </p>
              <ul className="space-y-1.5">
                <li className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    1. Tự động Khớp (Matched)
                  </span>
                  <span className="font-mono text-[11px]">
                    !Ambiguous &amp;&amp; S_match ≥ {form.matchAutoMin.toFixed(2)} &amp;&amp; C_final ≥{" "}
                    {form.thresholdAuto.toFixed(2)}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    2. Chuyển Hậu kiểm (NeedsReview)
                  </span>
                  <span className="font-mono text-[11px]">
                    S_match ≥ {form.matchReviewMin.toFixed(2)} &amp;&amp; (C_final ≥{" "}
                    {form.thresholdReviewMin.toFixed(2)} || Ambiguous || Partial)
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    3. Loại bỏ nhiễu (Discarded)
                  </span>
                  <span className="font-mono text-[11px]">
                    S_match &lt; {form.matchReviewMin.toFixed(2)} (biển quảng cáo, km, năm…)
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Form 3 nhóm tham số */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Nhóm 1 */}
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <Sliders className="size-4 text-emerald-600 dark:text-emerald-400" />
                1. Ngưỡng phân luồng &amp; Hiệu chuẩn
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Quyết định ranh giới tự động gắn BIB, đẩy sang hàng sửa tay và trần báo cáo xác suất.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="thr-auto">ThresholdAuto (Ngưỡng tự động khớp)</label>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    {(form.thresholdAuto * 100).toFixed(1)}%
                  </span>
                </div>
                <Input
                  id="thr-auto"
                  type="number"
                  step="0.01"
                  min="0.50"
                  max="0.99"
                  value={form.thresholdAuto}
                  onChange={(e) => setNum("thresholdAuto", e.target.value)}
                  className="mt-1 font-mono"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Mặc định: 0.85 (85%). Hạ ngưỡng tăng Recall nhưng giảm Precision tự động.
                </p>
              </div>

              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="thr-review">ThresholdReviewMin (Sàn hậu kiểm)</label>
                  <span className="font-mono text-amber-600 dark:text-amber-400">
                    {(form.thresholdReviewMin * 100).toFixed(1)}%
                  </span>
                </div>
                <Input
                  id="thr-review"
                  type="number"
                  step="0.01"
                  min="0.30"
                  max="0.95"
                  value={form.thresholdReviewMin}
                  onChange={(e) => setNum("thresholdReviewMin", e.target.value)}
                  className="mt-1 font-mono"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Mặc định: 0.50 (50%). Giữ ảnh nghi ngờ/bị che để Photographer duyệt tay thay vì mất ảnh.
                </p>
              </div>

              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="soft-cap">ReportSoftCap (Trần hiệu chuẩn)</label>
                  <span className="font-mono text-violet-600 dark:text-violet-400">
                    {(form.reportSoftCap * 100).toFixed(1)}%
                  </span>
                </div>
                <Input
                  id="soft-cap"
                  type="number"
                  step="0.01"
                  min="0.50"
                  max="0.99"
                  value={form.reportSoftCap}
                  onChange={(e) => setNum("reportSoftCap", e.target.value)}
                  className="mt-1 font-mono"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Mặc định: 0.95 (95%). Khắc phục hiện tượng mạng CTC/Softmax tự tin quá mức (Guo et al., ICML 2017).
                </p>
              </div>
            </div>
          </section>

          {/* Nhóm 2 */}
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <CheckCircle2 className="size-4 text-cyan-600 dark:text-cyan-400" />
                2. Trọng số Thị giác &amp; Đối soát Roster
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cân bằng giữa xác suất nhận dạng chữ của PaddleOCR và độ tương đồng chuỗi Levenshtein với BIB giải.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="w-model">WeightModel (Trọng số AI thị giác)</label>
                  <span className="font-mono text-cyan-600 dark:text-cyan-400">
                    Model {(form.weightModel * 100).toFixed(0)}% / Roster{" "}
                    {(weightMatch * 100).toFixed(0)}%
                  </span>
                </div>
                <Input
                  id="w-model"
                  type="number"
                  step="0.05"
                  min="0.50"
                  max="0.90"
                  value={form.weightModel}
                  onChange={(e) => setNum("weightModel", e.target.value)}
                  className="mt-1 font-mono"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Mặc định: 0.70 (WeightMatch tự động = 1 − WeightModel = 0.30). Thị giác luôn giữ quyền quyết định chính.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="m-auto" className="block font-semibold">
                    MatchAutoMin
                  </label>
                  <Input
                    id="m-auto"
                    type="number"
                    step="0.01"
                    min="0.55"
                    max="1.00"
                    value={form.matchAutoMin}
                    onChange={(e) => setNum("matchAutoMin", e.target.value)}
                    className="mt-1 font-mono"
                  />
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    Mặc định: 0.95
                  </p>
                </div>
                <div>
                  <label htmlFor="m-rev" className="block font-semibold">
                    MatchReviewMin
                  </label>
                  <Input
                    id="m-rev"
                    type="number"
                    step="0.01"
                    min="0.50"
                    max="0.95"
                    value={form.matchReviewMin}
                    onChange={(e) => setNum("matchReviewMin", e.target.value)}
                    className="mt-1 font-mono"
                  />
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    Mặc định: 0.70
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="m-boost" className="block font-semibold">
                    BoostMax
                  </label>
                  <Input
                    id="m-boost"
                    type="number"
                    step="0.01"
                    min="0.00"
                    max="0.15"
                    value={form.matchBoostMax}
                    onChange={(e) => setNum("matchBoostMax", e.target.value)}
                    className="mt-1 font-mono"
                  />
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    Mặc định: +0.04
                  </p>
                </div>
                <div>
                  <label htmlFor="amb-pen" className="block font-semibold">
                    Phạt Amb
                  </label>
                  <Input
                    id="amb-pen"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="0.30"
                    value={form.ambiguousPenalty}
                    onChange={(e) => setNum("ambiguousPenalty", e.target.value)}
                    className="mt-1 font-mono"
                  />
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    Mặc định: −0.08
                  </p>
                </div>
                <div>
                  <label htmlFor="amb-delta" className="block font-semibold">
                    Delta Amb
                  </label>
                  <Input
                    id="amb-delta"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="0.20"
                    value={form.ambiguousDelta}
                    onChange={(e) => setNum("ambiguousDelta", e.target.value)}
                    className="mt-1 font-mono"
                  />
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    Mặc định: 0.05
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Nhóm 3 + Sandbox */}
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <Cpu className="size-4 text-amber-600 dark:text-amber-400" />
                3. Luồng Worker &amp; Máy tính kiểm thử
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Điều chỉnh mức độ song song của Background Worker và bấm thử kết quả phân luồng tức thì.
              </p>
            </div>

            <div className="text-xs">
              <div className="flex justify-between font-semibold">
                <label htmlFor="w-par">WorkerMaxParallel (Số luồng OCR đồng thời)</label>
                <span className="font-mono text-amber-600 dark:text-amber-400">
                  {form.workerMaxParallel} luồng
                </span>
              </div>
              <Input
                id="w-par"
                type="number"
                step="1"
                min="1"
                max="8"
                value={form.workerMaxParallel}
                onChange={(e) => setNum("workerMaxParallel", e.target.value)}
                className="mt-1 font-mono"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Mặc định: 3 luồng (cân bằng CPU/RAM với Semaphore MAX_INFLIGHT bên Python OCR Service).
              </p>
            </div>

            <div className="space-y-2.5 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                <Calculator className="size-3.5 text-violet-600 dark:text-violet-400" />
                Sandbox kiểm thử trực tiếp (Bấm máy tính tay)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="sim-model" className="block text-[11px] font-semibold">
                    C_model (PaddleOCR)
                  </label>
                  <Input
                    id="sim-model"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={simModel}
                    onChange={(e) => setSimModel(Number(e.target.value) || 0)}
                    className="mt-0.5 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="sim-match" className="block text-[11px] font-semibold">
                    S_match (Roster)
                  </label>
                  <Input
                    id="sim-match"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={simMatch}
                    onChange={(e) => setSimMatch(Number(e.target.value) || 0)}
                    className="mt-0.5 h-8 font-mono text-xs"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={simAmbiguous}
                  onChange={(e) => setSimAmbiguous(e.target.checked)}
                  className="rounded border-border"
                />
                Có ≥ 2 BIB trong Roster gần giống nhau (Ambiguous)
              </label>

              <div className="space-y-1 rounded-lg border border-border bg-background p-2.5 font-mono text-[11px]">
                <p>
                  1) C_raw = {form.weightModel}×{sandbox.calibratedModel} +{" "}
                  {weightMatch}×{simMatch}
                  {simAmbiguous ? ` − ${form.ambiguousPenalty}` : ""} ={" "}
                  <strong>{sandbox.weighted}</strong>
                </p>
                <p>
                  2) Trần Boost (C_model + {form.matchBoostMax}) ={" "}
                  <strong>{sandbox.boostCap}</strong>
                </p>
                <p>
                  3) C_final (≤ SoftCap {form.reportSoftCap}) ={" "}
                  <strong className="text-violet-600 dark:text-violet-400">
                    {sandbox.finalConf} ({(sandbox.finalConf * 100).toFixed(2)}%)
                  </strong>
                </p>
              </div>

              <div
                className={cn(
                  "rounded-lg px-2.5 py-2 text-[11px]",
                  sandbox.decision === "matched"
                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                    : sandbox.decision === "needs_review"
                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                      : "bg-rose-500/15 text-rose-800 dark:text-rose-200"
                )}
              >
                <p className="font-extrabold">→ {sandbox.decisionLabel}</p>
                <p className="mt-0.5 opacity-90">{sandbox.decisionDesc}</p>
              </div>
            </div>
          </section>
        </div>

        <OcrAcademicReferencePanel defaultOpen />
      </div>
    </RouteTab>
  );
}
