"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ScanSearch,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import {
  PhotoPager,
  PAGE_SIZE,
} from "@/components/photographer/PhotoPager";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import { usePhotographerJob } from "@/context/PhotographerJobContext";
import {
  discardReasonLabel,
  formatConfidence,
  getPhotographerPhotoAnalytics,
  listPhotographerPhotos,
  ocrBatchRates,
  primaryBib,
  processPendingPhotos,
  statusLabel,
  type PhotoAnalyticsDto,
  type PhotoListItemDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastInfo, toastSuccess, toastWarn } from "@/lib/toast";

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

  // Soft refresh lists while OCR job runs in layout context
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
      <div className="mx-auto max-w-5xl space-y-5 px-1 py-2 animate-slide-up">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
              <ScanSearch className="h-7 w-7 text-cyan-500" />
              Nhận diện BIB
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Enqueue tối đa 500 ảnh/lần → OCR worker → khớp roster BIB. Có thể bấm
              Run tiếp cho ảnh mới/ảnh lỗi hoặc Đồng bộ nếu FE treo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ocrRunning || queueActive > 0 ? (
              <button
                type="button"
                disabled={!eventId || syncing}
                onClick={() => void onResync()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:border-cyan-300 hover:text-cyan-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                Đồng bộ trạng thái
              </button>
            ) : null}
            {failed.total > 0 ? (
              <button
                type="button"
                disabled={!eventId || busy}
                onClick={() => void onProcess("failed")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 shadow-sm hover:bg-rose-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Chạy lại ảnh lỗi ({failed.total})
              </button>
            ) : null}
            <button
              type="button"
              disabled={!eventId || busy || runnableCount === 0}
              onClick={() => void onProcess("all")}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {ocrRunning || queueActive > 0
                ? `Run tiếp (${runnableCount})`
                : `Chạy OCR (${runnableCount})`}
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

        {ocrStalled || stuckCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">
                  Phát hiện tiến trình OCR chậm hoặc có ảnh kẹt ({stuckCount} ảnh
                  kẹt &gt;4 phút trên worker)
                </p>
                <p className="text-xs text-amber-900/90">
                  Bấm «Đồng bộ trạng thái» để làm mới thanh tiến trình FE, hoặc «Run
                  tiếp» để đưa lại các ảnh đang kẹt/lỗi vào hàng đợi ngay lập tức.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void onResync()}
                className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                Đồng bộ ngay
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onProcess("all")}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
              >
                Khôi phục &amp; Run tiếp
              </button>
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => setListTab("pending")}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-cyan-300"
          >
            <p className="text-2xl font-extrabold text-amber-600">
              {pending.total}
            </p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Chờ / Queue {queueActive > 0 ? `(${queueActive} chạy)` : ""}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setListTab("failed")}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-rose-300"
          >
            <p className="text-2xl font-extrabold text-rose-600">
              {failed.total}
            </p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Lỗi kỹ thuật (Retry được)
            </p>
          </button>
          <button
            type="button"
            onClick={() => setListTab("matched")}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-emerald-300"
          >
            <p className="text-2xl font-extrabold text-emerald-600">
              {matched.total}
            </p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Đã khớp
            </p>
          </button>
          <Link
            href="/photographer/corrections"
            className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-amber-300"
          >
            <p className="text-2xl font-extrabold text-amber-700">
              {reviewTotal}
            </p>
            <p className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Cần review <ArrowRight className="h-3 w-3" />
            </p>
          </Link>
          <button
            type="button"
            onClick={() => setListTab("discarded")}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-slate-300"
          >
            <p className="text-2xl font-extrabold text-slate-600">
              {discarded.total}
            </p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Đã loại
            </p>
          </button>
        </div>

        {rates.processed > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-700">
            <div>
              <p className="font-extrabold text-slate-900">
                Tỉ lệ batch (đã xử lý {rates.processed})
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Khớp {rates.matchPct}% · Review {rates.reviewPct}% · Loại{" "}
                {rates.rejectPct}%
                {rates.estPrecision > 0 ? (
                  <>
                    {" "}
                    · Precision auto (khớp / khớp+review):{" "}
                    <span className="font-bold text-cyan-700">
                      {rates.estPrecision}%
                    </span>
                  </>
                ) : null}
                .
              </p>
            </div>
            <Link
              href="/photographer/analytics"
              className="inline-flex items-center gap-1 text-xs font-bold text-cyan-700 hover:underline"
            >
              Xem thống kê chi tiết <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setListTab(t.id)}
                className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  listTab === t.id
                    ? "bg-cyan-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t.label} <span className="opacity-80">({t.count})</span>
              </button>
            ))}
          </div>

          <PhotoTable
            title=""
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
        </div>
      </div>
    </RouteTab>
  );
}

export default function PhotographerOcrPage() {
  return (
    <Suspense
      fallback={
        <RouteTab tab="ocr">
          <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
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
  title,
  items,
  empty,
  page,
  total,
  loading,
  onPage,
  showReason,
}: {
  title: string;
  items: PhotoListItemDto[];
  empty: string;
  page: number;
  total: number;
  loading?: boolean;
  onPage: (page: number) => void;
  showReason?: boolean;
}) {
  return (
    <div>
      {title ? (
        <h2 className="mb-3 text-sm font-extrabold text-slate-900">
          {title}
          <span className="ml-2 font-semibold text-slate-400">{total}</span>
        </h2>
      ) : null}
      {!items.length ? (
        <p className="py-6 text-center text-sm text-slate-500">{empty}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="px-2 py-2 font-semibold">Ảnh</th>
                  <th className="px-2 py-2 font-semibold">BIB</th>
                  <th className="px-2 py-2 font-semibold">Conf</th>
                  <th className="px-2 py-2 font-semibold">Trạng thái</th>
                  {showReason ? (
                    <th className="px-2 py-2 font-semibold">Lý do / Lỗi</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const tag = [...(p.tags || [])].sort(
                    (a, b) => b.confidence - a.confidence
                  )[0];
                  return (
                    <tr key={p.id} className="border-b border-slate-50">
                      <td className="px-2 py-2">
                        <a
                          href={mediaOpenUrl(p.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block h-11 w-11 overflow-hidden rounded-lg border border-slate-200"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={mediaOpenUrl(p.url)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </a>
                      </td>
                      <td className="px-2 py-2 font-mono font-bold text-cyan-700">
                        {primaryBib(p)}
                      </td>
                      <td className="px-2 py-2 text-slate-600">
                        {tag ? formatConfidence(tag.confidence) : "—"}
                      </td>
                      <td className="px-2 py-2 text-xs font-semibold text-slate-600">
                        {statusLabel(p.status)}
                      </td>
                      {showReason ? (
                        <td className="px-2 py-2 text-xs text-rose-600">
                          {p.discardReason
                            ? discardReasonLabel(p.discardReason)
                            : "—"}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PhotoPager
            page={page}
            total={total}
            disabled={loading}
            onChange={onPage}
          />
        </>
      )}
    </div>
  );
}
