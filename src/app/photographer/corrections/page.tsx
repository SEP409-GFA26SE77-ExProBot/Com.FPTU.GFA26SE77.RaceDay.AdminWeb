"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Square,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import {
  PhotographerPageHeader,
  PhotoStatusBadge,
} from "@/components/photographer/PhotographerChrome";
import { ZoomablePhoto } from "@/components/photographer/ZoomablePhoto";
import { PhotoPager, PAGE_SIZE } from "@/components/photographer/PhotoPager";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import {
  allBibs,
  correctPhotoBib,
  discardPhoto,
  formatConfidence,
  listPhotographerPhotos,
  statusLabel,
  type PhotoListItemDto,
  type PhotoTagDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastSuccess, toastWarn } from "@/lib/toast";
import { cn } from "@/lib/utils";

function parseBibDraft(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    ),
  ];
}

export default function PhotographerCorrectionsPage() {
  const { assignment, eventId, loading, error, reload } = usePhotographerEvent();
  const [items, setItems] = useState<PhotoListItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [detail, setDetail] = useState<PhotoListItemDto | null>(null);
  const [confirmDiscardIds, setConfirmDiscardIds] = useState<string[] | null>(
    null
  );

  const applyResponse = useCallback(
    (res: { items: PhotoListItemDto[]; total: number; page: number }) => {
      setItems(res.items);
      setTotal(res.total);
      setPage(res.page);
      const next: Record<string, string> = {};
      for (const photo of res.items) {
        const joined = allBibs(photo);
        next[photo.id] = joined === "—" ? "" : joined;
      }
      setDrafts((prev) => ({ ...prev, ...next }));
      setSelected((prev) => {
        const keep: Record<string, boolean> = {};
        for (const photo of res.items) {
          if (prev[photo.id]) keep[photo.id] = true;
        }
        return keep;
      });
      setDetail((cur) => {
        if (!cur) return null;
        return res.items.find((x) => x.id === cur.id) ?? null;
      });
    },
    []
  );

  const refresh = useCallback(
    async (eid: string, p = page) => {
      if (!eid) {
        setItems([]);
        setTotal(0);
        setSelected({});
        return;
      }
      setLoadingList(true);
      try {
        const res = await listPhotographerPhotos(eid, "review", p, PAGE_SIZE);
        applyResponse(res);
      } catch (e) {
        toastError(e, "Không tải hàng review.");
      } finally {
        setLoadingList(false);
      }
    },
    [page, applyResponse]
  );

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    listPhotographerPhotos(eventId, "review", page, PAGE_SIZE)
      .then((res) => {
        if (!cancelled) applyResponse(res);
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải hàng review.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, page, applyResponse]);

  const selectedIds = useMemo(
    () => items.filter((p) => selected[p.id]).map((p) => p.id),
    [items, selected]
  );
  const allPageSelected =
    items.length > 0 && items.every((p) => selected[p.id]);

  const toggleOne = (id: string) => {
    setSelected((s) => ({ ...s, [id]: !s[id] }));
  };

  const toggleAllPage = () => {
    if (allPageSelected) {
      setSelected((s) => {
        const next = { ...s };
        for (const p of items) delete next[p.id];
        return next;
      });
      return;
    }
    setSelected((s) => {
      const next = { ...s };
      for (const p of items) next[p.id] = true;
      return next;
    });
  };

  const detailIdx = useMemo(
    () => (detail ? items.findIndex((x) => x.id === detail.id) : -1),
    [detail, items]
  );

  const stepDetail = useCallback(
    (delta: -1 | 1) => {
      if (detailIdx < 0) return;
      const target = items[detailIdx + delta];
      if (target) setDetail(target);
    },
    [detailIdx, items]
  );

  useEffect(() => {
    if (!detail || confirmDiscardIds) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA";
      if ((e.key === "ArrowLeft" && (!inInput || e.altKey))) {
        e.preventDefault();
        stepDetail(-1);
      } else if ((e.key === "ArrowRight" && (!inInput || e.altKey))) {
        e.preventDefault();
        stepDetail(1);
      } else if (e.key === "Delete" && e.shiftKey) {
        e.preventDefault();
        setConfirmDiscardIds([detail.id]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detail, confirmDiscardIds, stepDetail]);

  const onSave = async (photoId: string, advanceNext = false) => {
    if (!eventId) return;
    const bibs = parseBibDraft(drafts[photoId] || "");
    if (!bibs.length) {
      toastError("Nhập ít nhất 1 BIB hợp lệ (vd A0020 hoặc A0020, A0025).");
      return;
    }
    const nextCandidate =
      advanceNext && detailIdx >= 0
        ? items[detailIdx + 1] ?? items[detailIdx - 1] ?? null
        : null;
    setSavingId(photoId);
    try {
      await correctPhotoBib(eventId, photoId, bibs);
      toastSuccess(`Đã sửa BIB → ${bibs.join(", ")}`);
      const res = await listPhotographerPhotos(eventId, "review", page, PAGE_SIZE);
      applyResponse(res);
      if (nextCandidate) {
        const refreshedTarget =
          res.items.find((x) => x.id === nextCandidate.id) ?? res.items[0] ?? null;
        setDetail(refreshedTarget);
      } else {
        setDetail(null);
      }
    } catch (e) {
      toastError(e, "Sửa BIB thất bại.");
    } finally {
      setSavingId(null);
    }
  };

  const executeDiscard = async (ids: string[]) => {
    if (!eventId || !ids.length) return;
    if (ids.length === 1) setSavingId(ids[0]);
    else setBatchBusy(true);
    let ok = 0;
    let fail = 0;
    try {
      for (const id of ids) {
        try {
          await discardPhoto(eventId, id, "photographer_reject");
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      if (ok) toastSuccess(`Đã loại ${ok} ảnh.`);
      if (fail) toastWarn(`${fail} ảnh loại thất bại.`);
      setConfirmDiscardIds(null);
      setDetail(null);
      await refresh(eventId, page);
    } finally {
      setSavingId(null);
      setBatchBusy(false);
    }
  };

  const onBatchSave = async () => {
    if (!eventId || !selectedIds.length) return;
    const missing = selectedIds.filter((id) => !(drafts[id] || "").trim());
    if (missing.length) {
      toastWarn(
        `${missing.length} ảnh chưa nhập BIB — bỏ chọn hoặc điền rồi lưu.`
      );
      return;
    }
    setBatchBusy(true);
    let ok = 0;
    let fail = 0;
    try {
      for (const id of selectedIds) {
        const bib = (drafts[id] || "").trim();
        try {
          await correctPhotoBib(eventId, id, bib);
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      if (ok) toastSuccess(`Đã lưu BIB ${ok} ảnh.`);
      if (fail) toastWarn(`${fail} ảnh lưu thất bại.`);
      setDetail(null);
      await refresh(eventId, page);
    } finally {
      setBatchBusy(false);
    }
  };

  const rowBusy = !!savingId || batchBusy;

  return (
    <RouteTab tab="corrections">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={Pencil}
          title="Sửa BIB"
          description="Ảnh needs_review / runner_reported — phóng to để đọc BIB, sửa hàng loạt hoặc loại ảnh không đạt."
        />

        <AssignmentBanner
          assignment={assignment}
          loading={loading}
          error={error}
          onRefresh={() => {
            void reload();
            if (eventId) void refresh(eventId, page);
          }}
        />

        <section
          aria-label="Hàng chờ sửa BIB"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-foreground">
              Hàng chờ sửa{" "}
              <span className="ml-1 font-semibold tabular-nums text-muted-foreground">
                ({total.toLocaleString("vi-VN")})
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {loadingList ? (
                <Loader2 className="size-4 animate-spin text-cyan-600 dark:text-cyan-400" />
              ) : null}
              {items.length > 0 ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={rowBusy}
                    onClick={toggleAllPage}
                    className="min-h-9"
                  >
                    {allPageSelected ? (
                      <CheckSquare className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <Square className="size-3.5" />
                    )}
                    {allPageSelected ? "Bỏ chọn trang" : "Chọn trang này"}
                  </Button>
                  {selectedIds.length > 0 ? (
                    <>
                      <Badge variant="cyan">Đã chọn {selectedIds.length}</Badge>
                      <Button
                        type="button"
                        size="sm"
                        disabled={rowBusy}
                        onClick={() => void onBatchSave()}
                        className="min-h-9 bg-cyan-600 text-white hover:bg-cyan-500"
                      >
                        {batchBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : null}
                        Lưu BIB đã chọn
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={rowBusy}
                        onClick={() => setConfirmDiscardIds(selectedIds)}
                        className="min-h-9 border-destructive/40 text-destructive hover:bg-destructive/10"
                      >
                        <Ban className="size-3.5" />
                        Loại đã chọn
                      </Button>
                    </>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>

          {!items.length ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/30 py-10 text-center text-sm text-muted-foreground">
              Không có ảnh cần review.
            </p>
          ) : (
            <>
              <ul className="space-y-3">
                {items.map((p) => (
                  <li
                    key={p.id}
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-xl border p-3 transition-colors",
                      selected[p.id]
                        ? "border-cyan-500/50 bg-cyan-500/10"
                        : "border-border bg-muted/25"
                    )}
                  >
                    <label className="flex shrink-0 cursor-pointer items-center self-start pt-1">
                      <input
                        type="checkbox"
                        checked={!!selected[p.id]}
                        disabled={rowBusy}
                        onChange={() => toggleOne(p.id)}
                        className="size-4 rounded border-input accent-cyan-600"
                        aria-label={`Chọn ảnh ${p.id.slice(0, 8)}`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setDetail(p)}
                      className="size-16 shrink-0 overflow-hidden rounded-xl border border-border bg-muted ring-offset-background transition hover:ring-2 hover:ring-cyan-500/60"
                      title="Xem chi tiết & zoom ảnh"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaOpenUrl(p.url)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PhotoStatusBadge status={p.status} />
                        {p.zone ? (
                          <span className="text-xs text-muted-foreground">
                            {p.zone}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-foreground">
                        OCR:{" "}
                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                          {allBibs(p)}
                        </span>
                        {p.tags?.[0] ? (
                          <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                            {formatConfidence(p.tags[0].confidence)}
                          </span>
                        ) : null}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Input
                          value={drafts[p.id] ?? ""}
                          onChange={(e) =>
                            setDrafts((d) => ({
                              ...d,
                              [p.id]: e.target.value,
                            }))
                          }
                          placeholder="A0020 hoặc A0020, A0025"
                          aria-label={`BIB ảnh ${p.id.slice(0, 8)}`}
                          disabled={rowBusy}
                          className="h-9 w-44 font-mono text-sm"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={rowBusy}
                          onClick={() => void onSave(p.id)}
                          className="min-h-9 bg-cyan-600 text-white hover:bg-cyan-500"
                        >
                          {savingId === p.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : null}
                          Lưu BIB
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={rowBusy}
                          onClick={() => setDetail(p)}
                          className="min-h-9"
                        >
                          <Eye className="size-3.5" />
                          Chi tiết
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={rowBusy}
                          onClick={() => setConfirmDiscardIds([p.id])}
                          className="min-h-9 border-destructive/40 text-destructive hover:bg-destructive/10"
                        >
                          <Ban className="size-3.5" />
                          Loại
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <PhotoPager
                page={page}
                total={total}
                disabled={loadingList || rowBusy}
                onChange={setPage}
              />
            </>
          )}
        </section>
      </div>

      {/* Detail + Zoom Review Modal (Radix Dialog) */}
      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open && !rowBusy) setDetail(null);
        }}
      >
        <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
          {detail ? (
            <>
              <DialogHeader className="border-b border-border px-5 py-3.5 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                      Chi tiết review
                      {detailIdx >= 0
                        ? ` · Ảnh ${detailIdx + 1}/${items.length}`
                        : ""}
                    </p>
                    <DialogTitle className="flex flex-wrap items-center gap-2 text-base font-extrabold">
                      <span>{statusLabel(detail.status)}</span>
                      {detail.zone ? (
                        <span className="text-sm font-normal text-muted-foreground">
                          · {detail.zone}
                        </span>
                      ) : null}
                    </DialogTitle>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={rowBusy || detailIdx <= 0}
                      onClick={() => stepDetail(-1)}
                      title="Ảnh trước (← / Alt+←)"
                      className="h-8 px-2.5"
                    >
                      <ChevronLeft className="size-4" />
                      Trước
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={rowBusy || detailIdx < 0 || detailIdx >= items.length - 1}
                      onClick={() => stepDetail(1)}
                      title="Ảnh tiếp (→ / Alt+→)"
                      className="h-8 px-2.5"
                    >
                      Tiếp
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
                <DialogDescription className="text-xs text-muted-foreground">
                  Zoom ảnh để đọc BIB · Enter lưu &amp; qua ảnh kế · Alt+←/→ chuyển ảnh · Shift+Del loại ảnh.
                </DialogDescription>
              </DialogHeader>

              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.45fr_1fr]">
                <div className="min-h-[260px] bg-zinc-950 p-2 lg:min-h-[460px]">
                  <ZoomablePhoto url={detail.url} />
                </div>

                <div className="flex min-h-0 flex-col overflow-y-auto border-t border-border p-4 lg:border-l lg:border-t-0">
                  <h3 className="text-sm font-extrabold text-foreground">
                    BIB detect (OCR)
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Zoom ảnh bên trái để tự đọc BIB. Bấm “Dùng BIB này” nếu đúng.
                  </p>
                  {!(detail.tags || []).length ? (
                    <p className="mt-3 text-sm text-muted-foreground">
                      Không có tag OCR.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {[...(detail.tags || [])]
                        .sort((a, b) => b.confidence - a.confidence)
                        .map((t: PhotoTagDto, i) => (
                          <li
                            key={`${t.bib}-${i}`}
                            className="rounded-xl border border-border bg-muted/40 px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-base font-bold text-cyan-600 dark:text-cyan-400">
                                {t.bib}
                              </span>
                              <span
                                className={cn(
                                  "text-xs font-bold tabular-nums",
                                  t.confidence >= 0.85
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : t.confidence >= 0.5
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-rose-600 dark:text-rose-400"
                                )}
                              >
                                {formatConfidence(t.confidence)}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>source: {t.source}</span>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-0.5 font-semibold text-foreground hover:text-cyan-600 dark:hover:text-cyan-400"
                                  onClick={() =>
                                    setDrafts((d) => {
                                      const cur = parseBibDraft(d[detail.id] || "");
                                      if (!cur.includes(t.bib.toUpperCase())) {
                                        cur.push(t.bib.toUpperCase());
                                      }
                                      return { ...d, [detail.id]: cur.join(", ") };
                                    })
                                  }
                                >
                                  <Plus className="size-3" />
                                  Thêm
                                </button>
                                <button
                                  type="button"
                                  className="font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                                  onClick={() =>
                                    setDrafts((d) => ({
                                      ...d,
                                      [detail.id]: t.bib,
                                    }))
                                  }
                                >
                                  Dùng BIB này
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                    </ul>
                  )}

                  <label className="mt-5 block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    BIB xác nhận (nhiều BIB cách nhau dấu phẩy)
                  </label>
                  <Input
                    value={drafts[detail.id] ?? ""}
                    onChange={(e) =>
                      setDrafts((d) => ({ ...d, [detail.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void onSave(detail.id, true);
                      }
                    }}
                    placeholder="A0020 hoặc A0020, A0025"
                    disabled={rowBusy}
                    className="mt-1.5 font-mono text-sm"
                  />

                  <div className="mt-auto flex flex-wrap gap-2 pt-5">
                    <Button
                      type="button"
                      disabled={rowBusy}
                      onClick={() => void onSave(detail.id, detailIdx < items.length - 1)}
                      className="min-h-11 flex-1 bg-cyan-600 text-white hover:bg-cyan-500"
                    >
                      {savingId === detail.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      {detailIdx >= 0 && detailIdx < items.length - 1
                        ? "Lưu & ảnh tiếp"
                        : "Lưu BIB"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={rowBusy}
                      onClick={() => setConfirmDiscardIds([detail.id])}
                      className="min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10"
                    >
                      <Ban className="size-4" />
                      Loại ảnh
                    </Button>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Confirm Discard Dialog */}
      <Dialog
        open={Boolean(confirmDiscardIds)}
        onOpenChange={(open) => {
          if (!open && !rowBusy) setConfirmDiscardIds(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận loại ảnh</DialogTitle>
            <DialogDescription>
              Loại {confirmDiscardIds?.length ?? 0} ảnh đã chọn? Ảnh sẽ chuyển sang
              trạng thái <span className="font-semibold">Loại (discarded)</span> và
              không hiển thị khi VĐV tìm kiếm.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={rowBusy}
              onClick={() => setConfirmDiscardIds(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={rowBusy}
              onClick={() =>
                confirmDiscardIds && void executeDiscard(confirmDiscardIds)
              }
            >
              {rowBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              Xác nhận loại
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RouteTab>
  );
}
