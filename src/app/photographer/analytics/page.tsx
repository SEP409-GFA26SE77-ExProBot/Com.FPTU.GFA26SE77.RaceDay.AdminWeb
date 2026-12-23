"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Download,
  HardDrive,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import { OcrAcademicReferencePanel } from "@/components/photographer/OcrAcademicReferencePanel";
import { PhotographerPageHeader } from "@/components/photographer/PhotographerChrome";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import {
  discardReasonLabel,
  formatBytes,
  getPhotographerPhotoAnalytics,
  listPhotographerPhotos,
  ocrBatchRates,
  primaryBib,
  statusLabel,
  type PhotoAnalyticsDto,
  type PhotoListItemDto,
} from "@/api/photo";
import { toastError, toastSuccess } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Bucket = "ready" | "published" | "review" | "discarded";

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

type TimeWindow = "all" | "24h" | "7d" | "30d";
type ChartMode = "daily" | "hourly";

export default function PhotographerAnalyticsPage() {
  const {
    assignments,
    assignment,
    eventId,
    setSelectedEventId,
    loading,
    error,
    reload,
  } = usePhotographerEvent();
  const [data, setData] = useState<PhotoAnalyticsDto | null>(null);
  const [windowFilter, setWindowFilter] = useState<TimeWindow>("all");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [chartMode, setChartMode] = useState<ChartMode>("daily");
  const [showAuditProof, setShowAuditProof] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const refresh = useCallback(
    async (eid: string, win = windowFilter, dateStr = selectedDate) => {
      if (!eid) {
        setData(null);
        return;
      }
      setBusy(true);
      try {
        const next = await getPhotographerPhotoAnalytics(eid, {
          window: win,
          date: dateStr || undefined,
        });
        setData(next);
      } catch (e) {
        toastError(e, "Không tải thống kê.");
      } finally {
        setBusy(false);
      }
    },
    [windowFilter, selectedDate]
  );

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    getPhotographerPhotoAnalytics(eventId, {
      window: windowFilter,
      date: selectedDate || undefined,
    })
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải thống kê.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, windowFilter, selectedDate]);

  const matchedTotal = (data?.matched ?? 0) + (data?.manualCorrected ?? 0);
  const reviewTotal = (data?.needsReview ?? 0) + (data?.runnerReported ?? 0);
  const workerActive = (data?.queued ?? 0) + (data?.processing ?? 0);
  const pipelineTotal = data?.totalPhotos ?? 0;

  const rates = useMemo(
    () => ocrBatchRates(matchedTotal, reviewTotal, data?.discarded ?? 0),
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
      color: "bg-amber-500",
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
      color: "bg-teal-500",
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
      color: "bg-muted-foreground",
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

  const maxDayCount = (() => {
    if (!data?.dailyThroughput?.length) return 1;
    let m = 1;
    for (const d of data.dailyThroughput) {
      const sum = d.matched + d.review + d.discarded + d.failed;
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
        ["minProcessingSeconds", data.minProcessingSeconds ?? 0],
        ["maxProcessingSeconds", data.maxProcessingSeconds ?? 0],
        ["totalProcessingSeconds", data.totalProcessingSeconds ?? 0],
        ["timingSampleCount", data.timingSampleCount ?? 0],
        ["measuredTimingSampleCount", data.measuredTimingSampleCount ?? 0],
        ["avgOcrConfidence", data.avgOcrConfidence],
        ["totalOcrConfidenceSum", data.totalOcrConfidenceSum ?? 0],
        ["ocrTagCount", data.ocrTagCount],
        ["manualTagCount", data.manualTagCount],
        ["weightModel", data.weightModel ?? 0.7],
        ["weightMatch", data.weightMatch ?? 0.3],
        ["thresholdAuto", data.thresholdAuto],
        ["thresholdReviewMin", data.thresholdReviewMin],
        ["reportSoftCap", data.reportSoftCap ?? 0.95],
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
        <PhotographerPageHeader
          icon={BarChart3}
          title="Thống kê & Hiệu năng OCR ảnh"
          description="Số liệu tổng hợp trực tiếp từ DB — bấm từng thẻ để mở đúng màn thực thi và đối chiếu danh sách ảnh thật."
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                disabled={!eventId || busy}
                onClick={() => eventId && void refresh(eventId)}
                className="min-h-10"
              >
                <RefreshCw className={cn("size-4", busy && "animate-spin")} />
                Làm mới
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!eventId || busy || exporting || !data}
                onClick={() => void exportCsv()}
                className="min-h-10 border-cyan-500/40 text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-300"
              >
                {exporting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                Xuất CSV
              </Button>
            </>
          }
        />

        <AssignmentBanner
          assignment={assignment}
          assignments={assignments}
          onSelectEvent={setSelectedEventId}
          loading={loading}
          error={error}
          onRefresh={() => {
            void reload();
            if (eventId) void refresh(eventId);
          }}
        />

        {/* Bộ lọc gộp theo khoảng thời gian & theo ngày */}
        <section
          aria-label="Bộ lọc thời gian thống kê"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "Gộp toàn giải" },
                { id: "30d", label: "30 ngày qua" },
                { id: "7d", label: "7 ngày qua" },
                { id: "24h", label: "24 giờ qua" },
              ] as { id: TimeWindow; label: string }[]
            ).map((opt) => {
              const active = !selectedDate && windowFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSelectedDate("");
                    setWindowFilter(opt.id);
                    if (opt.id === "24h") setChartMode("hourly");
                    else setChartMode("daily");
                  }}
                  className={cn(
                    "min-h-9 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                    active
                      ? "bg-cyan-600 text-white shadow-sm"
                      : "bg-muted/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="size-4 text-cyan-600 dark:text-cyan-400" />
            <select
              value={selectedDate}
              aria-label="Lọc theo ngày cụ thể"
              disabled={busy}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedDate(v);
                if (v) setChartMode("hourly");
              }}
              className="min-h-9 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-cyan-500"
            >
              <option value="">
                Tất cả các ngày ({data?.availableDates?.length ?? 0} ngày)
              </option>
              {(data?.availableDates ?? []).map((d) => (
                <option key={d.date} value={d.date}>
                  Ngày {d.label} ({d.count.toLocaleString("vi-VN")} ảnh)
                </option>
              ))}
            </select>
            {selectedDate ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedDate("");
                  setChartMode("daily");
                }}
                className="h-9 text-xs"
              >
                Bỏ lọc ngày
              </Button>
            ) : null}
          </div>
        </section>

        {/* Clickable KPI Cards linking directly to operational proof */}
        <section aria-label="Tổng quan trạng thái pipeline ảnh" className="relative">
          {busy ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-background/60 backdrop-blur-[1px]">
              <Loader2 className="size-6 animate-spin text-cyan-600 dark:text-cyan-400" />
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="group flex min-h-11 flex-col justify-between rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-500/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-3xl font-extrabold tabular-nums tracking-tight text-foreground">
                      {s.value.toLocaleString("vi-VN")}
                    </p>
                    <span className="text-xs font-bold tabular-nums text-muted-foreground">
                      {s.bar}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {s.label}
                  </p>
                  {s.hint ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                      {s.hint}
                    </p>
                  ) : null}
                </div>
                <div className="mt-3 space-y-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${s.color}`}
                      style={{ width: `${s.bar}%` }}
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-cyan-600 group-hover:underline dark:text-cyan-400">
                    {s.actionLabel}
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {data &&
        (data.openDisputes > 0 ||
          data.approvedDisputes + data.rejectedDisputes > 0) ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-foreground">
                <span className="font-bold">Khiếu nại ảnh VĐV:</span>{" "}
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  {data.openDisputes} đang mở
                </span>{" "}
                ({data.openWrongTagDisputes} sai BIB · {data.openRemovalDisputes}{" "}
                yêu cầu gỡ) · Đã duyệt {data.approvedDisputes} · Từ chối{" "}
                {data.rejectedDisputes}
              </p>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="border-amber-500/40 text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
            >
              <Link href="/photographer/requests">
                Xử lý khiếu nại <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        ) : null}

        {/* Technical Performance Telemetry */}
        <section className="space-y-3" aria-label="Thông số kỹ thuật và hiệu năng OCR">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-foreground">
              <Activity className="size-5 text-cyan-600 dark:text-cyan-400" />
              Thông số kỹ thuật &amp; Hiệu năng hệ thống OCR
            </h2>
            <span className="text-xs text-muted-foreground">
              Ngưỡng Auto ≥ {Math.round((data?.thresholdAuto ?? 0.85) * 100)}% ·
              Review ≥ {Math.round((data?.thresholdReviewMin ?? 0.55) * 100)}% ·
              Worker {data?.workerMaxParallel ?? 1} luồng
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Độ trễ OCR (Median P50)
                </span>
                <Clock className="size-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
                {data ? `${data.p50ProcessingSeconds.toFixed(1)}s` : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                TB:{" "}
                <span className="font-semibold text-foreground">
                  {data ? `${data.avgProcessingSeconds.toFixed(2)}s` : "—"}
                </span>{" "}
                · P95:{" "}
                <span className="font-semibold text-foreground">
                  {data ? `${data.p95ProcessingSeconds.toFixed(2)}s` : "—"}
                </span>
                {data && (data.timingSampleCount ?? 0) > 0 ? (
                  <>
                    {" "}
                    · N={data.timingSampleCount} mẫu
                  </>
                ) : null}
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                Nguồn: photo.photos.OcrDurationMs (AI latency_ms)
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Thông lượng xử lý
                </span>
                <Cpu className="size-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
                {data ? `${rates.processed.toLocaleString("vi-VN")} ảnh` : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                1h qua:{" "}
                <span className="font-semibold text-foreground">
                  {data?.lastHourProcessed ?? 0}
                </span>{" "}
                · 24h qua:{" "}
                <span className="font-semibold text-foreground">
                  {data?.last24HoursProcessed ?? 0}
                </span>
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                Nguồn: OcrCompletedAtUtc (Matched+Review+Discarded)
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Độ tin cậy &amp; Tag BIB
                </span>
                <ScanSearch className="size-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
                {data && data.ocrTagCount > 0
                  ? `${(data.avgOcrConfidence * 100).toFixed(1)}%`
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                OCR tags:{" "}
                <span className="font-semibold text-foreground">
                  {data?.ocrTagCount ?? 0}
                </span>{" "}
                · Sửa tay:{" "}
                <span className="font-semibold text-foreground">
                  {data?.manualTagCount ?? 0}
                </span>
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                Nguồn: photo_tags.Confidence (Source=Ocr)
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-bold uppercase tracking-wide">
                  Dung lượng lưu trữ
                </span>
                <HardDrive className="size-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
                {formatBytes(data?.totalStorageBytes ?? 0)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                TB/ảnh:{" "}
                <span className="font-semibold text-foreground">
                  {formatBytes(data?.avgSizeBytes ?? 0)}
                </span>{" "}
                · Tổng {pipelineTotal.toLocaleString("vi-VN")} file
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                Nguồn: photo.photos.SizeBytes (lúc upload R2)
              </p>
            </div>
          </div>

          {/* Giải trình nguồn số liệu, Công thức Độ tin cậy & Bảng đối chiếu bấm máy tính tay */}
          {data ? (
            <div className="rounded-2xl border border-cyan-500/30 bg-card shadow-sm">
              <button
                type="button"
                onClick={() => setShowAuditProof((v) => !v)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-muted/30"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                    <Calculator className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-foreground">
                      Giải trình nguồn số liệu, Công thức Độ tin cậy &amp; Đối chiếu bấm máy tính tay
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Hiển thị đầy đủ tử số, mẫu số, nguồn cột DB và nhật ký đo từng ảnh để kiểm chứng độc lập bằng máy tính cầm tay.
                    </p>
                  </div>
                </div>
                {showAuditProof ? (
                  <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                )}
              </button>

              {showAuditProof ? (
                <div className="space-y-4 border-t border-border p-4 text-xs">
                  <div className="grid gap-3 lg:grid-cols-2">
                    {/* Box 1: Cách đo và kiểm chứng Thời gian OCR */}
                    <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
                      <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                        <Clock className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                        1. Nguồn đo &amp; Cách bấm tay Thời gian xử lý OCR
                      </p>
                      <div className="rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed">
                        <p>
                          Tổng thời lượng ∑t ={" "}
                          <strong>
                            {(data.totalProcessingSeconds ?? 0).toFixed(3)}s
                          </strong>
                        </p>
                        <p>
                          Số ảnh mẫu đã đo N ={" "}
                          <strong>{data.timingSampleCount ?? 0} ảnh</strong>{" "}
                          ({data.measuredTimingSampleCount ?? 0} mẫu đo trực tiếp từ AI Worker)
                        </p>
                        <p className="mt-1 text-cyan-700 dark:text-cyan-300">
                          ⇒ Thời gian TB = ∑t ÷ N ={" "}
                          {(data.totalProcessingSeconds ?? 0).toFixed(3)} ÷{" "}
                          {data.timingSampleCount || 1} ={" "}
                          <strong>{data.avgProcessingSeconds.toFixed(2)}s</strong>{" "}
                          (Min {(data.minProcessingSeconds ?? 0).toFixed(2)}s · P50{" "}
                          {data.p50ProcessingSeconds.toFixed(2)}s · P95{" "}
                          {data.p95ProcessingSeconds.toFixed(2)}s · Max{" "}
                          {(data.maxProcessingSeconds ?? 0).toFixed(2)}s)
                        </p>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        <strong className="text-foreground">Nguồn dữ liệu DB:</strong>{" "}
                        Cột <code className="rounded bg-muted px-1 font-mono">photo.photos.OcrDurationMs</code>{" "}
                        (ghi nhận <code className="rounded bg-muted px-1 font-mono">latency_ms</code> thực tế từ Python YOLOv8n + PaddleOCR PP-OCRv5 giữa{" "}
                        <code className="rounded bg-muted px-1 font-mono">OcrStartedAtUtc</code> →{" "}
                        <code className="rounded bg-muted px-1 font-mono">OcrCompletedAtUtc</code>). Tách biệt hoàn toàn khỏi thời gian chờ người dùng bấm nút sau khi upload và giữ bất biến khi Publish/Sửa BIB.
                      </p>
                    </div>

                    {/* Box 2: Nguồn công thức & Cách bấm tay Độ tin cậy */}
                    <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
                      <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                        <ScanSearch className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                        2. Nguồn đo &amp; Công thức Độ tin cậy AI (Confidence Fusion)
                      </p>
                      <div className="rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed">
                        <p>
                          Tổng điểm tin cậy ∑C_final ={" "}
                          <strong>
                            {(data.totalOcrConfidenceSum ?? 0).toFixed(4)}
                          </strong>{" "}
                          ({((data.totalOcrConfidenceSum ?? 0) * 100).toFixed(2)}%)
                        </p>
                        <p>
                          Số tag nguồn AI (Source = Ocr) M ={" "}
                          <strong>{data.ocrTagCount} tag</strong>{" "}
                          (tách riêng {data.manualTagCount} tag sửa tay 100% không tính vào TB AI)
                        </p>
                        <p className="mt-1 text-indigo-700 dark:text-indigo-300">
                          ⇒ Độ tin cậy TB = ∑C_final ÷ M ={" "}
                          {data.ocrTagCount > 0
                            ? `${(data.totalOcrConfidenceSum ?? 0).toFixed(4)} ÷ ${data.ocrTagCount} = ${(data.avgOcrConfidence * 100).toFixed(2)}%`
                            : "Chưa có tag OCR"}
                        </p>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        <strong className="text-foreground">Công thức đang kích hoạt (cấu hình động tại Admin):</strong>{" "}
                        <code className="rounded bg-muted px-1 font-mono">
                          C_final = clamp(min({(data.weightModel ?? 0.7).toFixed(2)}×C_model +{" "}
                          {(data.weightMatch ?? 0.3).toFixed(2)}×S_match −{" "}
                          {(data.ambiguousPenalty ?? 0.08).toFixed(2)}×I_amb, C_model +{" "}
                          {(data.matchBoostMax ?? 0.04).toFixed(2)}), 0,{" "}
                          {(data.reportSoftCap ?? 0.95).toFixed(2)})
                        </code>
                        . Mô hình thị giác: <strong>YOLOv8n</strong> (COCO person torso bands) +{" "}
                        <strong>PaddleOCR PP-OCRv5_mobile</strong> + đối soát Levenshtein Roster giải.
                      </p>
                    </div>
                  </div>

                  {/* Bảng mẫu đo từng ảnh để bấm máy tính tay */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                        <Info className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                        Bảng đối chiếu chi tiết từng ảnh trong tập mẫu ({data.recentProcessedSamples?.length ?? 0}/
                        {data.timingSampleCount ?? 0} ảnh gần nhất)
                      </p>
                      {(data.recentProcessedSamples?.length ?? 0) > 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-[11px]"
                          onClick={() => {
                            const samples = data.recentProcessedSamples ?? [];
                            const rows: (string | number)[][] = [
                              [
                                "stt",
                                "photoId",
                                "fileName",
                                "status",
                                "isPublished",
                                "bibs",
                                "avgOcrConfidencePct",
                                "ocrStartedAtUtc",
                                "ocrCompletedAtUtc",
                                "durationSeconds",
                                "timingSource",
                              ],
                              ...samples.map((s, idx) => [
                                idx + 1,
                                s.photoId,
                                s.fileName || "",
                                s.status,
                                s.isPublished ? "true" : "false",
                                (s.bibs || []).join("; "),
                                s.avgTagConfidence != null
                                  ? Number((s.avgTagConfidence * 100).toFixed(2))
                                  : "",
                                s.ocrStartedAtUtc || "",
                                s.ocrCompletedAtUtc || "",
                                s.durationSeconds,
                                s.timingSource,
                              ]),
                            ];
                            downloadCsv(
                              `raceday-ocr-audit-samples-${new Date().toISOString().slice(0, 10)}.csv`,
                              rows
                            );
                            toastSuccess("Đã tải CSV bảng mẫu đo thời gian & độ tin cậy OCR.");
                          }}
                        >
                          <Download className="size-3.5" />
                          Tải CSV bảng đối chiếu bấm tay
                        </Button>
                      ) : null}
                    </div>

                    {!(data.recentProcessedSamples?.length) ? (
                      <p className="rounded-xl border border-dashed border-border bg-muted/20 py-4 text-center text-muted-foreground">
                        Chưa có mẫu ảnh hoàn tất OCR trong khung thời gian này.
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-auto rounded-xl border border-border">
                        <Table className="min-w-[680px] text-[11px]">
                          <TableHeader>
                            <TableRow className="bg-muted/50 hover:bg-muted/50">
                              <TableHead className="w-10">#</TableHead>
                              <TableHead>Ảnh / File</TableHead>
                              <TableHead>Trạng thái</TableHead>
                              <TableHead>BIB</TableHead>
                              <TableHead>Conf AI TB</TableHead>
                              <TableHead>Hoàn tất OCR (VN)</TableHead>
                              <TableHead className="text-right">Thời lượng (s)</TableHead>
                              <TableHead>Nguồn đo</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {data.recentProcessedSamples.map((s, idx) => (
                              <TableRow key={s.photoId}>
                                <TableCell className="tabular-nums text-muted-foreground">
                                  {idx + 1}
                                </TableCell>
                                <TableCell className="font-mono">
                                  <span className="font-semibold text-foreground">
                                    {s.fileName || `#${s.photoId.slice(0, 8)}`}
                                  </span>
                                  <span className="ml-1.5 text-[10px] text-muted-foreground">
                                    ({s.photoId.slice(0, 8)})
                                  </span>
                                </TableCell>
                                <TableCell>{statusLabel(s.status)}</TableCell>
                                <TableCell className="font-mono font-semibold">
                                  {s.bibs?.length ? s.bibs.join(", ") : "—"}
                                </TableCell>
                                <TableCell className="tabular-nums">
                                  {s.avgTagConfidence != null
                                    ? `${(s.avgTagConfidence * 100).toFixed(2)}%`
                                    : "—"}
                                </TableCell>
                                <TableCell className="tabular-nums text-muted-foreground">
                                  {s.ocrCompletedAtUtc
                                    ? new Date(s.ocrCompletedAtUtc).toLocaleTimeString("vi-VN", {
                                        hour12: false,
                                      })
                                    : "—"}
                                </TableCell>
                                <TableCell className="text-right font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
                                  {s.durationSeconds.toFixed(2)}s
                                </TableCell>
                                <TableCell>
                                  {s.timingSource === "measured_ocr" ? (
                                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      AI Worker chuẩn
                                    </span>
                                  ) : (
                                    <span
                                      className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                                      title="Ảnh từ phiên bản cũ chưa có cột OcrDurationMs (tính UpdatedAt - CreatedAt)"
                                    >
                                      Dữ liệu cũ (Updated−Created)
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {(data.recentProcessedSamples?.length ?? 0) > 0 ? (
                      <p className="text-right font-mono text-[11px] text-muted-foreground">
                        Tổng {data.recentProcessedSamples!.length} dòng hiển thị ={" "}
                        <strong className="text-foreground">
                          {data.recentProcessedSamples!
                            .reduce((acc, x) => acc + x.durationSeconds, 0)
                            .toFixed(2)}
                          s
                        </strong>{" "}
                        → Trung bình các dòng hiển thị ={" "}
                        <strong className="text-cyan-700 dark:text-cyan-300">
                          {(
                            data.recentProcessedSamples!.reduce(
                              (acc, x) => acc + x.durationSeconds,
                              0
                            ) / data.recentProcessedSamples!.length
                          ).toFixed(2)}
                          s/ảnh
                        </strong>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <OcrAcademicReferencePanel />
        </section>

        {/* Charts Row */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">
                  {chartMode === "daily"
                    ? "Thông lượng tổng hợp theo ngày (UTC+7)"
                    : selectedDate
                      ? `Thông lượng 24 giờ ngày ${selectedDate} (UTC+7)`
                      : "Thông lượng xử lý 24 giờ gần nhất (UTC+7)"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {chartMode === "daily"
                    ? "Gộp toàn bộ các đợt OCR theo ngày — bấm vào một ngày để xem chi tiết từng giờ."
                    : "Số ảnh hoàn tất OCR theo từng khung giờ (00h–23h)."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setChartMode("daily")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-bold transition",
                      chartMode === "daily"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Theo ngày
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("hourly")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-bold transition",
                      chartMode === "hourly"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Theo giờ (24h)
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-emerald-500" /> Khớp
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-amber-400" /> Review
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-muted-foreground" /> Loại
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-rose-500" /> Lỗi
                  </span>
                </div>
              </div>
            </div>

            {chartMode === "daily" ? (
              <div className="mt-4 flex h-44 items-end gap-2 overflow-x-auto border-b border-border pb-2">
                {(data?.dailyThroughput ?? []).map((pt) => {
                  const sum = pt.matched + pt.review + pt.discarded + pt.failed;
                  const hPct =
                    sum > 0
                      ? Math.max(8, Math.round((sum / maxDayCount) * 100))
                      : 2;
                  return (
                    <button
                      type="button"
                      key={pt.date}
                      onClick={() => {
                        setSelectedDate(pt.date);
                        setChartMode("hourly");
                      }}
                      className="flex h-full min-w-[36px] flex-1 flex-col items-center justify-end gap-1 rounded-md hover:bg-muted/40"
                      title={`Ngày ${pt.label}: Khớp ${pt.matched}, Review ${pt.review}, Loại ${pt.discarded}, Lỗi ${pt.failed} (bấm xem 24h)`}
                    >
                      <span className="text-[10px] font-bold tabular-nums text-muted-foreground">
                        {sum > 0 ? sum : ""}
                      </span>
                      <div
                        className="flex w-full max-w-[30px] flex-col-reverse overflow-hidden rounded-t-md bg-muted"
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
                            className="bg-muted-foreground"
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
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {pt.label}
                      </span>
                    </button>
                  );
                })}
                {!data?.dailyThroughput?.length ? (
                  <p className="w-full self-center text-center text-xs text-muted-foreground">
                    Chưa có dữ liệu xử lý OCR trong khoảng thời gian đã chọn.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 flex h-44 items-end gap-1 border-b border-border pb-2">
                {(data?.hourlyThroughput ?? []).map((pt) => {
                  const sum = pt.matched + pt.review + pt.discarded + pt.failed;
                  const hPct =
                    sum > 0
                      ? Math.max(8, Math.round((sum / maxHourCount) * 100))
                      : 2;
                  return (
                    <div
                      key={pt.hourLabel}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                      title={`${pt.hourLabel}: Khớp ${pt.matched}, Review ${pt.review}, Loại ${pt.discarded}, Lỗi ${pt.failed}`}
                    >
                      <span className="text-[9px] font-bold tabular-nums text-muted-foreground">
                        {sum > 0 ? sum : ""}
                      </span>
                      <div
                        className="flex w-full max-w-[18px] flex-col-reverse overflow-hidden rounded-t-md bg-muted"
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
                            className="bg-muted-foreground"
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
                      <span className="text-[9px] text-muted-foreground">
                        {pt.hourLabel.slice(0, 2)}h
                      </span>
                    </div>
                  );
                })}
                {!data?.hourlyThroughput?.length ? (
                  <p className="w-full self-center text-center text-xs text-muted-foreground">
                    Chưa có dữ liệu xử lý trong 24 giờ qua.
                  </p>
                ) : null}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-foreground">
              Phân bố độ tin cậy (OCR Conf)
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Trên {data?.ocrTagCount ?? 0} tag OCR · Precision auto{" "}
              <span className="font-bold text-cyan-600 dark:text-cyan-400">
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
                      <span className="font-semibold text-foreground">
                        {b.label}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {b.count} ({share}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          b.bucket === "gte_95"
                            ? "bg-emerald-500"
                            : b.bucket === "85_95"
                              ? "bg-cyan-500"
                              : b.bucket === "70_85"
                                ? "bg-amber-400"
                                : "bg-rose-500"
                        )}
                        style={{ width: `${w}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center text-xs">
              <div>
                <dt className="text-muted-foreground">Match</dt>
                <dd className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {rates.matchPct}%
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Review</dt>
                <dd className="font-extrabold text-amber-600 dark:text-amber-400">
                  {rates.reviewPct}%
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Reject</dt>
                <dd className="font-extrabold text-muted-foreground">
                  {rates.rejectPct}%
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Zone Breakdown + Top Discard/Failure Reasons */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <MapPin className="size-4 text-cyan-600 dark:text-cyan-400" />
              Phân bổ theo vị trí / Checkpoint (Zone)
            </h3>
            {!data?.zoneBreakdown?.length ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Chưa có ảnh nào được tải lên giải này.
              </p>
            ) : (
              <div className="mt-3">
                <Table className="min-w-[540px] text-xs">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Zone / CP</TableHead>
                      <TableHead>Tổng</TableHead>
                      <TableHead>Đã khớp</TableHead>
                      <TableHead>Đã public</TableHead>
                      <TableHead>Review</TableHead>
                      <TableHead>Lỗi</TableHead>
                      <TableHead>Tỉ lệ khớp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.zoneBreakdown.map((z) => (
                      <TableRow key={z.zone}>
                        <TableCell className="font-semibold text-foreground">
                          {z.zone}
                        </TableCell>
                        <TableCell className="tabular-nums font-bold">
                          {z.total}
                        </TableCell>
                        <TableCell className="tabular-nums text-emerald-600 dark:text-emerald-400">
                          {z.matched}
                        </TableCell>
                        <TableCell className="tabular-nums text-teal-600 dark:text-teal-400">
                          {z.published}
                        </TableCell>
                        <TableCell className="tabular-nums text-amber-600 dark:text-amber-400">
                          {z.review}
                        </TableCell>
                        <TableCell className="tabular-nums text-rose-600 dark:text-rose-400">
                          {z.failed}
                        </TableCell>
                        <TableCell className="tabular-nums font-bold text-cyan-600 dark:text-cyan-400">
                          {pctOf(z.matched, z.total)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <AlertTriangle className="size-4 text-rose-500" />
              Top lý do loại / lỗi kỹ thuật
            </h3>
            {!data?.topDiscardReasons?.length ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Chưa ghi nhận ảnh bị loại hoặc lỗi OCR.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {data.topDiscardReasons.map((r) => (
                  <li
                    key={r.code}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {discardReasonLabel(r.code)}
                      </p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {r.code}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-background px-2 py-0.5 font-extrabold tabular-nums text-foreground shadow-sm">
                      {r.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-3 text-xs font-bold">
              <Link
                href="/photographer/ocr?tab=failed"
                className="text-rose-600 hover:underline dark:text-rose-400"
              >
                Xem ảnh lỗi →
              </Link>
              <Link
                href="/photographer/ocr?tab=discarded"
                className="text-muted-foreground hover:text-foreground hover:underline"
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
