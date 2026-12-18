"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Scanner } from "@yudiel/react-qr-scanner";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
  MapPin,
  PackageCheck,
  QrCode,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import ManualRecordPanel from "./ManualRecordPanel";
import CheckInGroupDialog, { CheckInTicketType } from "./CheckInGroupDialog";
import {
  CheckInError,
  KIT_OUTSIDE_WINDOW,
  checkInRegistration,
  previewCheckIn,
  type CheckInPreview,
  confirmKitCollected,
  type KitHandover,
  getKitPickup,
  listEventCheckIns,
  type CheckInListItem,
  type CheckInRequest,
  type CheckInResult,
  type KitPickupInfo,
} from "@/api/check-in";
import {
  cacheCheckInList,
  isProbablyOffline,
  mergeListWithPending,
  offlineCheckIn,
  previewOfflineCheckIn,
  readCachedCheckInList,
  readQueue,
  removePending,
} from "@/lib/check-in-offline";
import { getApiErrorMessage } from "@/lib/error";
import { useStaffEvent } from "@/context/StaffEventContext";

type CheckInPayload = Pick<CheckInRequest, "bib" | "qrPayload" | "idNumber" | "outsideWindowReason">;

/** Lý do mặc định khi đồng bộ lượt quét offline rơi ngoài giờ nhận kit. */
const OFFLINE_REASON = "Phát kit lúc mất mạng, đồng bộ sau";

/** "yyyy-MM-ddTHH:mm" → "HH:mm dd/MM". */
function formatKitTime(local: string | null) {
  if (!local) return "";
  const [date, time] = local.split("T");
  const [, m, d] = (date ?? "").split("-");
  return `${time ?? ""} ${d}/${m}`;
}

function shirtLine(r: CheckInResult) {
  const parts = [r.shirtType, r.shirtSize ? `size ${r.shirtSize}` : null, r.shirtColor].filter(Boolean);
  return parts.length ? `Áo ${parts.join(" · ")}` : null;
}

function formatDt(iso: string) {
  try {
    return new Date(iso).toLocaleString("vi-VN");
  } catch {
    return iso;
  }
}

