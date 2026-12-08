"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Eye, Inbox, Loader2, Pencil } from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import { PhotographerPageHeader } from "@/components/photographer/PhotographerChrome";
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
  approveDispute,
  getPhotographerPhotoDetail,
  isRemovalRequest,
  listOpenEventDisputes,
  primaryBib,
  rejectDispute,
  statusLabel,
  type PhotoDetailDto,
  type PhotoDisputeDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastSuccess } from "@/lib/toast";

type DisputeRow = PhotoDisputeDto & {
  photo?: PhotoDetailDto | null;
  photoLoading?: boolean;
};

export default function PhotographerRequestsPage() {
  const { assignment, eventId, loading, error, reload } = usePhotographerEvent();
  const [items, setItems] = useState<DisputeRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [rejectDraft, setRejectDraft] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<DisputeRow | null>(null);

  const loadDisputesWithThumbs = useCallback(async (eid: string) => {
    const disputes = await listOpenEventDisputes(eid);
    const rows: DisputeRow[] = disputes.map((d) => ({
      ...d,
      photo: null,
      photoLoading: true,
    }));
    setItems(rows);

    void Promise.all(
      disputes.map(async (d) => {
        try {
          const photo = await getPhotographerPhotoDetail(eid, d.photoId);
          setItems((prev) =>
            prev.map((row) =>
              row.id === d.id ? { ...row, photo, photoLoading: false } : row
            )
          );
        } catch {
          setItems((prev) =>
            prev.map((row) =>
              row.id === d.id
                ? { ...row, photo: null, photoLoading: false }
                : row
            )
          );
        }
      })
    );
  }, []);

  const refresh = useCallback(
    async (eid: string) => {
      if (!eid) {
        setItems([]);
        return;
      }
      setLoadingList(true);
      try {
        await loadDisputesWithThumbs(eid);
      } catch (e) {
        toastError(e, "Không tải khiếu nại.");
        setItems([]);
      } finally {
        setLoadingList(false);
      }
    },
    [loadDisputesWithThumbs]
  );

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    listOpenEventDisputes(eventId)
      .then((disputes) => {
        if (cancelled) return;
        const rows: DisputeRow[] = disputes.map((d) => ({
          ...d,
          photo: null,
          photoLoading: true,
        }));
        setItems(rows);

        void Promise.all(
          disputes.map(async (d) => {
            try {
              const photo = await getPhotographerPhotoDetail(eventId, d.photoId);
              if (cancelled) return;
              setItems((prev) =>
                prev.map((row) =>
                  row.id === d.id ? { ...row, photo, photoLoading: false } : row
                )
              );
            } catch {
              if (cancelled) return;
              setItems((prev) =>
                prev.map((row) =>
                  row.id === d.id
                    ? { ...row, photo: null, photoLoading: false }
                    : row
                )
              );
            }
          })
        );
      })
      .catch((e) => {
        if (!cancelled) {
          toastError(e, "Không tải khiếu nại.");
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const onApprove = async (id: string) => {
    if (!eventId) return;
    const removal = items.some((d) => d.id === id && isRemovalRequest(d));
    setActingId(id);
    try {
      await approveDispute(eventId, id);
      toastSuccess(
        removal
          ? "Đã gỡ ảnh khỏi thư viện công khai."
          : "Đã duyệt — ảnh vào hàng Sửa BIB."
      );
      setPreview((cur) => (cur?.id === id ? null : cur));
      await refresh(eventId);
    } catch (e) {
      toastError(e, "Duyệt thất bại.");
    } finally {
      setActingId(null);
    }
  };

  const onReject = async (id: string) => {
    if (!eventId) return;
    const reason = (rejectDraft[id] || "").trim();
    if (reason.length < 4) {
      toastError("Nhập lý do từ chối (ít nhất 4 ký tự).");
      return;
    }
    setActingId(id);
    try {
      await rejectDispute(eventId, id, reason);
      toastSuccess("Đã từ chối khiếu nại.");
      setPreview((cur) => (cur?.id === id ? null : cur));
      await refresh(eventId);
    } catch (e) {
      toastError(e, "Từ chối thất bại.");
    } finally {
      setActingId(null);
    }
  };

  const previewPhoto = preview?.photo;
  const previewThumb = previewPhoto?.url ? mediaOpenUrl(previewPhoto.url) : "";
  const previewBib = previewPhoto ? primaryBib(previewPhoto) : "—";
  const previewBusy = preview ? actingId === preview.id : false;

  return (
    <RouteTab tab="requests">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={Inbox}
          title="Khiếu nại ảnh"
          description="Runner báo sai BIB hoặc yêu cầu gỡ ảnh — phóng to kiểm tra, duyệt để đưa vào hàng sửa / gỡ ảnh, hoặc từ chối kèm lý do."
          actions={
            <Button asChild variant="outline" className="min-h-10">
              <Link href="/photographer/corrections">
                <Pencil className="size-4 text-cyan-600 dark:text-cyan-400" />
                Hàng sửa BIB
              </Link>
            </Button>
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

        <section
          aria-label="Danh sách khiếu nại ảnh đang mở"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-foreground">
              Đang mở{" "}
              <span className="ml-1 font-semibold tabular-nums text-muted-foreground">
                ({items.length})
              </span>
            </h2>
            {loadingList ? (
              <Loader2 className="size-4 animate-spin text-cyan-600 dark:text-cyan-400" />
            ) : null}
          </div>

          {!items.length && !loadingList ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/30 py-10 text-center text-sm text-muted-foreground">
              Không có khiếu nại nào đang mở.
            </p>
          ) : (
            <ul className="space-y-3">
              {items.map((d) => {
                const bib = d.photo ? primaryBib(d.photo) : "—";
                const thumb = d.photo?.url ? mediaOpenUrl(d.photo.url) : "";
                return (
                  <li
                    key={d.id}
                    className="rounded-xl border border-border bg-muted/25 p-3 sm:p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <button
                        type="button"
                        onClick={() => setPreview(d)}
                        className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-border bg-muted sm:h-24 sm:w-32"
                        title="Xem ảnh chi tiết"
                      >
                        {d.photoLoading ? (
                          <span className="flex h-full items-center justify-center">
                            <Loader2 className="size-5 animate-spin text-cyan-600 dark:text-cyan-400" />
                          </span>
                        ) : thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            Không tải được ảnh
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  isRemovalRequest(d) ? "pending" : "cyan"
                                }
                              >
                                {isRemovalRequest(d)
                                  ? "Yêu cầu gỡ ảnh"
                                  : "Báo sai BIB"}
                              </Badge>
                              <span className="text-xs font-semibold text-muted-foreground">
                                BIB gắn:{" "}
                                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                  {bib}
                                </span>
                                {d.photo?.status
                                  ? ` · ${statusLabel(d.photo.status)}`
                                  : ""}
                                {d.photo?.zone ? ` · ${d.photo.zone}` : ""}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-foreground">
                              {d.reason || "—"}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                              #{d.id.slice(0, 8)} ·{" "}
                              {d.createdAtUtc
                                ? new Date(d.createdAtUtc).toLocaleString("vi-VN")
                                : "—"}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setPreview(d)}
                              className="min-h-9"
                            >
                              <Eye className="size-3.5" />
                              Xem
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={actingId === d.id}
                              onClick={() => void onApprove(d.id)}
                              className="min-h-9 bg-emerald-600 text-white hover:bg-emerald-500"
                            >
                              {actingId === d.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Check className="size-3.5" />
                              )}
                              {isRemovalRequest(d) ? "Duyệt gỡ ảnh" : "Duyệt"}
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            value={rejectDraft[d.id] || ""}
                            onChange={(e) =>
                              setRejectDraft((prev) => ({
                                ...prev,
                                [d.id]: e.target.value,
                              }))
                            }
                            placeholder="Lý do từ chối (bắt buộc tối thiểu 4 ký tự)…"
                            aria-label={`Lý do từ chối khiếu nại ${d.id.slice(0, 8)}`}
                            className="h-9 min-w-[200px] flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={actingId === d.id}
                            onClick={() => void onReject(d.id)}
                            className="min-h-9 border-destructive/40 text-destructive hover:bg-destructive/10"
                          >
                            Từ chối
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <Dialog
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open && !previewBusy) setPreview(null);
        }}
      >
        <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
          {preview ? (
            <>
              <DialogHeader className="border-b border-border px-5 py-3.5 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  {isRemovalRequest(preview) ? "Yêu cầu gỡ ảnh" : "Khiếu nại ảnh"}
                </p>
                <DialogTitle className="text-base font-extrabold">
                  BIB {previewBib}
                  {previewPhoto?.status
                    ? ` · ${statusLabel(previewPhoto.status)}`
                    : ""}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {isRemovalRequest(preview)
                    ? "Duyệt → ảnh bị ẩn hoàn toàn khỏi tìm kiếm công khai. Từ chối → ảnh hiển thị lại, runner nhận lý do."
                    : "Duyệt → ảnh vào hàng Sửa BIB. Từ chối → runner nhận lý do. Zoom ảnh để kiểm tra trước khi quyết."}
                </DialogDescription>
              </DialogHeader>

              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.45fr_1fr]">
                <div className="min-h-[260px] bg-zinc-950 p-2 lg:min-h-[460px]">
                  {previewThumb ? (
                    <ZoomablePhoto url={previewPhoto!.url} alt="Ảnh khiếu nại" />
                  ) : (
                    <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-muted-foreground">
                      {preview.photoLoading ? (
                        <Loader2 className="size-6 animate-spin text-cyan-500" />
                      ) : (
                        "Không tải được ảnh"
                      )}
                    </div>
                  )}
                </div>

                <div className="flex min-h-0 flex-col overflow-y-auto border-t border-border p-4 lg:border-l lg:border-t-0">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Lý do runner
                    </p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {preview.reason || "—"}
                    </p>
                  </div>

                  {previewPhoto?.zone ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Zone: {previewPhoto.zone}
                    </p>
                  ) : null}

                  <label className="mt-5 block space-y-1.5 text-sm">
                    <span className="font-bold text-foreground">
                      Lý do từ chối (nếu từ chối)
                    </span>
                    <textarea
                      value={rejectDraft[preview.id] || ""}
                      onChange={(e) =>
                        setRejectDraft((prev) => ({
                          ...prev,
                          [preview.id]: e.target.value,
                        }))
                      }
                      disabled={previewBusy}
                      rows={3}
                      placeholder="vd. Đúng người / đúng BIB trên ảnh…"
                      className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                    />
                  </label>

                  <div className="mt-auto flex flex-wrap gap-2 pt-5">
                    <Button
                      type="button"
                      disabled={previewBusy}
                      onClick={() => void onApprove(preview.id)}
                      className="min-h-11 flex-1 bg-emerald-600 text-white hover:bg-emerald-500"
                    >
                      {previewBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      {isRemovalRequest(preview)
                        ? "Duyệt → gỡ ảnh"
                        : "Duyệt → sửa BIB"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={previewBusy}
                      onClick={() => void onReject(preview.id)}
                      className="min-h-11 flex-1 border-destructive/40 text-destructive hover:bg-destructive/10"
                    >
                      Từ chối
                    </Button>
                  </div>

                  <Link
                    href="/photographer/corrections"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                  >
                    <Pencil className="size-3.5" />
                    Mở hàng sửa BIB
                  </Link>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </RouteTab>
  );
}
