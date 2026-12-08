"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  XCircle,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import {
  PhotographerPageHeader,
  PhotoStatusBadge,
} from "@/components/photographer/PhotographerChrome";
import { PhotoPager, PAGE_SIZE } from "@/components/photographer/PhotoPager";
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
import { usePhotographerJob } from "@/context/PhotographerJobContext";
import {
  allBibs,
  discardReasonLabel,
  formatConfidence,
  getPhotographerPhotoAnalytics,
  listPhotographerPhotos,
  ocrBatchRates,
  processPendingPhotos,
  restorePhoto,
  type PhotoAnalyticsDto,
  type PhotoListItemDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastInfo, toastSuccess, toastWarn } from "@/lib/toast";
import { cn } from "@/lib/utils";

type PagedSlice = { items: PhotoListItemDto[]; total: number; page: number };
type ListTab = "pending" | "failed" | "matched" | "discarded";

const VALID_TABS = new Set<ListTab>(["pending", "failed", "matched", "discarded"]);

function PhotographerOcrInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as ListTab | null;
  const initialTab: ListTab =
    tabParam && VALID_TABS.has(tabParam) ? tabParam : "pending";

  const { assignment, eventId, loading, error, reload } = usePhotographerEvent();
  const { ocrRunning, ocrStalled, startOcrScan, resyncOcr, resetOcrDock } =
    usePhotographerJob();
  const [pending, setPending] = useState<PagedSlice>({
    items: [],
    total: 0,
    page: 1,
  });
  const [failed, setFailed] = useState<PagedSlice>({
    items: [],
    total: 0,
    page: 1,
  });
  const [matched, setMatched] = useState<PagedSlice>({
    items: [],
    total: 0,
    page: 1,
  });
  const [discarded, setDiscarded] = useState<PagedSlice>({
    items: [],
    total: 0,
    page: 1,
  });
  const [reviewTotal, setReviewTotal] = useState(0);
  const [analytics, setAnalytics] = useState<PhotoAnalyticsDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [loadingLists, setLoadingLists] = useState(false);
  const [listTab, setListTab] = useState<ListTab>(initialTab);

  const fetchAll = useCallback(
    async (
      eid: string,
      pendingPage = 1,
      failedPage = 1,
      matchedPage = 1,
      discardedPage = 1
    ) => {
      const [p, f, m, d, r, ana] = await Promise.all([
        listPhotographerPhotos(eid, "pending", pendingPage, PAGE_SIZE),
        listPhotographerPhotos(eid, "failed", failedPage, PAGE_SIZE),
        listPhotographerPhotos(eid, "matched", matchedPage, PAGE_SIZE),
        listPhotographerPhotos(eid, "discarded", discardedPage, PAGE_SIZE),
        listPhotographerPhotos(eid, "review", 1, 1),
        getPhotographerPhotoAnalytics(eid).catch(() => null),
      ]);
      setPending({ items: p.items, total: p.total, page: p.page });
      setFailed({ items: f.items, total: f.total, page: f.page });
      setMatched({ items: m.items, total: m.total, page: m.page });
      setDiscarded({ items: d.items, total: d.total, page: d.page });
      setReviewTotal(r.total);
      setAnalytics(ana);
    },
    []
  );

  const refresh = useCallback(
    async (
      eid: string,
      pendingPage = pending.page,
      failedPage = failed.page,
      matchedPage = matched.page,
      discardedPage = discarded.page
    ) => {
      if (!eid) {
        setPending({ items: [], total: 0, page: 1 });
        setFailed({ items: [], total: 0, page: 1 });
        setMatched({ items: [], total: 0, page: 1 });
        setDiscarded({ items: [], total: 0, page: 1 });
        setReviewTotal(0);
        setAnalytics(null);
        return;
      }
      setLoadingLists(true);
      try {
        await fetchAll(eid, pendingPage, failedPage, matchedPage, discardedPage);
      } catch (e) {
        toastError(e, "Không tải dữ liệu OCR.");
      } finally {
        setLoadingLists(false);
      }
    },
    [pending.page, failed.page, matched.page, discarded.page, fetchAll]
  );

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    Promise.all([
      listPhotographerPhotos(eventId, "pending", pending.page, PAGE_SIZE),
      listPhotographerPhotos(eventId, "failed", failed.page, PAGE_SIZE),
      listPhotographerPhotos(eventId, "matched", matched.page, PAGE_SIZE),
      listPhotographerPhotos(eventId, "discarded", discarded.page, PAGE_SIZE),
      listPhotographerPhotos(eventId, "review", 1, 1),
      getPhotographerPhotoAnalytics(eventId).catch(() => null),
    ])
      .then(([p, f, m, d, r, ana]) => {
        if (cancelled) return;
        setPending({ items: p.items, total: p.total, page: p.page });
        setFailed({ items: f.items, total: f.total, page: f.page });
        setMatched({ items: m.items, total: m.total, page: m.page });
        setDiscarded({ items: d.items, total: d.total, page: d.page });
        setReviewTotal(r.total);
        setAnalytics(ana);
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải dữ liệu OCR.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, pending.page, failed.page, matched.page, discarded.page]);

  useEffect(() => {
    if (!eventId || !ocrRunning) return;
    const id = setInterval(() => {
      void fetchAll(
        eventId,
        pending.page,
        failed.page,
        matched.page,
        discarded.page
      ).catch(() => undefined);
    }, 4000);
    return () => clearInterval(id);
  }, [
    eventId,
    ocrRunning,
    pending.page,
    failed.page,
    matched.page,
    discarded.page,
    fetchAll,
  ]);

  const rates = ocrBatchRates(matched.total, reviewTotal, discarded.total);
  const queueActive = (analytics?.queued ?? 0) + (analytics?.processing ?? 0);
  const stuckCount = analytics?.stuckProcessing ?? 0;
  const runnableCount =
    analytics != null
      ? analytics.pending + analytics.failed + analytics.stuckProcessing
      : pending.total;

  const onProcess = async (mode: "all" | "failed" = "all") => {
    if (!eventId) return;
    setBusy(true);
    try {
      const res = await processPendingPhotos(eventId, {
        mode,
        reclaimStuck: true,
      });
      if (res.queuedCount > 0) {
        const parts: string[] = [`Đã enqueue ${res.queuedCount} ảnh vào OCR`];
        if (res.failedRetriedCount) {
          parts.push(`thử lại ${res.failedRetriedCount} ảnh lỗi`);
        }
        if (res.reclaimedStuckCount) {
          parts.push(`khôi phục ${res.reclaimedStuckCount} ảnh kẹt`);
        }
        toastInfo(`${parts.join(" · ")}.`);
        startOcrScan(eventId, res.activeQueueCount || res.queuedCount);
      } else {
        resetOcrDock();
        toastWarn("Không còn ảnh chờ hoặc ảnh lỗi cần chạy OCR.");
      }
      await refresh(eventId, 1, 1, matched.page, discarded.page);
    } catch (e) {
      toastError(e, "Chạy OCR thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const onResync = async () => {
    if (!eventId) return;
    setSyncing(true);
    try {
      const active = await resyncOcr(eventId);
      await refresh(
        eventId,
        pending.page,
        failed.page,
        matched.page,
        discarded.page
      );
      if (active > 0) {
        toastSuccess(`Đã đồng bộ: còn ${active} ảnh đang xử lý trên worker.`);
      } else {
        toastSuccess("Đã đồng bộ với backend: hàng đợi worker hiện đang trống.");
      }
    } catch (e) {
      toastError(e, "Đồng bộ trạng thái OCR thất bại.");
    } finally {
      setSyncing(false);
    }
  };

  const onRestore = async (photoId: string) => {
    if (!eventId) return;
    setRestoringId(photoId);
    try {
      await restorePhoto(eventId, photoId);
      toastSuccess("Đã khôi phục ảnh về hàng chờ OCR (Chờ OCR).");
      await refresh(
        eventId,
        1,
        failed.page,
        matched.page,
        discarded.page
      );
    } catch (e) {
      toastError(e, "Khôi phục ảnh thất bại.");
    } finally {
      setRestoringId(null);
    }
  };

  const activeSlice =
    listTab === "matched"
      ? matched
      : listTab === "failed"
        ? failed
        : listTab === "pending"
          ? pending
          : discarded;

  const tabs: { id: ListTab; label: string; count: number }[] = [
    { id: "pending", label: "Chờ / Hàng đợi", count: pending.total },
    { id: "failed", label: "Lỗi kỹ thuật", count: failed.total },
    { id: "matched", label: "Đã khớp", count: matched.total },
    { id: "discarded", label: "Đã loại", count: discarded.total },
  ];

  return (
    <RouteTab tab="ocr">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={ScanSearch}
          title="Nhận diện BIB"
          description="Đưa ảnh vào hệ thống nhận diện tự động (tối đa 500 ảnh/lần) và đối chiếu danh sách BIB của giải. Có thể bấm Run tiếp hoặc Đồng bộ trạng thái nếu tiến trình hiển thị bị chững."
          actions={
            <>
              {ocrRunning || queueActive > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!eventId || syncing}
                  onClick={() => void onResync()}
                  className="min-h-11"
                >
                  <RefreshCw
                    className={cn("size-4", syncing && "animate-spin")}
                  />
                  Đồng bộ trạng thái
                </Button>
              ) : null}
              {failed.total > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!eventId || busy}
                  onClick={() => void onProcess("failed")}
                  className="min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10"
                >
                  <RotateCcw className="size-4" />
                  Chạy lại ảnh lỗi ({failed.total})
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={!eventId || busy || runnableCount === 0}
                onClick={() => void onProcess("all")}
                className="min-h-11 bg-cyan-600 text-white hover:bg-cyan-500"
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
                {ocrRunning || queueActive > 0
                  ? `Run tiếp (${runnableCount})`
                  : `Chạy OCR (${runnableCount})`}
              </Button>
            </>
          }
        />

        <AssignmentBanner
          assignment={assignment}
          loading={loading}
          error={error}
          onRefresh={() => {
            void reload();
            if (eventId) void refresh(eventId);
          }}
        />

        {ocrStalled || stuckCount > 0 ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-bold">
                  Phát hiện tiến trình OCR chậm hoặc có ảnh kẹt ({stuckCount} ảnh
                  kẹt &gt;4 phút trên worker)
                </p>
                <p className="text-xs opacity-90">
                  Bấm «Đồng bộ trạng thái» để cập nhật lại thanh tiến trình, hoặc «Khôi
                  phục &amp; Run tiếp» để đưa lại các ảnh đang kẹt/lỗi vào hàng đợi.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={syncing}
                onClick={() => void onResync()}
              >
                Đồng bộ ngay
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void onProcess("all")}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                Khôi phục &amp; Run tiếp
              </Button>
            </div>
          </div>
        ) : null}

        <section
          aria-label="Tổng quan trạng thái OCR"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <button
            type="button"
            onClick={() => setListTab("pending")}
            className={cn(
              "rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-cyan-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
              listTab === "pending" ? "border-cyan-500/60" : "border-border"
            )}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Chờ / Queue</span>
              <Clock className="size-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
              {pending.total.toLocaleString("vi-VN")}
            </p>
            {queueActive > 0 ? (
              <p className="mt-0.5 text-[11px] font-medium text-cyan-600 dark:text-cyan-400">
                {queueActive} ảnh đang chạy worker
              </p>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setListTab("failed")}
            className={cn(
              "rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-destructive/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
              listTab === "failed" ? "border-destructive/60" : "border-border"
            )}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Lỗi kỹ thuật</span>
              <AlertTriangle className="size-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
              {failed.total.toLocaleString("vi-VN")}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Có thể bấm chạy lại
            </p>
          </button>

          <button
            type="button"
            onClick={() => setListTab("matched")}
            className={cn(
              "rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-emerald-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
              listTab === "matched" ? "border-emerald-500/60" : "border-border"
            )}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Đã khớp BIB</span>
              <CheckCircle2 className="size-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {matched.total.toLocaleString("vi-VN")}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Sẵn sàng xuất bản
            </p>
          </button>

          <Link
            href="/photographer/corrections"
            className="rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:border-amber-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Cần review</span>
              <ArrowRight className="size-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
              {reviewTotal.toLocaleString("vi-VN")}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-cyan-600 dark:text-cyan-400">
              Mở hàng sửa BIB →
            </p>
          </Link>

          <button
            type="button"
            onClick={() => setListTab("discarded")}
            className={cn(
              "rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
              listTab === "discarded" ? "border-foreground/30" : "border-border"
            )}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Đã loại</span>
              <XCircle className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">
              {discarded.total.toLocaleString("vi-VN")}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Không BIB / bị loại
            </p>
          </button>
        </section>

        {rates.processed > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm shadow-sm">
            <div>
              <p className="font-extrabold text-foreground">
                Chất lượng batch (đã xử lý {rates.processed.toLocaleString("vi-VN")})
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Khớp {rates.matchPct}% · Review {rates.reviewPct}% · Loại{" "}
                {rates.rejectPct}%
                {rates.estPrecision > 0 ? (
                  <>
                    {" "}
                    · Precision auto:{" "}
                    <span className="font-bold text-cyan-600 dark:text-cyan-400">
                      {rates.estPrecision}%
                    </span>
                  </>
                ) : null}
              </p>
            </div>
            <Link
              href="/photographer/analytics"
              className="inline-flex items-center gap-1 text-xs font-bold text-cyan-600 hover:underline dark:text-cyan-400"
            >
              Xem thống kê &amp; biểu đồ hiệu năng
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : null}

        <section
          aria-label="Danh sách ảnh theo trạng thái OCR"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Lọc trạng thái ảnh OCR"
              className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1"
            >
              {tabs.map((t) => {
                const active = listTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setListTab(t.id)}
                    className={cn(
                      "min-h-9 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                      active
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {t.label}{" "}
                    <span className="tabular-nums opacity-75">({t.count})</span>
                  </button>
                );
              })}
            </div>
            {loadingLists ? (
              <Loader2 className="size-4 animate-spin text-cyan-600 dark:text-cyan-400" />
            ) : null}
          </div>

          <PhotoTable
            items={activeSlice.items}
            empty={
              listTab === "matched"
                ? "Chưa có ảnh matched."
                : listTab === "failed"
                  ? "Không có ảnh lỗi OCR."
                  : listTab === "pending"
                    ? "Không còn ảnh pending."
                    : "Chưa có ảnh discarded."
            }
            page={activeSlice.page}
            total={activeSlice.total}
            loading={loadingLists}
            showReason={
              listTab === "discarded" ||
              listTab === "failed" ||
              (listTab === "pending" && failed.total > 0)
            }
            onRestore={listTab === "discarded" ? (id) => void onRestore(id) : undefined}
            restoringId={restoringId}
            onPage={(p) => {
              if (listTab === "matched")
                setMatched((m) => ({ ...m, page: p }));
              else if (listTab === "failed")
                setFailed((x) => ({ ...x, page: p }));
              else if (listTab === "pending")
                setPending((x) => ({ ...x, page: p }));
              else setDiscarded((x) => ({ ...x, page: p }));
            }}
          />
        </section>
      </div>
    </RouteTab>
  );
}

