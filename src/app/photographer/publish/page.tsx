"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Images,
  Loader2,
  Rocket,
  Save,
  Search,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import {
  PhotographerPageHeader,
  PhotoStatusBadge,
} from "@/components/photographer/PhotographerChrome";
import { PhotoPager, PAGE_SIZE } from "@/components/photographer/PhotoPager";
import { ZoomablePhoto } from "@/components/photographer/ZoomablePhoto";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import {
  allBibs,
  correctPhotoBib,
  formatConfidence,
  listPhotographerPhotos,
  primaryBib,
  publishPhotos,
  unpublishPhotos,
  type PhotoListItemDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastSuccess } from "@/lib/toast";
import { cn } from "@/lib/utils";

type PanelTab = "ready" | "library";

function PhotographerPublishInner() {
  const searchParams = useSearchParams();
  const initialTab: PanelTab =
    searchParams.get("tab") === "library" ? "library" : "ready";
  const { assignment, eventId, loading, error, reload } = usePhotographerEvent();
  const [panel, setPanel] = useState<PanelTab>(initialTab);

  const [bibInput, setBibInput] = useState("");
  const [debouncedBib, setDebouncedBib] = useState("");

  const [ready, setReady] = useState<PhotoListItemDto[]>([]);
  const [readyTotal, setReadyTotal] = useState(0);
  const [readyUnfilteredTotal, setReadyUnfilteredTotal] = useState(0);
  const [readyPage, setReadyPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const [published, setPublished] = useState<PhotoListItemDto[]>([]);
  const [publishedTotal, setPublishedTotal] = useState(0);
  const [publishedUnfilteredTotal, setPublishedUnfilteredTotal] = useState(0);
  const [pubPage, setPubPage] = useState(1);
  const [pubBusy, setPubBusy] = useState(false);

  const [selectedReady, setSelectedReady] = useState<Set<string>>(new Set());
  const [selectedPub, setSelectedPub] = useState<Set<string>>(new Set());
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);

  const [preview, setPreview] = useState<PhotoListItemDto | null>(null);
  const [bibDraft, setBibDraft] = useState("");
  const [savingBib, setSavingBib] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedBib(bibInput.trim());
    }, 300);
    return () => window.clearTimeout(id);
  }, [bibInput]);

  const bibFilterParam = debouncedBib || undefined;

  const refreshCounts = useCallback(async (eid: string) => {
    if (!eid) return;
    try {
      const [r, p] = await Promise.all([
        listPhotographerPhotos(eid, "ready", 1, 1),
        listPhotographerPhotos(eid, "published", 1, 1),
      ]);
      setReadyUnfilteredTotal(r.total);
      setPublishedUnfilteredTotal(p.total);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshReady = useCallback(
    async (eid: string, page: number, bib?: string) => {
      if (!eid) {
        setReady([]);
        setReadyTotal(0);
        setSelectedReady(new Set());
        return;
      }
      setBusy(true);
      try {
        const res = await listPhotographerPhotos(eid, "ready", page, PAGE_SIZE, {
          bib,
        });
        setReady(res.items);
        setReadyTotal(res.total);
        if (!bib) setReadyUnfilteredTotal(res.total);
        setSelectedReady(new Set(res.items.map((p) => p.id)));
      } catch (e) {
        toastError(e, "Không tải ảnh chờ publish.");
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const refreshPublished = useCallback(
    async (eid: string, page: number, bib?: string) => {
      if (!eid) {
        setPublished([]);
        setPublishedTotal(0);
        setSelectedPub(new Set());
        return;
      }
      setPubBusy(true);
      try {
        const res = await listPhotographerPhotos(
          eid,
          "published",
          page,
          PAGE_SIZE,
          { bib }
        );
        setPublished(res.items);
        setPublishedTotal(res.total);
        if (!bib) setPublishedUnfilteredTotal(res.total);
        setSelectedPub(new Set());
      } catch (e) {
        toastError(e, "Không tải thư viện đã publish.");
      } finally {
        setPubBusy(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    Promise.all([
      listPhotographerPhotos(eventId, "ready", 1, 1),
      listPhotographerPhotos(eventId, "published", 1, 1),
    ])
      .then(([r, p]) => {
        if (cancelled) return;
        setReadyUnfilteredTotal(r.total);
        setPublishedUnfilteredTotal(p.total);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (!eventId || panel !== "ready") return;
    let cancelled = false;
    listPhotographerPhotos(eventId, "ready", readyPage, PAGE_SIZE, {
      bib: bibFilterParam,
    })
      .then((res) => {
        if (cancelled) return;
        setReady(res.items);
        setReadyTotal(res.total);
        if (!bibFilterParam) setReadyUnfilteredTotal(res.total);
        setSelectedReady(new Set(res.items.map((p) => p.id)));
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải ảnh chờ publish.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, panel, readyPage, bibFilterParam]);

  useEffect(() => {
    if (!eventId || panel !== "library") return;
    let cancelled = false;
    listPhotographerPhotos(eventId, "published", pubPage, PAGE_SIZE, {
      bib: bibFilterParam,
    })
      .then((res) => {
        if (cancelled) return;
        setPublished(res.items);
        setPublishedTotal(res.total);
        if (!bibFilterParam) setPublishedUnfilteredTotal(res.total);
        setSelectedPub(new Set());
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải thư viện đã publish.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, panel, pubPage, bibFilterParam]);

  const allReadySelected = useMemo(
    () => ready.length > 0 && selectedReady.size === ready.length,
    [ready.length, selectedReady.size]
  );

  const allPubSelected = useMemo(
    () => published.length > 0 && selectedPub.size === published.length,
    [published.length, selectedPub.size]
  );

  const tabs: {
    id: PanelTab;
    label: string;
    count: number;
    icon: typeof Rocket;
  }[] = [
    {
      id: "ready",
      label: "Chờ xuất bản",
      count: readyUnfilteredTotal,
      icon: Rocket,
    },
    {
      id: "library",
      label: "Thư viện công khai",
      count: publishedUnfilteredTotal,
      icon: Images,
    },
  ];

  const toggleReadyOne = (id: string) => {
    setSelectedReady((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReadyAll = () => {
    if (allReadySelected) setSelectedReady(new Set());
    else setSelectedReady(new Set(ready.map((p) => p.id)));
  };

  const togglePubOne = (id: string) => {
    setSelectedPub((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePubAll = () => {
    if (allPubSelected) setSelectedPub(new Set());
    else setSelectedPub(new Set(published.map((p) => p.id)));
  };

  const openPreview = (photo: PhotoListItemDto) => {
    setPreview(photo);
    const joined = allBibs(photo);
    setBibDraft(joined === "—" ? "" : joined);
  };

  const runPublish = async (allReady: boolean, overrideIds?: string[]) => {
    if (!eventId) return;
    setPublishing(true);
    try {
      let publishedCount = 0;
      if (allReady) {
        for (let i = 0; i < 20; i++) {
          const res = await publishPhotos(eventId, { allReady: true });
          publishedCount += res.publishedCount ?? 0;
          if ((res.publishedCount ?? 0) === 0) break;
        }
      } else {
        const ids = overrideIds ?? [...selectedReady];
        if (!ids.length) {
          toastError(new Error("Chọn ít nhất 1 ảnh."), "Chọn ít nhất 1 ảnh.");
          return;
        }
        const res = await publishPhotos(eventId, { photoIds: ids });
        publishedCount = res.publishedCount ?? 0;
      }
      toastSuccess(
        publishedCount > 0
          ? `Đã publish ${publishedCount} ảnh — runner tìm được.`
          : "Không có ảnh nào được publish."
      );
      setPreview(null);
      setReadyPage(1);
      setPubPage(1);
      await refreshCounts(eventId);
      await refreshReady(eventId, 1, bibFilterParam);
    } catch (e) {
      toastError(e, "Publish thất bại.");
    } finally {
      setPublishing(false);
    }
  };

  const runUnpublish = async (ids: string[]) => {
    if (!eventId || !ids.length) return;
    setUnpublishing(true);
    try {
      const res = await unpublishPhotos(eventId, { photoIds: ids });
      toastSuccess(
        res.unpublishedCount > 0
          ? `Đã gỡ ${res.unpublishedCount} ảnh khỏi thư viện công khai (về trạng thái chờ xuất bản).`
          : "Không có ảnh nào bị gỡ."
      );
      setPreview(null);
      await refreshCounts(eventId);
      await refreshPublished(eventId, pubPage, bibFilterParam);
    } catch (e) {
      toastError(e, "Gỡ publish thất bại.");
    } finally {
      setUnpublishing(false);
    }
  };

  const savePreviewBib = async () => {
    if (!eventId || !preview) return;
    const raw = bibDraft.trim();
    if (!raw) {
      toastError("Nhập ít nhất 1 BIB hợp lệ.");
      return;
    }
    setSavingBib(true);
    try {
      const updated = await correctPhotoBib(eventId, preview.id, raw);
      toastSuccess(`Đã cập nhật BIB → ${allBibs(updated)}`);
      setPreview(updated);
      if (panel === "ready") {
        await refreshReady(eventId, readyPage, bibFilterParam);
      } else {
        await refreshPublished(eventId, pubPage, bibFilterParam);
      }
    } catch (e) {
      toastError(e, "Cập nhật BIB thất bại.");
    } finally {
      setSavingBib(false);
    }
  };

  return (
    <RouteTab tab="publish">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={Rocket}
          title="Xuất bản & thư viện"
          description="Publish ảnh đã khớp BIB để VĐV tìm kiếm và tải về. Tab Thư viện hiển thị toàn bộ ảnh đang công khai và cho phép gỡ hoặc chỉnh BIB."
        />

        <AssignmentBanner
          assignment={assignment}
          loading={loading}
          error={error}
          onRefresh={() => {
            void reload();
            if (!eventId) return;
            void refreshCounts(eventId);
            if (panel === "ready") void refreshReady(eventId, readyPage, bibFilterParam);
            else void refreshPublished(eventId, pubPage, bibFilterParam);
          }}
        />

        <section
          aria-label="Quản lý xuất bản và thư viện"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div
              role="tablist"
              aria-label="Chế độ xem"
              className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1"
            >
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = panel === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPanel(t.id)}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors",
                      active
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                    {t.label}{" "}
                    <span className="tabular-nums opacity-75">({t.count})</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={bibInput}
                onChange={(e) => {
                  setBibInput(e.target.value);
                  setReadyPage(1);
                  setPubPage(1);
                }}
                placeholder="Tìm BIB toàn bộ ảnh…"
                aria-label="Tìm theo số BIB"
                className="pl-9"
              />
            </div>
          </div>

          {panel === "ready" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-input accent-cyan-600"
                    checked={allReadySelected}
                    disabled={!ready.length || publishing}
                    onChange={toggleReadyAll}
                  />
                  Chọn trang này ({selectedReady.size}/{ready.length})
                </label>
                {busy ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : null}
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={!selectedReady.size || publishing || !eventId}
                    onClick={() => void runPublish(false)}
                    className="min-h-10 bg-cyan-600 text-white hover:bg-cyan-500"
                  >
                    {publishing ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Rocket className="size-4" />
                    )}
                    Publish đã chọn ({selectedReady.size})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!readyUnfilteredTotal || publishing || !eventId}
                    onClick={() => void runPublish(true)}
                    className="min-h-10 border-cyan-500/40 text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-300"
                  >
                    Publish tất cả ({readyUnfilteredTotal})
                  </Button>
                </div>
              </div>

              {!ready.length && !busy ? (
                <p className="rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center text-sm text-muted-foreground">
                  {bibFilterParam
                    ? `Không tìm thấy ảnh chờ xuất bản cho BIB "${bibFilterParam}".`
                    : publishedUnfilteredTotal > 0
                      ? "Không còn ảnh chờ publish. Upload + chạy OCR thêm rồi quay lại."
                      : "Chưa có ảnh matched. Upload → chạy OCR trước."}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {ready.map((p) => {
                    const checked = selectedReady.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={cn(
                          "group relative overflow-hidden rounded-2xl border bg-background shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
                          checked
                            ? "border-cyan-500 ring-2 ring-cyan-500/25"
                            : "border-border"
                        )}
                      >
                        <label className="absolute left-2 top-2 z-10 inline-flex cursor-pointer items-center rounded-md border border-border bg-card/90 px-1.5 py-1 shadow backdrop-blur-sm">
                          <input
                            type="checkbox"
                            className="size-4 rounded border-input accent-cyan-600"
                            checked={checked}
                            disabled={publishing}
                            onChange={() => toggleReadyOne(p.id)}
                            aria-label={`Chọn ảnh BIB ${primaryBib(p)}`}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => openPreview(p)}
                          className="block w-full text-left"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={mediaOpenUrl(p.url)}
                              alt=""
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-zinc-950/75 px-2 py-0.5 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                              <Eye className="size-3" />
                              Soi &amp; sửa
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                            <p className="truncate font-mono text-sm font-bold text-cyan-600 dark:text-cyan-400">
                              {allBibs(p)}
                            </p>
                            <Badge variant="pending">Chưa public</Badge>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <PhotoPager
                page={readyPage}
                total={readyTotal}
                onChange={setReadyPage}
                disabled={busy || publishing}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-input accent-cyan-600"
                    checked={allPubSelected}
                    disabled={!published.length || unpublishing}
                    onChange={togglePubAll}
                  />
                  Chọn trang này ({selectedPub.size}/{published.length})
                </label>
                <Badge variant="success" className="gap-1.5 px-3 py-1 text-xs">
                  <CheckCircle2 className="size-3.5" />
                  <span className="tabular-nums font-bold">
                    {publishedTotal.toLocaleString("vi-VN")}
                  </span>{" "}
                  {bibFilterParam ? "ảnh khớp bộ lọc" : "đã public"}
                </Badge>
                {pubBusy ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : null}
                {selectedPub.size > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={unpublishing}
                    onClick={() => void runUnpublish([...selectedPub])}
                    className="ml-auto min-h-9 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                  >
                    {unpublishing ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <EyeOff className="size-4" />
                    )}
                    Gỡ công khai ({selectedPub.size})
                  </Button>
                ) : null}
              </div>

              {!published.length && !pubBusy ? (
                <p className="rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center text-sm text-muted-foreground">
                  {publishedUnfilteredTotal === 0
                    ? "Chưa có ảnh public."
                    : bibFilterParam
                      ? `Không có ảnh public khớp BIB "${bibFilterParam}".`
                      : "Không có dữ liệu."}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {published.map((p) => {
                    const checked = selectedPub.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={cn(
                          "group relative overflow-hidden rounded-2xl border bg-background shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
                          checked
                            ? "border-amber-500 ring-2 ring-amber-500/25"
                            : "border-border"
                        )}
                      >
                        <label className="absolute left-2 top-2 z-10 inline-flex cursor-pointer items-center rounded-md border border-border bg-card/90 px-1.5 py-1 shadow backdrop-blur-sm">
                          <input
                            type="checkbox"
                            className="size-4 rounded border-input accent-cyan-600"
                            checked={checked}
                            disabled={unpublishing}
                            onChange={() => togglePubOne(p.id)}
                            aria-label={`Chọn ảnh công khai ${primaryBib(p)}`}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => openPreview(p)}
                          className="block w-full text-left"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={mediaOpenUrl(p.url)}
                              alt=""
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-zinc-950/75 px-2 py-0.5 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                              <Eye className="size-3" />
                              Xem chi tiết
                            </span>
                          </div>
                          <div className="px-2.5 py-2">
                            <p className="truncate font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                              {allBibs(p)}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {p.zone || "—"}
                              {p.publishedAtUtc
                                ? ` · ${new Date(p.publishedAtUtc).toLocaleString("vi-VN")}`
                                : ""}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <PhotoPager
                page={pubPage}
                total={publishedTotal}
                onChange={setPubPage}
                disabled={pubBusy || unpublishing}
              />
            </div>
          )}
        </section>
      </div>

      <Dialog
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open && !savingBib && !publishing && !unpublishing) {
            setPreview(null);
          }
        }}
      >
        <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
          {preview ? (
            <>
              <DialogHeader className="border-b border-border px-5 py-3.5 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  {preview.isPublished ? "Ảnh đang công khai" : "Ảnh chờ xuất bản"}
                </p>
                <DialogTitle className="flex flex-wrap items-center gap-2 text-base font-extrabold">
                  <span className="font-mono">{allBibs(preview)}</span>
                  <PhotoStatusBadge status={preview.status} />
                  {preview.zone ? (
                    <span className="text-sm font-normal text-muted-foreground">
                      · {preview.zone}
                    </span>
                  ) : null}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Xem phóng to ảnh, chỉnh BIB hoặc bật/tắt trạng thái công khai.
                </DialogDescription>
              </DialogHeader>

              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.45fr_1fr]">
                <div className="min-h-[260px] bg-zinc-950 p-2 lg:min-h-[460px]">
                  <ZoomablePhoto url={preview.url} />
                </div>

                <div className="flex min-h-0 flex-col gap-4 overflow-y-auto border-t border-border p-4 lg:border-l lg:border-t-0">
                  <div>
                    <h3 className="text-sm font-extrabold text-foreground">
                      Danh sách BIB gắn trên ảnh
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(preview.tags || []).map((t, i) => (
                        <Badge
                          key={`${t.bib}-${i}`}
                          variant="cyan"
                          className="font-mono"
                        >
                          {t.bib} · {formatConfidence(t.confidence)}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Chỉnh sửa nhanh BIB (nhiều BIB cách nhau dấu phẩy)
                    </label>
                    {preview.isPublished ? (
                      <div className="mt-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                        <p className="font-bold">
                          Đã khóa sửa trực tiếp trên ảnh đang công khai
                        </p>
                        <p className="mt-0.5 opacity-90">
                          Để tránh thay đổi đột ngột ảnh VĐV đang tra cứu trên thư viện công khai, vui lòng bấm{" "}
                          <strong>«Gỡ khỏi thư viện công khai»</strong> bên dưới trước khi chỉnh sửa lại số BIB.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex gap-2">
                        <Input
                          value={bibDraft}
                          onChange={(e) => setBibDraft(e.target.value)}
                          placeholder="A0020, A0025"
                          disabled={savingBib}
                          className="font-mono text-sm"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={savingBib || !bibDraft.trim()}
                          onClick={() => void savePreviewBib()}
                          className="shrink-0"
                        >
                          {savingBib ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Save className="size-4" />
                          )}
                          Lưu BIB
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
                    {preview.isPublished ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={unpublishing}
                        onClick={() => void runUnpublish([preview.id])}
                        className="min-h-11 flex-1 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                      >
                        {unpublishing ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <EyeOff className="size-4" />
                        )}
                        Gỡ khỏi thư viện công khai
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={publishing}
                        onClick={() => void runPublish(false, [preview.id])}
                        className="min-h-11 flex-1 bg-cyan-600 text-white hover:bg-cyan-500"
                      >
                        {publishing ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Rocket className="size-4" />
                        )}
                        Publish ảnh này
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </RouteTab>
  );
}

export default function PhotographerPublishPage() {
  return (
    <Suspense
      fallback={
        <RouteTab tab="publish">
          <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
            Đang tải trang xuất bản…
          </div>
        </RouteTab>
      }
    >
      <PhotographerPublishInner />
    </Suspense>
  );
}
