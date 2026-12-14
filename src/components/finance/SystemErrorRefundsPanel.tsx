"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, SectionHeader } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  approveSystemErrorRefund,
  confirmRefundTransfer,
  listSystemErrorRefunds,
  rejectSystemErrorRefund,
} from "@/api/admin-finance";
import type { ManagerSystemErrorRefundDto } from "@/dto/finance.dto";
import { getApiErrorMessage } from "@/lib/error";
import { toastError, toastSuccess } from "@/lib/toast";
import { normalizeTransferMemo, transferMemoForRecipient } from "@/lib/transfer-memo";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";

const C = "#0EA5E9";
const PAGE_SIZE = 10;
const MIN_REJECT_LEN = 10;

type DetailMode = "view" | "reject" | "approve" | "transfer";
type CategoryFilter = "all" | "late_payment" | "system_error" | "event_cancelled";

function money(n: number) {
  return (n || 0).toLocaleString("vi-VN") + " ₫";
}

function statusBadge(status: string) {
  switch ((status || "").toLowerCase()) {
    case "requested":
      return <Badge variant="pending">Chờ duyệt</Badge>;
    case "approved":
      return <Badge variant="secondary">Đã duyệt — chờ chuyển khoản</Badge>;
    case "processing":
      return <Badge variant="secondary">Đang xử lý</Badge>;
    case "refunded":
      return <Badge variant="success">Đã hoàn</Badge>;
    case "rejected":
      return <Badge variant="destructive">Từ chối</Badge>;
    default:
      return <Badge variant="secondary">{status || "—"}</Badge>;
  }
}

function regStatusLabel(status?: string | null) {
  switch ((status || "").toLowerCase()) {
    case "pending_approval":
      return "Chờ duyệt hồ sơ";
    case "confirmed":
      return "Đã xác nhận";
    case "cancelled":
      return "Đã hủy";
    case "rejected":
      return "Bị từ chối";
    case "finished":
      return "Đã finish";
    default:
      return status || "—";
  }
}

function isImageUrl(url: string) {
  return /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(url);
}

function claimReason(row: ManagerSystemErrorRefundDto) {
  const text = (row.reasonText || "").trim();
  if (text) return text;
  return (
    (row.reason || "")
      .replace(/^\[(Lỗi hệ thống|Thanh toán muộn)\]\s*/i, "")
      .trim() || "—"
  );
}

function claimCategoryBadge(category?: string) {
  if (category === "organizer_rejected") return <Badge variant="secondary">BTC từ chối hồ sơ</Badge>;
  if (category === "event_cancelled") return <Badge variant="destructive">BTC huỷ giải</Badge>;
  if (category === "late_payment") {
    return <Badge variant="pending">Thanh toán muộn</Badge>;
  }
  return <Badge variant="secondary">Lỗi hệ thống</Badge>;
}

function claimEvidence(row: ManagerSystemErrorRefundDto) {
  return row.evidenceUrls || [];
}

type Props = {
  tabId?: string;
};

