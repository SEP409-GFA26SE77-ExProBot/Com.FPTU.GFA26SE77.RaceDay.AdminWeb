"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  MapPin,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import {
  discardReasonLabel,
  formatBytes,
  getPhotographerPhotoAnalytics,
  listPhotographerPhotos,
  ocrBatchRates,
  primaryBib,
  type PhotoAnalyticsDto,
  type PhotoListItemDto,
} from "@/api/photo";
import { toastError, toastSuccess } from "@/lib/toast";

type Bucket =
  | "ready"
  | "published"
  | "review"
  | "discarded";

function csvEscape(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Fetch up to maxPages of a bucket (pageSize 100) for export. */
async function fetchBucketPages(
  eid: string,
  bucket: Bucket,
  maxPages = 5
): Promise<PhotoListItemDto[]> {
  const out: PhotoListItemDto[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await listPhotographerPhotos(eid, bucket, page, 100);
    out.push(...res.items);
    if (out.length >= res.total || !res.items.length) break;
  }
  return out;
}

export default function PhotographerAnalyticsPage() {
  const { assignment, eventId, loading, error, reload } = usePhotographerEvent();
  const [data, setData] = useState<PhotoAnalyticsDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const refresh = useCallback(async (eid: string) => {
    if (!eid) {
      setData(null);
      return;
    }
    setBusy(true);
    try {
      const next = await getPhotographerPhotoAnalytics(eid);
      setData(next);
    } catch (e) {
      toastError(e, "Không tải thống kê.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    getPhotographerPhotoAnalytics(eventId)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải thống kê.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const matchedTotal = (data?.matched ?? 0) + (data?.manualCorrected ?? 0);
  const reviewTotal = (data?.needsReview ?? 0) + (data?.runnerReported ?? 0);
  const workerActive = (data?.queued ?? 0) + (data?.processing ?? 0);
  const pipelineTotal = data?.totalPhotos ?? 0;

  const rates = useMemo(
    () =>
      ocrBatchRates(
        matchedTotal,
        reviewTotal,
        data?.discarded ?? 0
      ),
    [matchedTotal, reviewTotal, data?.discarded]
  );

  const pctOf = (n: number, den: number) =>
    den > 0 ? Math.round((n / den) * 100) : 0;

  const cards: {
    label: string;
    value: number;
    bar: number;
    color: string;
    href: string;
    actionLabel: string;
    hint?: string;
  }[] = [
    {
      label: "Chờ gửi OCR",
      value: data?.pending ?? 0,
      bar: pctOf(data?.pending ?? 0, pipelineTotal),
      color: "bg-amber-400",
      href: "/photographer/ocr?tab=pending",
      actionLabel: "Mở hàng OCR",
      hint: "Ảnh mới upload chưa enqueue",
    },
    {
      label: "Đang xử lý (Worker)",
      value: workerActive,
      bar: pctOf(workerActive, pipelineTotal),
      color: "bg-sky-500",
      href: "/photographer/ocr?tab=pending",
      actionLabel: "Theo dõi hàng đợi",
      hint:
        (data?.stuckProcessing ?? 0) > 0
          ? `${data?.stuckProcessing} ảnh kẹt >4 phút`
          : `Queued ${data?.queued ?? 0} · Processing ${data?.processing ?? 0}`,
    },
    {
      label: "Lỗi OCR kỹ thuật",
      value: data?.failed ?? 0,
      bar: pctOf(data?.failed ?? 0, pipelineTotal),
      color: "bg-rose-500",
      href: "/photographer/ocr?tab=failed",
      actionLabel: "Chạy lại ảnh lỗi",
      hint: "Tách riêng khỏi hàng chờ · retry được",
    },
    {
      label: "Đã khớp / Sửa BIB",
      value: matchedTotal,
      bar: pctOf(matchedTotal, pipelineTotal),
      color: "bg-emerald-500",
      href: "/photographer/ocr?tab=matched",
      actionLabel: "Kiểm tra danh sách",
      hint: `Auto ${data?.matched ?? 0} · Sửa tay ${data?.manualCorrected ?? 0}`,
    },
    {
      label: "Chờ publish",
      value: data?.readyToPublish ?? 0,
      bar: pctOf(data?.readyToPublish ?? 0, pipelineTotal),
      color: "bg-cyan-500",
      href: "/photographer/publish?tab=ready",
      actionLabel: "Đi tới Xuất bản",
      hint: "Đã có BIB, chưa public cho VĐV",
    },
    {
      label: "Đã public cho VĐV",
      value: data?.published ?? 0,
      bar: pctOf(data?.published ?? 0, pipelineTotal),
      color: "bg-teal-600",
      href: "/photographer/publish?tab=library",
      actionLabel: "Mở thư viện công khai",
      hint: "VĐV đang tìm & tải được",
    },
    {
      label: "Cần sửa BIB (Review)",
      value: reviewTotal,
      bar: pctOf(reviewTotal, pipelineTotal),
      color: "bg-orange-500",
      href: "/photographer/corrections",
      actionLabel: "Vào hàng sửa BIB",
      hint: `OCR nghi ngờ ${data?.needsReview ?? 0} · Runner báo ${data?.runnerReported ?? 0}`,
    },
    {
      label: "Đã loại (Discarded)",
      value: data?.discarded ?? 0,
      bar: pctOf(data?.discarded ?? 0, pipelineTotal),
      color: "bg-slate-400",
      href: "/photographer/ocr?tab=discarded",
      actionLabel: "Xem lý do loại",
      hint: "Không có BIB / mờ / gỡ theo VĐV",
    },
  ];

  const maxHourCount = (() => {
    if (!data?.hourlyThroughput?.length) return 1;
    let m = 1;
    for (const h of data.hourlyThroughput) {
      const sum = h.matched + h.review + h.discarded + h.failed;
      if (sum > m) m = sum;
    }
    return m;
  })();

  const maxConfCount = (() => {
    if (!data?.confidenceHistogram?.length) return 1;
    return Math.max(1, ...data.confidenceHistogram.map((c) => c.count));
  })();

  const exportCsv = async () => {
    if (!eventId || !data) return;
    setExporting(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const eventName = assignment?.eventName || eventId;

      downloadCsv(`raceday-photo-stats-${stamp}.csv`, [
        ["metric", "value"],
        ["eventId", eventId],
        ["eventName", eventName],
        ["exportedAtUtc", new Date().toISOString()],
        ["totalPhotos", data.totalPhotos],
        ["pending", data.pending],
        ["queued", data.queued],
        ["processing", data.processing],
        ["stuckProcessing", data.stuckProcessing],
        ["failed", data.failed],
        ["matched", data.matched],
        ["manualCorrected", data.manualCorrected],
        ["readyToPublish", data.readyToPublish],
        ["published", data.published],
        ["needsReview", data.needsReview],
        ["runnerReported", data.runnerReported],
        ["discarded", data.discarded],
        ["openDisputes", data.openDisputes],
        ["avgProcessingSeconds", data.avgProcessingSeconds],
        ["p50ProcessingSeconds", data.p50ProcessingSeconds],
        ["p95ProcessingSeconds", data.p95ProcessingSeconds],
        ["avgOcrConfidence", data.avgOcrConfidence],
        ["lastHourProcessed", data.lastHourProcessed],
        ["last24HoursProcessed", data.last24HoursProcessed],
        ["ocrMatchPct", rates.matchPct],
        ["ocrReviewPct", rates.reviewPct],
        ["ocrRejectPct", rates.rejectPct],
        ["estPrecisionPct", rates.estPrecision],
      ]);

      const detailBuckets: Bucket[] = [
        "ready",
        "published",
        "review",
        "discarded",
      ];
      const batches = await Promise.all(
        detailBuckets.map((b) => fetchBucketPages(eventId, b, 5))
      );
      const rows: string[][] = [
        [
          "bucket",
          "photoId",
          "status",
          "bib",
          "zone",
          "isPublished",
          "publishedAtUtc",
          "createdAtUtc",
          "discardReason",
          "url",
        ],
      ];
      detailBuckets.forEach((bucket, i) => {
        for (const p of batches[i]) {
          rows.push([
            bucket,
            p.id,
            p.status,
            primaryBib(p),
            p.zone || "",
            p.isPublished ? "true" : "false",
            p.publishedAtUtc || "",
            p.createdAtUtc || "",
            discardReasonLabel(p.discardReason),
            p.url || "",
          ]);
        }
      });
      downloadCsv(`raceday-photo-inventory-${stamp}.csv`, rows);
      toastSuccess(
        "Đã tải 2 file CSV (thông số hiệu năng + danh sách ảnh ready/published/review/discarded)."
      );
    } catch (e) {
      toastError(e, "Xuất CSV thất bại.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <RouteTab tab="analytics">
      <div className="mx-auto max-w-6xl space-y-6 px-1 py-2 animate-slide-up">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
              <BarChart3 className="h-7 w-7 text-cyan-500" />
              Thống kê &amp; Hiệu năng OCR ảnh
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Số liệu tổng hợp trực tiếp từ DB — bấm từng thẻ để mở đúng màn thực
              thi và đối chiếu danh sách ảnh thật.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!eventId || busy}
              onClick={() => eventId && void refresh(eventId)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              Làm mới
            </button>
            <button
              type="button"
              disabled={!eventId || busy || exporting || !data}
              onClick={() => void exportCsv()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 py-2 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Xuất CSV
            </button>
          </div>
        </div>

        <AssignmentBanner
          assignment={assignment}
          loading={loading}
          error={error}
          onRefresh={() => {
            void reload();
            if (eventId) void refresh(eventId);
          }}
        />

        {/* Clickable KPI Cards linking directly to operational proof */}
        <section aria-label="Tổng quan trạng thái pipeline ảnh" className="relative">
          {busy ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/60">
              <Loader2 className="h-6 w-6 animate-spin text-cyan-500" />
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="group flex min-h-11 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-3xl font-extrabold tabular-nums tracking-tight text-slate-900">
                      {s.value.toLocaleString("vi-VN")}
                    </p>
                    <span className="text-xs font-bold tabular-nums text-slate-400">
                      {s.bar}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                    {s.label}
                  </p>
                  {s.hint ? (
                    <p className="mt-0.5 text-[11px] text-slate-400">{s.hint}</p>
                  ) : null}
                </div>
                <div className="mt-3 space-y-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${s.color}`}
                      style={{ width: `${s.bar}%` }}
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-cyan-700 group-hover:underline">
                    {s.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Disputes Alert Strip with direct link */}
        {data && (data.openDisputes > 0 || data.approvedDisputes + data.rejectedDisputes > 0) ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-sm">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-amber-600" />
              <p className="text-slate-700">
                <span className="font-bold text-slate-900">Khiếu nại ảnh VĐV:</span>{" "}
                <span className="font-bold text-amber-700">
                  {data.openDisputes} đang mở
                </span>{" "}
                ({data.openWrongTagDisputes} sai BIB · {data.openRemovalDisputes}{" "}
                yêu cầu gỡ) · Đã duyệt {data.approvedDisputes} · Từ chối{" "}
                {data.rejectedDisputes}
              </p>
            </div>
            <Link
              href="/photographer/requests"
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              Xử lý khiếu nại <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}

        {/* Technical Performance Telemetry */}
        <section className="space-y-3" aria-label="Thông số kỹ thuật và hiệu năng OCR">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Activity className="h-5 w-5 text-cyan-600" />
              Thông số kỹ thuật &amp; Hiệu năng hệ thống OCR
            </h2>
            <span className="text-xs text-slate-500">
              Ngưỡng Auto ≥ {Math.round((data?.thresholdAuto ?? 0.85) * 100)}% ·
              Review ≥ {Math.round((data?.thresholdReviewMin ?? 0.55) * 100)}% ·
              Worker {data?.workerMaxParallel ?? 1} luồng
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Độ trễ OCR (Upload → Xong)
                </span>
                <Clock className="h-4 w-4 text-cyan-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {data ? `${data.avgProcessingSeconds.toFixed(1)}s` : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                P50 (Median):{" "}
                <span className="font-semibold text-slate-700">
                  {data ? `${data.p50ProcessingSeconds.toFixed(1)}s` : "—"}
                </span>{" "}
                · P95:{" "}
                <span className="font-semibold text-slate-700">
                  {data ? `${data.p95ProcessingSeconds.toFixed(1)}s` : "—"}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Thông lượng (Throughput)
                </span>
                <Cpu className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {data ? `${data.lastHourProcessed} ảnh/1h` : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                24h qua:{" "}
                <span className="font-semibold text-slate-700">
                  {data?.last24HoursProcessed ?? 0} ảnh
                </span>{" "}
                · Max {data?.workerMaxParallel ?? 1} worker song song
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Độ tin cậy &amp; Tag BIB
                </span>
                <ScanSearch className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {data && data.ocrTagCount > 0
                  ? `${(data.avgOcrConfidence * 100).toFixed(1)}%`
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                OCR tags:{" "}
                <span className="font-semibold text-slate-700">
                  {data?.ocrTagCount ?? 0}
                </span>{" "}
                · Sửa tay:{" "}
                <span className="font-semibold text-slate-700">
                  {data?.manualTagCount ?? 0}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Dung lượng lưu trữ
                </span>
                <HardDrive className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {formatBytes(data?.totalStorageBytes ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                TB/ảnh:{" "}
                <span className="font-semibold text-slate-700">
                  {formatBytes(data?.avgSizeBytes ?? 0)}
                </span>{" "}
                · Tổng {pipelineTotal.toLocaleString("vi-VN")} file
              </p>
            </div>
          </div>
        </section>

        {/* Charts Row: Hourly Throughput + Confidence Histogram + Pipeline Quality */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Chart 1: Hourly Throughput (last 12 hours) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Thông lượng xử lý 12 giờ gần nhất (UTC+7)
                </h3>
                <p className="text-xs text-slate-500">
                  Số ảnh hoàn tất OCR theo từng khung giờ (thực tế từ DB)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Khớp
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Review
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> Loại
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Lỗi
                </span>
              </div>
            </div>

            <div className="mt-4 flex h-44 items-end gap-2 border-b border-slate-100 pb-2">
              {(data?.hourlyThroughput ?? []).map((pt) => {
                const sum = pt.matched + pt.review + pt.discarded + pt.failed;
                const hPct = sum > 0 ? Math.max(8, Math.round((sum / maxHourCount) * 100)) : 2;
                return (
                  <div
                    key={pt.hourLabel}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${pt.hourLabel}: Khớp ${pt.matched}, Review ${pt.review}, Loại ${pt.discarded}, Lỗi ${pt.failed}`}
                  >
                    <span className="text-[10px] font-bold tabular-nums text-slate-500">
                      {sum > 0 ? sum : ""}
                    </span>
                    <div
                      className="flex w-full max-w-[26px] flex-col-reverse overflow-hidden rounded-t-md bg-slate-100"
                      style={{ height: `${hPct}%` }}
                    >
                      {pt.matched > 0 ? (
                        <div
                          className="bg-emerald-500"
                          style={{ height: `${(pt.matched / sum) * 100}%` }}
                        />
                      ) : null}
                      {pt.review > 0 ? (
                        <div
                          className="bg-amber-400"
                          style={{ height: `${(pt.review / sum) * 100}%` }}
                        />
                      ) : null}
                      {pt.discarded > 0 ? (
                        <div
                          className="bg-slate-400"
                          style={{ height: `${(pt.discarded / sum) * 100}%` }}
                        />
                      ) : null}
                      {pt.failed > 0 ? (
                        <div
                          className="bg-rose-500"
                          style={{ height: `${(pt.failed / sum) * 100}%` }}
                        />
                      ) : null}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {pt.hourLabel.slice(0, 2)}h
                    </span>
                  </div>
                );
              })}
              {!data?.hourlyThroughput?.length ? (
                <p className="w-full self-center text-center text-xs text-slate-400">
                  Chưa có dữ liệu xử lý trong 12 giờ qua.
                </p>
              ) : null}
            </div>
          </div>

          {/* Chart 2: Confidence Histogram & Precision */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">
              Phân bố độ tin cậy (OCR Conf)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Trên {data?.ocrTagCount ?? 0} tag OCR · Precision auto{" "}
              <span className="font-bold text-cyan-700">
                {rates.estPrecision}%
              </span>
            </p>
            <div className="mt-4 space-y-3">
              {(data?.confidenceHistogram ?? []).map((b) => {
                const w = Math.round((b.count / maxConfCount) * 100);
                const share = pctOf(b.count, data?.ocrTagCount ?? 0);
                return (
                  <div key={b.bucket} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {b.label}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {b.count} ({share}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          b.bucket === "gte_95"
                            ? "bg-emerald-500"
                            : b.bucket === "85_95"
                              ? "bg-cyan-500"
                              : b.bucket === "70_85"
                                ? "bg-amber-400"
                                : "bg-rose-400"
                        }`}
                        style={{ width: `${w}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs">
              <div>
                <dt className="text-slate-400">Match</dt>
                <dd className="font-extrabold text-emerald-700">
                  {rates.matchPct}%
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Review</dt>
                <dd className="font-extrabold text-amber-700">
                  {rates.reviewPct}%
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Reject</dt>
                <dd className="font-extrabold text-slate-600">
                  {rates.rejectPct}%
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Zone Breakdown + Top Discard/Failure Reasons */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <MapPin className="h-4 w-4 text-cyan-600" />
              Phân bổ theo vị trí / Checkpoint (Zone)
            </h3>
            {!data?.zoneBreakdown?.length ? (
              <p className="mt-4 text-sm text-slate-400">
                Chưa có ảnh nào được tải lên giải này.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                      <th className="py-2 pr-3 font-semibold">Zone / CP</th>
                      <th className="px-2 py-2 font-semibold">Tổng</th>
                      <th className="px-2 py-2 font-semibold">Đã khớp</th>
                      <th className="px-2 py-2 font-semibold">Đã public</th>
                      <th className="px-2 py-2 font-semibold">Review</th>
                      <th className="px-2 py-2 font-semibold">Lỗi</th>
                      <th className="px-2 py-2 font-semibold">Tỉ lệ khớp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.zoneBreakdown.map((z) => (
                      <tr key={z.zone} className="border-b border-slate-50">
                        <td className="py-2 pr-3 font-semibold text-slate-800">
                          {z.zone}
                        </td>
                        <td className="px-2 py-2 tabular-nums font-bold">
                          {z.total}
                        </td>
                        <td className="px-2 py-2 tabular-nums text-emerald-700">
                          {z.matched}
                        </td>
                        <td className="px-2 py-2 tabular-nums text-teal-700">
                          {z.published}
                        </td>
                        <td className="px-2 py-2 tabular-nums text-amber-700">
                          {z.review}
                        </td>
                        <td className="px-2 py-2 tabular-nums text-rose-600">
                          {z.failed}
                        </td>
                        <td className="px-2 py-2 tabular-nums font-bold text-cyan-700">
                          {pctOf(z.matched, z.total)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Top lý do loại / lỗi kỹ thuật
            </h3>
            {!data?.topDiscardReasons?.length ? (
              <p className="mt-4 text-sm text-slate-400">
                Chưa ghi nhận ảnh bị loại hoặc lỗi OCR.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {data.topDiscardReasons.map((r) => (
                  <li
                    key={r.code}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {discardReasonLabel(r.code)}
                      </p>
                      <p className="truncate font-mono text-[10px] text-slate-400">
                        {r.code}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-extrabold tabular-nums text-slate-700 shadow-sm">
                      {r.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs font-bold">
              <Link
                href="/photographer/ocr?tab=failed"
                className="text-rose-700 hover:underline"
              >
                Xem ảnh lỗi →
              </Link>
              <Link
                href="/photographer/ocr?tab=discarded"
                className="text-slate-600 hover:underline"
              >
                Xem ảnh đã loại →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </RouteTab>
  );
}