export default function PhotographerOcrPage() {
  return (
    <Suspense
      fallback={
        <RouteTab tab="ocr">
          <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
            Đang tải hàng đợi OCR…
          </div>
        </RouteTab>
      }
    >
      <PhotographerOcrInner />
    </Suspense>
  );
}

function PhotoTable({
  items,
  empty,
  page,
  total,
  loading,
  onPage,
  showReason,
  onRestore,
  restoringId,
}: {
  items: PhotoListItemDto[];
  empty: string;
  page: number;
  total: number;
  loading?: boolean;
  onPage: (page: number) => void;
  showReason?: boolean;
  onRestore?: (photoId: string) => void;
  restoringId?: string | null;
}) {
  if (!items.length) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-muted/30 py-8 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  }

  return (
    <div>
      <Table className="min-w-[540px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Ảnh</TableHead>
            <TableHead>BIB</TableHead>
            <TableHead>Conf</TableHead>
            <TableHead>Trạng thái</TableHead>
            {showReason ? <TableHead>Lý do / Lỗi</TableHead> : null}
            {onRestore ? <TableHead className="text-right">Thao tác</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((p) => {
            const tag = [...(p.tags || [])].sort(
              (a, b) => b.confidence - a.confidence
            )[0];
            const canRestore =
              !!onRestore &&
              p.status === "discarded" &&
              p.discardReason !== "runner_removal_request";
            return (
              <TableRow key={p.id}>
                <TableCell>
                  <a
                    href={mediaOpenUrl(p.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block size-11 overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mediaOpenUrl(p.url)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </a>
                </TableCell>
                <TableCell className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
                  {allBibs(p)}
                </TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {tag ? formatConfidence(tag.confidence) : "—"}
                </TableCell>
                <TableCell>
                  <PhotoStatusBadge status={p.status} />
                </TableCell>
                {showReason ? (
                  <TableCell className="text-xs text-rose-600 dark:text-rose-400">
                    {p.discardReason ? discardReasonLabel(p.discardReason) : "—"}
                  </TableCell>
                ) : null}
                {onRestore ? (
                  <TableCell className="text-right">
                    {canRestore ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={restoringId === p.id}
                        onClick={() => onRestore(p.id)}
                        className="min-h-8"
                      >
                        {restoringId === p.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="size-3.5" />
                        )}
                        Khôi phục
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <PhotoPager
        page={page}
        total={total}
        disabled={loading}
        onChange={onPage}
      />
    </div>
  );
}