export default function SystemErrorRefundsPanel({ tabId = "refund-claims" }: Props) {
  const [list, setList] = useState<ManagerSystemErrorRefundDto[]>([]);
  const [pendingOnly, setPendingOnly] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ManagerSystemErrorRefundDto | null>(null);
  const [detailMode, setDetailMode] = useState<DetailMode>("view");
  const [rejectReason, setRejectReason] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [transferMemoDraft, setTransferMemoDraft] = useState("");
  const [qrFailed, setQrFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const openDetail = (row: ManagerSystemErrorRefundDto) => {
    setTransferMemoDraft(transferMemoForRecipient("HOAN TIEN", row.runnerName));
    setDetail(row);
    setDetailMode("view");
    setRejectReason("");
    setReceiptUrl("");
    setQrFailed(false);
    setActionError(null);
    setPreviewUrl(null);
  };

  const closeDetail = (force = false) => {
    if (busyId && !force) return;
    setDetail(null);
    setDetailMode("view");
    setRejectReason("");
    setReceiptUrl("");
    setActionError(null);
    setPreviewUrl(null);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listSystemErrorRefunds(pendingOnly);
      setList(rows);
      setPage(1);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được yêu cầu hoàn tiền."));
      toastError(e, "Không tải được yêu cầu hoàn tiền.");
      setList([]);
    } finally {
      setLoading(false);
    }
  }, [pendingOnly]);

  useEffect(() => {
    let cancelled = false;
    listSystemErrorRefunds(pendingOnly)
      .then((rows) => {
        if (cancelled) return;
        setList(rows);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(getApiErrorMessage(e, "Không tải được yêu cầu hoàn tiền."));
        toastError(e, "Không tải được yêu cầu hoàn tiền.");
        setList([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingOnly]);

  const categoryCounts = useMemo(() => {
    let late = 0;
    let systemError = 0;
    let eventCancelled = 0;
    for (const row of list) {
      if (row.claimCategory === "late_payment") late += 1;
      else if (row.claimCategory === "system_error") systemError += 1;
      else if (row.claimCategory === "event_cancelled") eventCancelled += 1;
    }
    return { all: list.length, late, systemError, eventCancelled };
  }, [list]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((row) => {
      if (categoryFilter === "late_payment" && row.claimCategory !== "late_payment") {
        return false;
      }
      if (categoryFilter === "system_error" && row.claimCategory !== "system_error") {
        return false;
      }
      if (categoryFilter === "event_cancelled" && row.claimCategory !== "event_cancelled") {
        return false;
      }
      if (!q) return true;
      return [
        row.eventName,
        row.runnerName,
        row.runnerEmail,
        row.bibNumber,
        row.reasonText,
        row.reason,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [list, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredList.slice(start, start + PAGE_SIZE);
  }, [filteredList, safePage]);

  const onApproveConfirm = async (row: ManagerSystemErrorRefundDto) => {
    setBusyId(row.id);
    setActionError(null);
    try {
      await approveSystemErrorRefund(row.id);
      setBusyId(null);
      closeDetail(true);
      toastSuccess(
        `Đã duyệt hoàn ${money(row.refundAmount)} cho ${row.runnerName || "VĐV"}.`
      );
      await load();
    } catch (e) {
      const message = getApiErrorMessage(e, "Duyệt hoàn thất bại.");
      setActionError(message);
      toastError(e, "Duyệt hoàn thất bại.");
      setBusyId(null);
    }
  };

  const onTransferConfirm = async (row: ManagerSystemErrorRefundDto) => {
    const receipt = receiptUrl.trim();
    try {
      const url = new URL(receipt);
      if (!["https:", "http:"].includes(url.protocol) || receipt.length > 2000) throw new Error();
    } catch {
      setActionError("Nhập URL biên nhận HTTP/HTTPS hợp lệ (tối đa 2000 ký tự).");
      return;
    }
    setBusyId(row.id);
    setActionError(null);
    try {
      await confirmRefundTransfer(row.id, receipt);
      closeDetail(true);
      toastSuccess("Đã xác nhận chuyển khoản hoàn tiền.");
      await load();
    } catch (e) {
      setActionError(getApiErrorMessage(e, "Không xác nhận được chuyển khoản."));
    } finally {
      setBusyId(null);
    }
  };

  const onRejectConfirm = async (row: ManagerSystemErrorRefundDto) => {
    const reason = rejectReason.trim();
    if (reason.length < MIN_REJECT_LEN) {
      const message = `Nhập lý do từ chối (tối thiểu ${MIN_REJECT_LEN} ký tự).`;
      setActionError(message);
      toastError(message);
      return;
    }
    setBusyId(row.id);
    setActionError(null);
    try {
      await rejectSystemErrorRefund(row.id, reason);
      setBusyId(null);
      closeDetail(true);
      toastSuccess("Đã từ chối yêu cầu hoàn tiền.");
      await load();
    } catch (e) {
      const message = getApiErrorMessage(e, "Từ chối thất bại.");
      setActionError(message);
      toastError(e, "Từ chối thất bại.");
      setBusyId(null);
    }
  };

  const transferMemo = transferMemoDraft.trim();
  const canShowQr = Boolean(detail?.bankAccount
    && /^[0-9]{6}$/.test(detail.bankAccount.bin || "")
    && /^[0-9]{6,19}$/.test(detail.bankAccount.accountNumber)
    && Number.isSafeInteger(detail.refundAmount) && detail.refundAmount > 0
    && detail.refundAmount < 1e13);

  const copyTransferInfo = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toastSuccess("Đã sao chép.");
    } catch {
      toastError("Không sao chép được. Vui lòng chọn và sao chép thông tin hiển thị.");
    }
  };

  return (
    <div className="animate-slide-up" data-tab={tabId}>
      <SectionHeader
        id="FR-SYS-REFUND"
        title="Yêu cầu hoàn tiền"
        desc="Kiểm tra yêu cầu và tài khoản nhận tiền → duyệt → chuyển khoản ngoài hệ thống → xác nhận kèm biên nhận."
        color={C}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(e) => {
                setLoading(true);
                setPendingOnly(e.target.checked);
                setPage(1);
              }}
              className="size-4 rounded border"
            />
            Chờ duyệt / chờ chuyển khoản
          </label>
          <Button
            type="button"
            size="sm"
            variant={categoryFilter === "all" ? "default" : "outline"}
            aria-pressed={categoryFilter === "all"}
            onClick={() => {
              setCategoryFilter("all");
              setPage(1);
            }}
          >
            Tất cả ({categoryCounts.all})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={categoryFilter === "late_payment" ? "default" : "outline"}
            aria-pressed={categoryFilter === "late_payment"}
            onClick={() => {
              setCategoryFilter("late_payment");
              setPage(1);
            }}
          >
            Thanh toán muộn ({categoryCounts.late})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={categoryFilter === "system_error" ? "default" : "outline"}
            aria-pressed={categoryFilter === "system_error"}
            onClick={() => {
              setCategoryFilter("system_error");
              setPage(1);
            }}
          >
            Lỗi hệ thống ({categoryCounts.systemError})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={categoryFilter === "event_cancelled" ? "default" : "outline"}
            aria-pressed={categoryFilter === "event_cancelled"}
            onClick={() => {
              setCategoryFilter("event_cancelled");
              setPage(1);
            }}
          >
            BTC huỷ giải ({categoryCounts.eventCancelled})
          </Button>
        </div>
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Tìm theo tên giải, VĐV, email hoặc BIB"
              placeholder="Tìm giải, VĐV, email, BIB…"
              className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            className="gap-1"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Tải lại
          </Button>
        </div>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
          Đang tải…
        </Card>
      ) : filteredList.length === 0 ? (
        <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
          {list.length === 0
            ? `Không có yêu cầu${pendingOnly ? " chờ xử lý" : ""}.`
            : "Không có yêu cầu phù hợp với bộ lọc hiện tại."}
        </Card>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">STT</th>
                  <th className="px-3 py-2 font-semibold">Giải / BIB</th>
                  <th className="px-3 py-2 font-semibold">VĐV</th>
                  <th className="px-3 py-2 font-semibold">Đề xuất hoàn</th>
                  <th className="px-3 py-2 font-semibold">Gửi lúc</th>
                  <th className="px-3 py-2 font-semibold">Trạng thái</th>
                  <th className="px-3 py-2 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row, idx) => {
                  const stt = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const evidenceCount = claimEvidence(row).length;
                  return (
                    <tr key={row.id} className="border-t border-border hover:bg-muted/30">
                      <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                        {stt}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-foreground">
                            {row.eventName || "Giải chạy"}
                          </p>
                          {claimCategoryBadge(row.claimCategory)}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {row.bibNumber ? `BIB ${row.bibNumber}` : "Chưa có BIB"}
                          {evidenceCount > 0 ? ` · ${evidenceCount} đính kèm` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium">{row.runnerName || "—"}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.runnerEmail || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold tabular-nums" style={{ color: C }}>
                          {money(row.refundAmount)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Đã trả {money(row.paidAmount)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">
                        {new Date(row.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3 py-2.5">{statusBadge(row.status)}</td>
                      <td className="px-3 py-2.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="gap-1"
                          onClick={() => openDetail(row)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Chi tiết
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Trang {safePage}/{totalPages} · {filteredList.length} yêu cầu
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={safePage <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              >
                Trước
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Sau
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detail ? (
            <>
              <DialogHeader className="text-left">
                <DialogTitle>
                  {detailMode === "reject"
                    ? "Từ chối yêu cầu"
                    : detailMode === "transfer"
                      ? "Xác nhận đã chuyển khoản"
                    : detailMode === "approve"
                      ? "Xác nhận duyệt hoàn"
                      : "Chi tiết yêu cầu"}
                </DialogTitle>
                <DialogDescription>
                  {detail.eventName || "Giải chạy"}
                  {detail.bibNumber ? ` · BIB ${detail.bibNumber}` : ""}
                </DialogDescription>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {statusBadge(detail.status)}
                  {claimCategoryBadge(detail.claimCategory)}
                </div>
              </DialogHeader>

              <div className="space-y-4 py-1">
                <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border px-3 py-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      VĐV
                    </dt>
                    <dd className="text-sm font-semibold">
                      {detail.runnerName || "—"}
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                      {detail.runnerEmail || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Trạng thái vé
                    </dt>
                    <dd className="text-sm font-medium">
                      {regStatusLabel(detail.registrationStatus)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Đã thanh toán
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums">
                      {money(detail.paidAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Đề xuất hoàn
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums" style={{ color: C }}>
                      {money(detail.refundAmount)} · {detail.refundPercent || 100}%
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Thời gian gửi
                    </dt>
                    <dd className="text-sm">
                      {new Date(detail.createdAt).toLocaleString("vi-VN")}
                    </dd>
                  </div>
                </dl>

                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Lý do VĐV
                  </p>
                  <p className="whitespace-pre-wrap rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm leading-relaxed">
                    {claimReason(detail)}
                  </p>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Đính kèm
                  </p>
                  {claimEvidence(detail).length === 0 ? (
                    <p className="text-sm text-muted-foreground">Không có đính kèm.</p>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {claimEvidence(detail).map((url) =>
                        isImageUrl(url) ? (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewUrl(url)}
                            className="overflow-hidden rounded-xl border border-border"
                            title="Xem ảnh"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt="Đính kèm"
                              className="h-28 w-28 object-cover"
                            />
                          </button>
                        ) : (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50"
                          >
                            Mở file
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1 rounded-xl border border-border p-3 text-sm break-words">
                  <p className="font-semibold">Tài khoản nhận hoàn</p>
                  {detail.bankAccount ? <>
                    <p>{detail.bankAccount.bankName}</p>
                    <p className="font-mono">{detail.bankAccount.accountNumber}</p>
                    <p>{detail.bankAccount.accountHolderName}</p>
                  </> : <p className="text-amber-800">Chờ runner bổ sung tài khoản tại lịch sử thanh toán. Chưa thể duyệt.</p>}
                  {detail.approvedAt ? <p className="text-xs text-muted-foreground">Duyệt lúc: {new Date(detail.approvedAt).toLocaleString("vi-VN")}</p> : null}
                  {detail.transferredAt ? <p className="text-xs text-muted-foreground">Chuyển khoản lúc: {new Date(detail.transferredAt).toLocaleString("vi-VN")}</p> : null}
                  {detail.receiptUrl ? <a href={detail.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sky-700 underline">Xem biên nhận chuyển khoản</a> : null}
                </div>
                {detailMode === "transfer" ? (
                  <div className="space-y-2 rounded-xl border p-3 text-sm">
                    <p>Chỉ xác nhận sau khi đã chuyển {money(detail.refundAmount)} vào đúng tài khoản phía trên. Hệ thống ghi nhận khoản hoàn, không thực hiện chuyển tiền.</p>
                    {detail.status === "approved" && detail.bankAccount ? (
                      <div className="space-y-3 rounded-xl bg-muted/40 p-3">
                        <p className="text-center font-semibold">QR chuyển khoản hoàn tiền</p>
                        {canShowQr && !qrFailed ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img key={`${detail.id}:${transferMemo}`} referrerPolicy="no-referrer" width={260} height={260}
                            className="mx-auto max-w-full" alt="QR chuyển khoản hoàn tiền cho runner"
                            src={`https://img.vietqr.io/image/${encodeURIComponent(detail.bankAccount.bin!)}-${encodeURIComponent(detail.bankAccount.accountNumber)}-qr_only.svg?amount=${encodeURIComponent(detail.refundAmount)}&addInfo=${encodeURIComponent(transferMemo)}`}
                            onError={() => setQrFailed(true)} />
                        ) : (
                          <p role="alert" className="text-amber-800">
                            {canShowQr ? "Không tải được QR. Dùng thông tin bên dưới để chuyển khoản thủ công."
                              : "Thông tin yêu cầu chưa đủ để tạo QR. Kiểm tra tài khoản nhận hoàn bên dưới trước khi chuyển khoản thủ công."}
                          </p>
                        )}
                        <div className="space-y-1 break-words">
                          <p>Ngân hàng: <strong>{detail.bankAccount.bankName}</strong></p>
                          <p>Số tài khoản: <span className="font-mono">{detail.bankAccount.accountNumber}</span></p>
                          <p>Chủ tài khoản: <strong>{detail.bankAccount.accountHolderName}</strong></p>
                          <p>Số tiền hoàn: <strong>{money(detail.refundAmount)}</strong></p>
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="refund-transfer-memo" className="block font-medium">Nội dung chuyển khoản</label>
                          <input id="refund-transfer-memo" value={transferMemoDraft} maxLength={50}
                            disabled={Boolean(busyId)} aria-describedby="refund-transfer-memo-hint"
                            onChange={(e) => {
                              setTransferMemoDraft(normalizeTransferMemo(e.target.value));
                              setQrFailed(false);
                            }}
                            className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2" />
                          <p id="refund-transfer-memo-hint" className="text-xs text-muted-foreground">Có thể sửa, tối đa 50 ký tự không dấu. QR cập nhật theo nội dung này; để trống nếu không cần nội dung.</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="outline" className="min-h-11" disabled={Boolean(busyId)}
                            onClick={() => void copyTransferInfo(detail.bankAccount!.accountNumber)}>Sao chép STK</Button>
                          <Button type="button" variant="outline" className="min-h-11" disabled={Boolean(busyId) || !transferMemo}
                            onClick={() => void copyTransferInfo(transferMemo)}>Sao chép nội dung</Button>
                        </div>
                        <p className="text-xs text-muted-foreground">Kiểm tra tên người nhận, số tiền và nội dung trong app ngân hàng trước khi xác nhận chuyển tiền.</p>
                      </div>
                    ) : null}
                    <label htmlFor="refund-receipt" className="block font-semibold">URL biên nhận chuyển khoản *</label>
                    <input id="refund-receipt" type="url" required maxLength={2000} value={receiptUrl}
                      onChange={(e) => setReceiptUrl(e.target.value)} disabled={Boolean(busyId)}
                      placeholder="https://…" className="min-h-11 w-full rounded-xl border bg-background px-3 py-2" />
                  </div>
                ) : null}

                {detail.rejectReason ? (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    Đã từ chối: {detail.rejectReason}
                  </p>
                ) : null}

                {detailMode === "reject" ? (
                  <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/60 px-3 py-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-red-700">
                      Lý do từ chối (bắt buộc)
                    </p>
                    <p className="text-xs text-red-700/80">
                      VĐV sẽ thấy lý do này trên lịch sử thanh toán / yêu cầu.
                    </p>
                    <textarea
                      value={rejectReason}
                      onChange={(e) => {
                        setRejectReason(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                      rows={4}
                      maxLength={1000}
                      disabled={busyId === detail.id}
                      placeholder="VD: Không phải lỗi hệ thống; thiếu bằng chứng; ảnh không liên quan…"
                      className="w-full rounded-xl border border-red-200 bg-background px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-200"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {rejectReason.trim().length}/{MIN_REJECT_LEN}+ ký tự
                    </p>
                  </div>
                ) : null}

                {detailMode === "approve" ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-3 text-sm text-emerald-900">
                    Duyệt khoản hoàn <strong>{money(detail.refundAmount)}</strong> và hủy vé/BIB liên quan.
                    Sau bước này cần chuyển khoản ngoài hệ thống rồi xác nhận kèm biên nhận.
                    Tài khoản nhận tiền sẽ được khóa; chưa ghi nhận đã hoàn tiền khi chỉ duyệt.
                  </div>
                ) : null}

                {actionError ? (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    {actionError}
                  </div>
                ) : null}
              </div>

              <DialogFooter className="gap-2 sm:justify-end">
                {detailMode === "view" ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={Boolean(busyId)}
                      onClick={() => closeDetail()}
                    >
                      Đóng
                    </Button>
                    {detail.status === "approved" ? <Button type="button" disabled={Boolean(busyId)}
                      onClick={() => { setDetailMode("transfer"); setActionError(null); }}>
                      Xác nhận đã chuyển khoản
                    </Button> : null}
                    {(detail.status || "").toLowerCase() === "requested" ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={Boolean(busyId)}
                          onClick={() => {
                            setDetailMode("reject");
                            setActionError(null);
                          }}
                          className="gap-1 text-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Từ chối
                        </Button>
                        <Button
                          type="button"
                          disabled={Boolean(busyId) || !detail.bankAccount}
                          onClick={() => {
                            setDetailMode("approve");
                            setActionError(null);
                          }}
                          className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Duyệt hoàn
                        </Button>
                      </>
                    ) : null}
                  </>
                ) : null}

                {detailMode === "transfer" ? <>
                  <Button type="button" variant="outline" disabled={Boolean(busyId)} onClick={() => setDetailMode("view")}>Quay lại</Button>
                  <Button type="button" disabled={Boolean(busyId) || !receiptUrl.trim()}
                    onClick={() => void onTransferConfirm(detail)}>{busyId ? "Đang xác nhận…" : "Xác nhận đã chuyển khoản"}</Button>
                </> : null}
                {detailMode === "reject" ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={Boolean(busyId)}
                      onClick={() => {
                        setDetailMode("view");
                        setActionError(null);
                      }}
                    >
                      Quay lại
                    </Button>
                    <Button
                      type="button"
                      disabled={
                        busyId === detail.id ||
                        rejectReason.trim().length < MIN_REJECT_LEN
                      }
                      onClick={() => void onRejectConfirm(detail)}
                      className="gap-1 bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {busyId === detail.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {busyId === detail.id ? "Đang từ chối…" : "Xác nhận từ chối"}
                    </Button>
                  </>
                ) : null}

                {detailMode === "approve" ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={Boolean(busyId)}
                      onClick={() => {
                        setDetailMode("view");
                        setActionError(null);
                      }}
                    >
                      Quay lại
                    </Button>
                    <Button
                      type="button"
                      disabled={busyId === detail.id || !detail.bankAccount}
                      onClick={() => void onApproveConfirm(detail)}
                      className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyId === detail.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {busyId === detail.id ? "Đang duyệt…" : "Xác nhận duyệt"}
                    </Button>
                  </>
                ) : null}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(previewUrl)}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Xem ảnh đính kèm</DialogTitle>
            <DialogDescription>Bằng chứng yêu cầu hoàn tiền của VĐV.</DialogDescription>
          </DialogHeader>
          {previewUrl ? (
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Xem đính kèm"
                className="mx-auto max-h-[72vh] w-auto max-w-full rounded-xl object-contain"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="outline" asChild>
                  <a href={previewUrl} target="_blank" rel="noreferrer">
                    Mở tab mới <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
                <Button type="button" size="sm" onClick={() => setPreviewUrl(null)}>
                  Đóng
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
