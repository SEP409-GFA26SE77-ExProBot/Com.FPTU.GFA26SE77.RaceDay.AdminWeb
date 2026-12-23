"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ImagePlus, Loader2, MapPin, Upload } from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import {
  PhotographerPageHeader,
  PhotoStatusBadge,
} from "@/components/photographer/PhotographerChrome";
import { PhotoPager, PAGE_SIZE } from "@/components/photographer/PhotoPager";
import { Button } from "@/components/ui/button";
import { usePhotographerEvent } from "@/hooks/usePhotographerEvent";
import { usePhotographerJob } from "@/context/PhotographerJobContext";
import {
  bulkUploadPhotos,
  listPhotographerPhotos,
  primaryBib,
  type PhotoListItemDto,
} from "@/api/photo";
import { mediaOpenUrl } from "@/lib/media-url";
import { toastError, toastInfo, toastSuccess, toastWarn } from "@/lib/toast";
import { setNavBlocker } from "@/lib/nav-guard";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp";
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;
const MAX_BYTES = 25 * 1024 * 1024;

function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime) return ALLOWED_MIME.has(mime);
  return ALLOWED_EXT.test(file.name);
}

export default function PhotographerUploadPage() {
  const {
    assignments,
    assignment,
    stations,
    eventId,
    setSelectedEventId,
    loading,
    error,
    reload,
  } = usePhotographerEvent();
  const { updateUploadProgress, clearUploadJob } = usePhotographerJob();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadStartedAt = useRef<number>(0);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string>("");
  const [items, setItems] = useState<PhotoListItemDto[]>([]);

  useEffect(() => {
    if (stations.length > 0) {
      setSelectedZone((prev) =>
        prev && stations.some((s) => s.stationLabel === prev)
          ? prev
          : stations[0].stationLabel
      );
    } else {
      setSelectedZone("");
    }
  }, [eventId, stations]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);

  const loadList = useCallback(async (eid: string, p: number) => {
    if (!eid) {
      setItems([]);
      setTotal(0);
      return;
    }
    setLoadingList(true);
    try {
      const res = await listPhotographerPhotos(eid, "pending", p, PAGE_SIZE);
      setItems(res.items);
      setTotal(res.total);
      setPage(res.page);
    } catch (e) {
      toastError(e, "Không tải danh sách pending.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    listPhotographerPhotos(eventId, "pending", page, PAGE_SIZE)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotal(res.total);
        setPage(res.page);
      })
      .catch((e) => {
        if (!cancelled) toastError(e, "Không tải danh sách pending.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, page]);

  useEffect(() => {
    setNavBlocker(() =>
      busy
        ? "Đang upload ảnh — đợi xong rồi mới chuyển mục (ra giữa chừng dễ fail)."
        : null
    );
    return () => setNavBlocker(null);
  }, [busy]);

  useEffect(() => {
    if (!busy) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [busy]);

  const uploadFiles = async (files: FileList | File[]) => {
    if (!eventId) {
      toastError("Chưa có giải được phân công.");
      return;
    }
    if (busy) {
      toastWarn("Đang upload — vui lòng đợi xong trước khi chuyển mục.");
      return;
    }
    const list = Array.from(files).filter((f) => f.size > 0);
    if (!list.length) return;

    const unsupported = list.filter((f) => !isSupportedImageFile(f));
    if (unsupported.length) {
      toastWarn(
        `${unsupported.length} file sai định dạng (chỉ nhận JPG/PNG/WebP — ảnh HEIC/RAW cần chuyển sang JPG trước): ${unsupported
          .slice(0, 3)
          .map((f) => f.name)
          .join(", ")}${unsupported.length > 3 ? "…" : ""}`
      );
    }
    const formatOk = list.filter(isSupportedImageFile);
    const tooBig = formatOk.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) {
      toastWarn(`${tooBig.length} file vượt 25MB — bỏ qua các file đó.`);
    }
    const ok = formatOk.filter((f) => f.size <= MAX_BYTES);
    if (!ok.length) return;

    setBusy(true);
    uploadStartedAt.current = Date.now();
    updateUploadProgress({
      eventId,
      fileCount: ok.length,
      percent: 0,
      etaSeconds: null,
    });
    toastInfo(`Bắt đầu upload ${ok.length} ảnh…`);

    try {
      const res = await bulkUploadPhotos(
        eventId,
        ok,
        selectedZone.trim() || undefined,
        (pct) => {
          const elapsed = (Date.now() - uploadStartedAt.current) / 1000;
          let eta: number | null = null;
          if (pct > 3 && elapsed > 0.4) {
            eta = ((100 - pct) / pct) * elapsed;
          }
          updateUploadProgress({
            eventId,
            fileCount: ok.length,
            percent: pct,
            etaSeconds: eta,
          });
        }
      );
      updateUploadProgress({
        eventId,
        fileCount: ok.length,
        percent: 100,
        etaSeconds: 0,
      });
      toastSuccess(
        `Đã nhận ${res.accepted} ảnh` +
          (res.skippedDuplicate ? ` · bỏ trùng ${res.skippedDuplicate}` : "")
      );
      if (res.failedFiles?.length) {
        toastWarn(
          `${res.failedFiles.length} ảnh tải lên lỗi: ${res.failedFiles
            .slice(0, 3)
            .map((f) => f.name)
            .join(", ")}${res.failedFiles.length > 3 ? "…" : ""}`
        );
      }
      setPage(1);
      await loadList(eventId, 1);
    } catch (e) {
      toastError(e, "Upload thất bại. Nếu vừa chuyển trang, request đã bị hủy.");
    } finally {
      setBusy(false);
      clearUploadJob();
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <RouteTab tab="upload">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={Upload}
          title="Tải ảnh lên"
          description="Bulk upload vào giải được Organizer phân công. Ảnh vào hàng pending rồi chạy nhận diện BIB."
          actions={
            total > 0 ? (
              <Button
                asChild
                className="min-h-11 bg-cyan-600 text-white hover:bg-cyan-500"
              >
                <Link href="/photographer/ocr?tab=pending">
                  Sang nhận diện BIB ({total})
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            ) : null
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
            if (eventId) void loadList(eventId, page);
          }}
        />

        <section
          aria-label="Khu vực chọn và tải ảnh"
          className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-cyan-600 dark:text-cyan-400" />
              <span className="font-bold text-foreground">
                Vị trí chụp / Checkpoint gắn cho lô ảnh này:
              </span>
            </div>
            {stations.length > 0 ? (
              <select
                value={selectedZone}
                disabled={busy}
                aria-label="Chọn vị trí chụp được phân công"
                onChange={(e) => setSelectedZone(e.target.value)}
                className="min-h-8 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground outline-none focus:border-cyan-500"
              >
                {stations.map((st, idx) => (
                  <option
                    key={`${st.stationId}-${st.stationLabel}-${idx}`}
                    value={st.stationLabel}
                  >
                    {st.stationLabel}
                  </option>
                ))}
                <option value="">Không gắn vị trí cụ thể</option>
              </select>
            ) : (
              <input
                type="text"
                value={selectedZone}
                disabled={busy}
                onChange={(e) => setSelectedZone(e.target.value)}
                placeholder="Tuỳ chọn: Vạch đích, KM 5, Trạm nước..."
                className="min-h-8 w-64 max-w-full rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan-500"
              />
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) {
                void uploadFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => eventId && !busy && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && eventId && !busy) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={cn(
              "cursor-pointer rounded-2xl border-2 border-dashed px-6 py-12 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
              dragOver
                ? "border-cyan-500 bg-cyan-500/10"
                : "border-cyan-500/30 bg-muted/30 hover:border-cyan-500/60 hover:bg-muted/50",
              (!eventId || busy) && "pointer-events-none opacity-60"
            )}
          >
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
              {busy ? (
                <Loader2 className="size-7 animate-spin" />
              ) : (
                <ImagePlus className="size-7" />
              )}
            </div>
            <p className="text-base font-bold text-foreground">
              {busy ? "Đang tải lên…" : "Kéo thả ảnh hoặc bấm để chọn"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              JPG / PNG / WEBP · tối đa 25MB/file · ≤500 ảnh/lần (chia lô tự động
              &amp; lọc trùng SHA-256)
            </p>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void uploadFiles(e.target.files);
              }}
            />
          </div>
        </section>

        <section
          aria-label="Danh sách ảnh vừa tải lên"
          className="rounded-2xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-foreground">
              Hàng chờ OCR{" "}
              <span className="ml-1 font-semibold tabular-nums text-muted-foreground">
                ({total.toLocaleString("vi-VN")})
              </span>
            </h2>
            {loadingList ? (
              <Loader2 className="size-4 animate-spin text-cyan-600 dark:text-cyan-400" />
            ) : null}
          </div>

          {!items.length ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-8 text-center text-sm text-muted-foreground">
              Chưa có ảnh pending. Kéo thả hoặc chọn ảnh để bắt đầu.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {items.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <a
                      href={mediaOpenUrl(p.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-muted"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaOpenUrl(p.url)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </a>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        #{p.id.slice(0, 8)}
                        {p.zone ? ` · ${p.zone}` : ""}
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        BIB: {primaryBib(p)}
                      </p>
                    </div>
                    <PhotoStatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
              <PhotoPager
                page={page}
                total={total}
                disabled={loadingList}
                onChange={setPage}
              />
            </>
          )}
        </section>
      </div>
    </RouteTab>
  );
}
