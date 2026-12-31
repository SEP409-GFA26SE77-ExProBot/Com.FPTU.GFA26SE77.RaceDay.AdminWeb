"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, FileText, Loader2, RefreshCw, Search } from "lucide-react";
import { SectionHeader, Card, Badge, Button } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RouteTab } from "@/context/ActiveTabContext";
import { listManagerEvents, suspendEvent, type ManagerEventListItem, type ManagerEventPage } from "@/api/admin-events";
import { getApiErrorMessage } from "@/lib/error";
import { toastSuccess } from "@/lib/toast";

const C = "#8B5CF6";
const PAGE_SIZE = 20;
const REASON_MAX = 1000;

const STATUS: Record<string, { label: string; type: string }> = {
  pending: { label: "Chờ duyệt", type: "amber" },
  approved: { label: "Sắp mở đăng ký", type: "cyan" },
  "registration-open": { label: "Đang mở đăng ký", type: "green" },
  closed: { label: "Đã đóng đăng ký", type: "gray" },
  "in-progress": { label: "Đang chạy", type: "green" },
  completed: { label: "Đã kết thúc", type: "gray" },
  suspended: { label: "Đình chỉ", type: "rose" },
  rejected: { label: "Bị từ chối", type: "gray" },
  cancelled: { label: "Đã huỷ", type: "gray" },
};

const FILTERS = [
  ["all", "Tất cả"],
  ["registration-open", "Đang mở đăng ký"],
  ["approved", "Sắp mở đăng ký"],
  ["closed", "Đã đóng đăng ký"],
  ["in-progress", "Đang chạy"],
  ["suspended", "Đình chỉ"],
  ["pending", "Chờ duyệt"],
  ["completed", "Đã kết thúc"],
] as const;

function formatDate(value: string) {
  const [y, m, d] = value.split("-");
  return d && m && y ? `${d}/${m}/${y}` : value;
}

export default function ManagerEventsPage() {
  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ManagerEventPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<ManagerEventListItem | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await listManagerEvents({ status, search, page, pageSize: PAGE_SIZE }));
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được danh sách giải."));
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const openSuspend = (event: ManagerEventListItem) => {
    setTarget(event);
    setReason("");
    setDialogError(null);
  };

  const confirmSuspend = async () => {
    if (!target || busy) return;
    if (!reason.trim()) {
      setDialogError("Vui lòng nhập lý do đình chỉ.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      await suspendEvent(target.id, reason.trim());
      toastSuccess(`Đã đình chỉ giải «${target.name}».`);
      setTarget(null);
      await load();
    } catch (e) {
      setDialogError(getApiErrorMessage(e, "Đình chỉ giải thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <RouteTab tab="events">
      <div className="animate-slide-up">
        <SectionHeader
          id="Giải chạy"
          title="Giải chạy"
          desc="Tất cả giải trên nền tảng (trừ bản nháp). Đình chỉ giải vi phạm: giải bị ẩn khỏi trang công khai và ngừng nhận đăng ký; đăng ký, thanh toán và kết quả được giữ nguyên. Khi BTC kháng cáo, mở Chi tiết để xem và quyết định — gỡ đình chỉ chỉ thực hiện ở trang đó."
          color={C}
        />

        {error ? (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        <Card className="p-4">
          <div className="mb-4 flex flex-wrap gap-3">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Tìm giải</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tên giải, địa điểm, tên/email BTC…"
                className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-sm"
              />
            </label>
            <select
              aria-label="Lọc theo trạng thái"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
            >
              {FILTERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()} disabled={loading} className="gap-1">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden />
              Tải lại
            </Button>
          </div>

          {loading && !data ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải…
            </p>
          ) : !data || data.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {search || status !== "all" ? "Không có giải khớp bộ lọc." : "Chưa có giải nào."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Giải</th>
                    <th className="py-2 pr-3 font-semibold">Ngày</th>
                    <th className="py-2 pr-3 font-semibold">Ban tổ chức</th>
                    <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                    <th className="py-2 pr-3 text-right font-semibold">VĐV</th>
                    <th className="py-2 text-right font-semibold">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((event) => {
                    const meta = STATUS[event.status] ?? { label: event.status, type: "gray" };
                    return (
                      <tr key={event.id} className="border-b border-border last:border-0">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-foreground">{event.name}</div>
                          <div className="text-xs text-muted-foreground">{event.location}</div>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 tabular-nums">{formatDate(event.date)}</td>
                        <td className="py-3 pr-3">
                          <div className="text-foreground">{event.organizerName || "—"}</div>
                          <div className="text-xs text-muted-foreground">{event.organizerEmail}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge label={meta.label} type={meta.type} />
                            {event.hasPendingAppeal ? <Badge label="Kháng cáo chờ xử lý" type="amber" /> : null}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums">{event.activeRunners}</td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-2">
                          {event.appealCount > 0 ? (
                            <Button asChild size="sm" variant="outline" className="gap-1">
                              <Link href={`/events/${event.id}`}>
                                <FileText className="h-3.5 w-3.5" aria-hidden /> Chi tiết
                              </Link>
                            </Button>
                          ) : null}
                          {event.canSuspend ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openSuspend(event)}
                              className="gap-1 border-red-300 text-red-700 hover:bg-red-50"
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden /> Đình chỉ
                            </Button>
                          ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data ? (
            <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground">
              <span>
                Trang {data.page}/{totalPages} · {data.total} giải
              </span>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
                  Trước
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage(page + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Dialog
          open={Boolean(target)}
          onOpenChange={(open) => {
            if (!open && !busy) setTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="text-left">
              <DialogTitle>Đình chỉ giải</DialogTitle>
              <DialogDescription>
                {target?.name} · BTC {target?.organizerName}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-1 text-sm">
              <p className="text-muted-foreground">
                Giải sẽ bị ẩn khỏi trang công khai và không nhận đăng ký mới. Đăng ký, thanh toán và kết quả hiện có được
                giữ nguyên. BTC thấy lý do và có thể gửi kháng cáo; lý do và người thực hiện được ghi vào nhật ký.
              </p>
              <label className="block">
                <span className="mb-1 block font-semibold text-foreground">Lý do đình chỉ *</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
                  rows={4}
                  placeholder="VD: Giải vi phạm quy định nền tảng / chưa có giấy phép tổ chức…"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  disabled={busy}
                />
                <span className="mt-1 block text-right text-xs text-muted-foreground">
                  {reason.length}/{REASON_MAX}
                </span>
              </label>
              {dialogError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {dialogError}
                </p>
              ) : null}
            </div>
            <DialogFooter className="gap-2 sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setTarget(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                type="button"
                onClick={() => void confirmSuspend()}
                disabled={busy || !reason.trim()}
                className="gap-1 bg-red-600 text-white hover:bg-red-700"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Ban className="h-4 w-4" aria-hidden />}
                Đình chỉ giải
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RouteTab>
  );
}