export default function CheckInScanner({ roleLabel }: { roleLabel: "Race-staff" }) {
  const {
    selected: assignment,
    eventId,
    loading,
    error: assignmentError,
    reload: reloadAssignments,
  } = useStaffEvent();
  /** registrationId đang gửi «Xác nhận đã nhận kit». */
  const [kitBusy, setKitBusy] = useState<string | null>(null);
  const [kit, setKit] = useState<KitPickupInfo | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  /** Lượt quét bị chặn vì ngoài giờ nhận kit: chờ staff nhập lý do rồi gửi lại. */
  const [outside, setOutside] = useState<{ payload: CheckInPayload; message: string } | null>(null);
  const [outsideReason, setOutsideReason] = useState("");
  const [rightTab, setRightTab] = useState<"list" | "record">("list");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<CheckInResult | null>(null);
  const [list, setList] = useState<CheckInListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | "in" | "out" | "nokit">("all");
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const cooldownRef = useRef(false);
  const requestBusyRef = useRef(false);
  const pendingRef = useRef(false);
  const previewPanelRef = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState<{ data: CheckInPreview; payload: CheckInPayload } | null>(null);

  const cancelPreview = () => {
    setPreview(null);
    pendingRef.current = false;
    cooldownRef.current = false;
    setOutside(null);
    setOutsideReason("");
  };

  useEffect(() => {
    if (preview) previewPanelRef.current?.focus();
  }, [preview]);

  // Đổi giải trên thanh chọn giải → bỏ kết quả/lượt quét đang dở của giải cũ.
  const [shownEventId, setShownEventId] = useState(eventId);
  if (shownEventId !== eventId) {
    setShownEventId(eventId);
    setSelectedGroupId(null);
    setPreview(null);
    setLast(null);
    setOutside(null);
    setOutsideReason("");
    setError(null);
    setKit(null);
    setList([]);
    setPendingCount(0);
  }

  useEffect(() => {
    pendingRef.current = false;
    cooldownRef.current = false;
  }, [eventId]);

  const refreshPending = useCallback((eid: string) => {
    setPendingCount(eid ? readQueue(eid).length : 0);
  }, []);

  const applyList = useCallback(
    (eid: string, rows: CheckInListItem[]) => {
      const merged = mergeListWithPending(rows, eid);
      setList(merged);
      refreshPending(eid);
    },
    [refreshPending]
  );

  const loadList = useCallback(
    async (eid: string) => {
      if (!eid) {
        setList([]);
        return;
      }
      setLoadingList(true);
      try {
        const rows = await listEventCheckIns(eid);
        cacheCheckInList(eid, rows);
        applyList(eid, rows);
      } catch (e) {
        const cached = readCachedCheckInList(eid);
        if (cached.length && isProbablyOffline(e)) {
          applyList(eid, cached);
        } else if (cached.length) {
          applyList(eid, cached);
          setError(getApiErrorMessage(e, "Không tải được danh sách check-in."));
        } else {
          setList([]);
          setError(getApiErrorMessage(e, "Không tải được danh sách check-in."));
        }
      } finally {
        setLoadingList(false);
      }
    },
    [applyList]
  );

  const flushQueue = useCallback(
    async (eid: string) => {
      const q = readQueue(eid);
      if (!q.length || !navigator.onLine) return;
      setSyncing(true);
      try {
        for (const p of [...q].reverse()) {
          try {
            const body = { eventId: eid, bib: p.bib, capturedAtUtc: p.createdAtUtc };
            try {
              await checkInRegistration(body);
            } catch (e) {
              // Lượt quét lúc mất mạng không kiểm được giờ nhận kit: gửi lại kèm lý do mặc định.
              if (!(e instanceof CheckInError && e.code === KIT_OUTSIDE_WINDOW)) throw e;
              await checkInRegistration({ ...body, outsideWindowReason: OFFLINE_REASON });
            }
            removePending(eid, p.id);
          } catch (e) {
            if (isProbablyOffline(e)) break;
            // đã check-in trên server / lỗi nghiệp vụ → bỏ khỏi queue
            removePending(eid, p.id);
          }
        }
        await loadList(eid);
      } finally {
        setSyncing(false);
        refreshPending(eid);
      }
    },
    [loadList, refreshPending]
  );

  useEffect(() => {
    if (eventId) void loadList(eventId);
  }, [eventId, loadList]);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    getKitPickup(eventId)
      .then((info) => {
        if (!cancelled) setKit(info);
      })
      .catch(() => {
        /* Chỉ để hiển thị giờ nhận kit; check-in vẫn chạy được. */
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    const syncOnline = () => {
      const on = typeof navigator !== "undefined" ? navigator.onLine : true;
      setOnline(on);
      if (on && eventId) void flushQueue(eventId);
    };
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, [eventId, flushQueue]);

  const submit = useCallback(
    async (payload: CheckInPayload, verified = false) => {
      if (!eventId.trim()) {
        setError("Chưa có giải được phân công.");
        return;
      }
      if (loading || requestBusyRef.current || busy || (!verified && (cooldownRef.current || pendingRef.current))) return;
      if (verified && (!preview || preview.data.checkedIn || preview.data.eventId !== eventId)) return;
      if (payload.idNumber && !navigator.onLine) {
        // Máy không lưu CCCD của VĐV → không tra offline được.
        setError("Check-in bằng CCCD cần kết nối mạng. Khi mất mạng, hãy quét QR.");
        return;
      }
      cooldownRef.current = true;
      requestBusyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        if (!verified) {
          const request = { eventId: eventId.trim(), ...payload };
          let data: CheckInPreview;
          try {
            data = navigator.onLine
              ? await previewCheckIn(request)
              : previewOfflineCheckIn(request);
          } catch (e) {
            if (!isProbablyOffline(e)) throw e;
            if (payload.idNumber) throw new Error("Tra cứu CCCD cần kết nối mạng.");
            data = previewOfflineCheckIn(request);
            setOnline(false);
          }
          setLast(null);
          setPreview({ data, payload });
          pendingRef.current = true;
          return;
        }
        if (preview?.data.requiresTicketClaim && !navigator.onLine) throw new Error("Vé nhận qua email cần kết nối mạng để check-in.");
        if (!navigator.onLine) {
          const result = offlineCheckIn({
            eventId: eventId.trim(),
            bib: payload.bib,
            qrPayload: payload.qrPayload,
          });
          setLast(result);
          setPreview(null);
          pendingRef.current = false;
          applyList(eventId, readCachedCheckInList(eventId));
          return;
        }

        try {
          const result = await checkInRegistration({
            eventId: eventId.trim(),
            bib: payload.bib,
            qrPayload: payload.qrPayload,
            idNumber: payload.idNumber,
            outsideWindowReason: payload.outsideWindowReason,
            confirmPresence: preview?.data.requiresTicketClaim === true,
          });
          setLast(result);
          setPreview(null);
          pendingRef.current = false;
          setOutside(null);
          setOutsideReason("");
          await loadList(eventId);
        } catch (e) {
          if (e instanceof CheckInError && e.code === KIT_OUTSIDE_WINDOW) {
            setLast(null);
            setOutside({ payload, message: e.message });
            return;
          }
          if ((preview?.data.requiresTicketClaim || payload.idNumber) && isProbablyOffline(e)) {
            setOnline(false);
            throw new Error("Vé này cần kết nối mạng để check-in.");
          }
          if (isProbablyOffline(e)) {
            const result = offlineCheckIn({
              eventId: eventId.trim(),
              bib: payload.bib,
              qrPayload: payload.qrPayload,
            });
            setLast(result);
            setPreview(null);
            pendingRef.current = false;
            applyList(eventId, readCachedCheckInList(eventId));
            setOnline(false);
            return;
          }
          throw e;
        }
      } catch (e) {
        setLast(null);
        setError(
          e instanceof Error
            ? e.message
            : getApiErrorMessage(e, "Check-in thất bại.")
        );
      } finally {
        requestBusyRef.current = false;
        setBusy(false);
        window.setTimeout(() => {
          cooldownRef.current = false;
        }, 1600);
      }
    },
    [eventId, loading, busy, loadList, applyList, preview]
  );

  const onScan = useCallback(
    (detected: { rawValue?: string }[]) => {
      if (selectedGroupId) return;
      const raw = detected?.[0]?.rawValue?.trim();
      if (!raw) return;
      if (raw === "[object Object]") {
        setError(
          "QR vé lỗi. VĐV mở lại vé trong «Đăng ký của tôi», hoặc tra CCCD ở tab «Ghi thủ công»."
        );
        return;
      }
      void submit({ qrPayload: raw });
    },
    [submit, selectedGroupId]
  );

  /** Bước 2 sau check-in: staff xác nhận đã trao kit (ghi riêng, cần mạng). */
  const confirmKit = useCallback(
    async (registrationId: string, handover?: KitHandover) => {
      if (!eventId || kitBusy) return;
      if (!navigator.onLine) {
        setError("Xác nhận nhận kit cần kết nối mạng.");
        return;
      }
      setKitBusy(registrationId);
      setError(null);
      try {
        const res = await confirmKitCollected(eventId, registrationId, handover);
        setPreview((prev) => prev?.data.registrationId === registrationId
          ? { ...prev, data: { ...prev.data, kitCollectedAtUtc: res.kitCollectedAtUtc } } : prev);
        setLast((prev) =>
          prev && prev.registrationId === registrationId
            ? { ...prev, kitCollectedAtUtc: res.kitCollectedAtUtc }
            : prev
        );
        setList((prev) =>
          prev.map((x) =>
            x.registrationId === registrationId ? { ...x, kitCollectedAtUtc: res.kitCollectedAtUtc } : x
          )
        );
        return res;
      } catch (e) {
        setError(getApiErrorMessage(e, "Không xác nhận được nhận kit."));
      } finally {
        setKitBusy(null);
      }
    },
    [eventId, kitBusy]
  );

  const filtered = useMemo(() => {
    if (listFilter === "in") return list.filter((x) => x.checkedIn);
    if (listFilter === "out") return list.filter((x) => !x.checkedIn);
    if (listFilter === "nokit") return list.filter((x) => !x.kitCollectedAtUtc);
    return list;
  }, [list, listFilter]);

  const checkedCount = list.filter((x) => x.checkedIn).length;
  const shownError =
    error ??
    assignmentError ??
    (!loading && !assignment ? "Chưa có giải Active. Cần BTC mời → đăng nhập kích hoạt trước." : null);

  return (
    <RouteTab tab="scanner">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 lg:-mb-12 lg:h-[calc(100%+3rem)]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-orange-500">
              {roleLabel} · Check-in
            </p>
            <h1 className="mt-0.5 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
              <QrCode className="h-6 w-6 text-orange-500" />
              Quét QR &amp; nhập tay
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              if (requestBusyRef.current) return;
              reloadAssignments();
              if (eventId) void loadList(eventId);
              if (eventId && navigator.onLine) void flushQueue(eventId);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Làm mới
          </button>
        </div>

        {kit?.opensAtLocal ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
            <span>
              Giờ nhận kit: <strong className="text-slate-900">{formatKitTime(kit.opensAtLocal)} → {formatKitTime(kit.closesAtLocal)}</strong>
              {kit.isDefault ? " (mặc định)" : ""}
            </span>
            {kit.location ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden /> {kit.location}
              </span>
            ) : null}
            <span className="text-slate-500">Ngoài giờ cần nhập lý do.</span>
          </div>
        ) : null}

        {!online || pendingCount > 0 ? (
          <div
            className={`flex shrink-0 flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              !online
                ? "border-amber-200 bg-amber-50 text-amber-950"
                : "border-sky-200 bg-sky-50 text-sky-950"
            }`}
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold">
              {!online
                ? "Mất mạng — check-in lưu máy, đồng bộ khi có sóng"
                : syncing
                  ? "Đang đồng bộ check-in offline…"
                  : `${pendingCount} check-in chờ đồng bộ`}
            </span>
            {online && pendingCount > 0 && !syncing ? (
              <button
                type="button"
                onClick={() => void flushQueue(eventId)}
                className="ml-auto font-bold underline"
              >
                Đồng bộ ngay
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid min-h-0 gap-4 lg:flex-1 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]">
          <section className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            {loading ? (
              <div className="flex h-14 shrink-0 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-orange-500" /> Đang
                tải phân công…
              </div>
            ) : assignment ? (
              <div className="shrink-0 rounded-xl border border-orange-200/80 bg-orange-50/80 px-3.5 py-2.5">
                <p className="flex items-start gap-2 text-sm font-extrabold text-slate-900">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                  <span>
                    {assignment.stationLabel?.trim() ||
                      "Chưa gán điểm (quầy / tiếp tế)"}
                  </span>
                </p>
                <p className="mt-0.5 pl-6 text-xs text-slate-500">
                  {assignment.eventName}
                  {assignment.role ? ` · ${assignment.role}` : ""}
                </p>
              </div>
            ) : (
              <p className="shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Chưa có giải được phân công.
              </p>
            )}

            <div className="relative aspect-[4/3] min-h-0 overflow-hidden rounded-2xl border border-slate-200 bg-zinc-950 lg:aspect-auto lg:flex-1">
              {eventId ? (
                <Scanner
                  onScan={onScan}
                  onError={() => {}}
                  constraints={{
                    facingMode: "environment",
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                  }}
                  formats={["qr_code"]}
                  sound
                  allowMultiple
                  scanDelay={1800}
                  components={{ torch: true, finder: true }}
                  styles={{
                    container: { width: "100%", height: "100%" },
                    video: { objectFit: "cover" },
                  }}
                  paused={busy || !!preview || !!outside || !!selectedGroupId || !eventId}
                />
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-center text-sm text-white/60">
                  Chưa có giải để mở camera
                </div>
              )}
            </div>

            <p className="flex shrink-0 items-center gap-1.5 text-[11px] text-slate-500">
              <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden />
              VĐV không có QR? Tra bằng CCCD ở tab «Ghi thủ công».
            </p>

            {shownError ? (
              <div className="flex shrink-0 items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {shownError}
              </div>
            ) : null}

            {outside ? (
              <div role="alertdialog" aria-label="Phát kit ngoài giờ" className="shrink-0 space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
                <p className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  {outside.message}
                </p>
                <textarea
                  value={outsideReason}
                  onChange={(e) => setOutsideReason(e.target.value.slice(0, 500))}
                  rows={2}
                  aria-label="Lý do phát kit ngoài giờ"
                  placeholder="Lý do, VD: VĐV ở tỉnh xa, BTC đồng ý phát sớm"
                  className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-sm"
                  disabled={busy}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOutside(null);
                      setOutsideReason("");
                    }}
                    disabled={busy}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-bold"
                  >
                    Huỷ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cooldownRef.current = false;
                      void submit({ ...outside.payload, outsideWindowReason: outsideReason.trim() }, true);
                    }}
                    disabled={busy || !outsideReason.trim()}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white disabled:opacity-50"
                  >
                    Vẫn phát kit
                  </button>
                </div>
              </div>
            ) : null}

            {preview ? (
              <section
                ref={previewPanelRef}
                tabIndex={-1}
                aria-label="Xác minh thông tin runner"
                className="shrink-0 space-y-3 rounded-xl border border-orange-500/40 bg-card p-4 text-card-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
              >
                <div role="status">
                  <h2 className="text-sm font-bold text-foreground">
                    {preview.data.checkedIn ? "Đã check-in trước đó" : "Xác minh thông tin runner"}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {preview.data.checkedIn
                      ? (preview.data.checkedInAtUtc ? formatDt(preview.data.checkedInAtUtc) : "Đã ghi nhận check-in.")
                      : "Chưa ghi nhận check-in. Đối chiếu thông tin trước khi xác nhận."}
                  </p>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {[
                    ["Họ tên", preview.data.fullName],
                    ["BIB", preview.data.bibNumber],
                    ["CCCD", preview.data.idNumber || (preview.data.fromCache ? "Cần kết nối mạng để xem" : "Chưa cung cấp")],
                    ["Cự ly", preview.data.distanceLabel || "Chưa cập nhật"],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words font-semibold text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
                <CheckInTicketType ticket={preview.data} onOpenGroup={setSelectedGroupId} disabled={busy || !!kitBusy || !!outside} />
                {preview.data.fromCache ? (
                  <p className="text-xs text-muted-foreground">Thông tin từ bộ nhớ máy. Chỉ lưu check-in chờ đồng bộ sau khi Verify.</p>
                ) : null}
                {preview.data.requiresTicketClaim && !preview.data.canConfirmPresence && (
                  <p className="text-sm text-amber-700">VĐV cần nhận vé hợp lệ trước khi xác nhận có mặt.</p>
                )}
                {preview.data.requiresTicketClaim && !preview.data.kitCollectedAtUtc && (
                  <form key={preview.data.registrationId} className="grid gap-2 sm:grid-cols-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      void confirmKit(preview.data.registrationId, {
                        proxyName: String(data.get("proxyName") || "").trim() || undefined,
                        proxyIdNumber: String(data.get("proxyIdNumber") || "").trim() || undefined,
                        outsideWindowReason: String(data.get("reason") || "").trim() || undefined,
                      });
                    }}>
                    <label className="text-sm">Họ tên người nhận hộ (nếu có)
                      <input name="proxyName" className="block w-full rounded border bg-card p-2" maxLength={150} />
                    </label>
                    <label className="text-sm">Giấy tờ người nhận hộ
                      <input name="proxyIdNumber" className="block w-full rounded border bg-card p-2" maxLength={30} />
                    </label>
                    <label className="text-sm">Lý do phát ngoài giờ (nếu có)
                      <input name="reason" className="block w-full rounded border bg-card p-2" maxLength={500} />
                    </label>
                    <button type="submit" disabled={busy || !!kitBusy} className="self-end rounded border px-4 py-2 text-sm font-semibold">Xác nhận phát kit</button>
                  </form>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={cancelPreview} disabled={busy}
                    className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-orange-600 disabled:opacity-50">
                    {preview.data.checkedIn ? "Đóng" : "Huỷ"}
                  </button>
                  {!preview.data.checkedIn && !outside && preview.data.canConfirmPresence !== false ? (
                    <button type="button" onClick={() => void submit(preview.payload, true)} disabled={busy}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 px-4 text-sm font-bold text-white hover:from-orange-600 hover:to-red-700 focus-visible:outline-2 focus-visible:outline-orange-600 disabled:opacity-50">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />}
                      {preview.data.requiresTicketClaim ? "Xác nhận VĐV có mặt" : "Verify check-in"}
                    </button>
                  ) : null}
                </div>
              </section>
            ) : null}

            {last ? (
              <div
                className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
                  last.alreadyCheckedIn
                    ? "border-amber-200 bg-amber-50"
                    : last.status === "pending_sync"
                      ? "border-sky-200 bg-sky-50"
                      : "border-emerald-200 bg-emerald-50"
                }`}
              >
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    last.alreadyCheckedIn
                      ? "text-amber-600"
                      : last.status === "pending_sync"
                        ? "text-sky-600"
                        : "text-emerald-600"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">
                    {last.alreadyCheckedIn
                      ? "Đã check-in trước đó"
                      : last.status === "pending_sync"
                        ? "Đã ghi máy (chờ sync)"
                        : "Check-in thành công"}{" "}
                    · BIB {last.bibNumber}
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    {last.fullName}
                    {last.distanceLabel ? ` · ${last.distanceLabel}` : ""} ·{" "}
                    {formatDt(last.checkedInAtUtc)}
                  </p>
                  {last.status !== "pending_sync" ? (
                    <p className="text-[11px] font-semibold text-slate-800">
                      Phát: BIB {last.bibNumber}
                      {shirtLine(last) ? ` · ${shirtLine(last)}` : ""}
                    </p>
                  ) : null}
                  <CheckInTicketType ticket={last} onOpenGroup={setSelectedGroupId} disabled={busy || !!kitBusy || !!outside} />
                  {last.proxyName ? (
                    <p className="text-[11px] text-slate-700">
                      Nhận hộ: {last.proxyName}
                      {last.proxyIdNumberLast4 ? ` (CCCD …${last.proxyIdNumberLast4})` : ""}
                    </p>
                  ) : null}
                  {last.outsideWindow ? (
                    <p className="text-[11px] text-amber-800">
                      Ngoài giờ nhận kit{last.outsideWindowReason ? `: ${last.outsideWindowReason}` : ""}
                    </p>
                  ) : null}
                  {last.status === "pending_sync" ? (
                    <p className="text-[11px] text-sky-800">Xác nhận nhận kit sau khi đồng bộ.</p>
                  ) : last.kitCollectedAtUtc ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <PackageCheck className="h-3.5 w-3.5" aria-hidden />
                      Đã nhận kit · {formatDt(last.kitCollectedAtUtc)}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void confirmKit(last.registrationId, last.requiresTicketClaim ? {} : undefined)}
                      disabled={!!kitBusy}
                      className="mt-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {kitBusy === last.registrationId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : (
                        <PackageCheck className="h-3.5 w-3.5" aria-hidden />
                      )}
                      Xác nhận đã nhận kit
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </section>

          <section className="flex h-[32rem] min-h-0 flex-col rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:h-auto">
            <div role="tablist" aria-label="Danh sách và ghi thủ công" className="flex shrink-0 gap-1 border-b border-slate-100 p-2">
              {(
                [
                  ["list", "Danh sách check-in"],
                  ["record", "Ghi thủ công"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={rightTab === k}
                  onClick={() => setRightTab(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    rightTab === k
                      ? "bg-orange-50 text-orange-600"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {rightTab === "record" ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <ManualRecordPanel
                  busy={busy}
                  disabled={!eventId || !!preview || !!outside}
                  onSubmit={(idNumber) => submit({ idNumber })}
                />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col p-4">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">
                    {checkedCount}/{list.length} đã check-in
                    {pendingCount > 0 ? ` · ${pendingCount} chờ sync` : ""}
                  </p>
                  <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                    {(
                      [
                        ["all", "Tất cả"],
                        ["in", "Đã CI"],
                        ["out", "Chưa"],
                        ["nokit", "Chưa nhận kit"],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setListFilter(k)}
                        className={`rounded-md px-2.5 py-1 ${
                          listFilter === k
                            ? "bg-white text-orange-600 shadow-sm"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 min-h-0 flex-1 overflow-auto">
                  {loadingList ? (
                    <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-orange-500" />{" "}
                      Đang tải…
                    </div>
                  ) : filtered.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Chưa có VĐV confirmed trên giải này.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {filtered.map((r) => (
                        <li
                          key={r.registrationId}
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">
                              <span className="text-orange-600">
                                BIB {r.bibNumber || "—"}
                              </span>{" "}
                              · {r.fullName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {r.distanceLabel || "—"}
                            </p>
                            <CheckInTicketType ticket={r} onOpenGroup={setSelectedGroupId} disabled={busy || !!kitBusy || !!outside} />
                          </div>
                          <div className="shrink-0 text-right">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                r.status === "pending_sync"
                                  ? "bg-sky-100 text-sky-700"
                                  : r.checkedIn
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {r.status === "pending_sync"
                                ? "Chờ sync"
                                : r.checkedIn
                                  ? "Đã check-in"
                                  : "Chưa check-in"}
                            </span>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {r.checkedInAtUtc
                                ? formatDt(r.checkedInAtUtc)
                                : "—"}
                            </p>
                            {r.kitNotReceivedReportedAtUtc ? (
                              <p className="mt-0.5 text-[10px] font-bold text-red-600">VĐV báo chưa nhận kit</p>
                            ) : null}
                            {r.checkedIn && r.status !== "pending_sync" ? (
                              r.kitCollectedAtUtc ? (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  <PackageCheck className="h-3 w-3" aria-hidden /> Đã nhận kit
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void confirmKit(r.registrationId, r.requiresTicketClaim ? {} : undefined)}
                                  disabled={!!kitBusy}
                                  className="mt-1 inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                >
                                  {kitBusy === r.registrationId ? (
                                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                                  ) : (
                                    <PackageCheck className="h-3 w-3" aria-hidden />
                                  )}
                                  Đã nhận kit
                                </button>
                              )
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
      {selectedGroupId && eventId ? (
        <CheckInGroupDialog key={`${eventId}:${selectedGroupId}`} eventId={eventId} groupId={selectedGroupId}
          onClose={() => setSelectedGroupId(null)} kitBusy={kitBusy} onConfirmKit={confirmKit}
          onSelect={(member) => {
            if (requestBusyRef.current || kitBusy) return;
            cancelPreview();
            setSelectedGroupId(null);
            void submit({ bib: member.bibNumber });
          }} />
      ) : null}
    </RouteTab>
  );
}
