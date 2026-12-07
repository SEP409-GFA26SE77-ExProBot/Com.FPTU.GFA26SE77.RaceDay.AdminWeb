"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Scale,
  Search,
} from "lucide-react";
import { Badge, Button, Card, SectionHeader } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getPlatformEventReconciliation,
  getPlatformEventSettlement,
  getPlatformReconciliation,
  getSettlementsExportUrl,
  listPlatformSettlements,
  resolveLatePayment,
  runPaymentReconciliation,
  type FinanceOpsScope,
} from "@/api/admin-finance";
import type {
  EventReconciliationDto,
  EventSettlementDto,
  PagedSettlementsDto,
  PlatformReconciliationDto,
} from "@/dto/finance.dto";
import { getApiErrorMessage } from "@/lib/error";
import { toastError, toastSuccess } from "@/lib/toast";

const PAGE_SIZE = 10;

function money(n: number) {
  return (n || 0).toLocaleString("vi-VN") + " ₫";
}

function settlementBadge(status: string) {
  switch (status) {
    case "settled":
      return <Badge variant="success">Đã quyết toán</Badge>;
    case "awaiting_settlement":
      return <Badge variant="pending">Chờ quyết toán</Badge>;
    case "payout_in_progress":
      return <Badge variant="secondary">Đang giải ngân</Badge>;
    case "advance_open":
      return <Badge variant="secondary">Mở tạm ứng T-4w</Badge>;
    case "no_revenue":
      return <Badge variant="secondary">Chưa có doanh thu</Badge>;
    default:
      return <Badge variant="secondary">Đang tích lũy</Badge>;
  }
}

function severityBadge(severity: string) {
  switch (severity) {
    case "high":
      return <Badge variant="destructive">Cao</Badge>;
    case "medium":
      return <Badge variant="pending">Trung bình</Badge>;
    default:
      return <Badge variant="secondary">Thấp</Badge>;
  }
}

function payoutStatusLabel(status: string) {
  switch (status) {
    case "pending":
      return "Chờ duyệt";
    case "approved":
      return "Đã duyệt — chờ CK";
    case "transferred":
      return "Đã chuyển khoản";
    case "rejected":
      return "Từ chối";
    default:
      return status;
  }
}

type ActiveSubTab = "reconciliation" | "settlements";

export default function PaymentReconciliationSettlementPanel({
  scope,
}: {
  scope: FinanceOpsScope;
}) {
  const accent = scope === "admin" ? "#8B5CF6" : "#0EA5E9";
  const [subTab, setSubTab] = useState<ActiveSubTab>("reconciliation");

  const [reconciliation, setReconciliation] =
    useState<PlatformReconciliationDto | null>(null);
  const [onlyMismatches, setOnlyMismatches] = useState(false);
  const [recPage, setRecPage] = useState(1);

  const [settlements, setSettlements] = useState<PagedSettlementsDto | null>(
    null
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [settlePage, setSettlePage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedSettlement, setSelectedSettlement] =
    useState<EventSettlementDto | null>(null);
  const [selectedEventRec, setSelectedEventRec] =
    useState<EventReconciliationDto | null>(null);

  const loadReconciliation = useCallback(async () => {
    const data = await getPlatformReconciliation(scope, {
      onlyMismatches,
      page: recPage,
      pageSize: PAGE_SIZE,
    });
    setReconciliation(data);
  }, [scope, onlyMismatches, recPage]);

  const loadSettlements = useCallback(async () => {
    const data = await listPlatformSettlements(scope, {
      status: statusFilter === "all" ? undefined : statusFilter,
      search: search.trim() || undefined,
      page: settlePage,
      pageSize: PAGE_SIZE,
    });
    setSettlements(data);
  }, [scope, statusFilter, search, settlePage]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadReconciliation(), loadSettlements()]);
    } catch (e) {
      setError(
        getApiErrorMessage(
          e,
          "Không tải được dữ liệu đối soát & quyết toán."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [loadReconciliation, loadSettlements]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getPlatformReconciliation(scope, {
        onlyMismatches,
        page: recPage,
        pageSize: PAGE_SIZE,
      }),
      listPlatformSettlements(scope, {
        status: statusFilter === "all" ? undefined : statusFilter,
        search: search.trim() || undefined,
        page: settlePage,
        pageSize: PAGE_SIZE,
      }),
    ])
      .then(([recData, settleData]) => {
        if (!active) return;
        setReconciliation(recData);
        setSettlements(settleData);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setError(
          getApiErrorMessage(
            e,
            "Không tải được dữ liệu đối soát & quyết toán."
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, onlyMismatches, recPage, statusFilter, search, settlePage]);

  const handleRunReconciliation = async () => {
    if (running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await runPaymentReconciliation(scope, { lookbackDays: 30 });
      await loadAll();
      toastSuccess(
        `Đã đối soát ${res.reconciledEvents} giải (kiểm tra ${res.checkedGatewayOrders} đơn PayOS, khôi phục ${res.recoveredPaidOrders} đơn Paid, còn ${res.remainingDiscrepancies} cảnh báo).`
      );
    } catch (e) {
      const msg = getApiErrorMessage(e, "Chạy đối soát thất bại.");
      setError(msg);
      toastError(msg);
    } finally {
      setRunning(false);
    }
  };

  const handleResolveLatePayment = async (
    paymentId: string,
    mode: "auto" | "refund"
  ) => {
    setResolvingId(paymentId);
    try {
      const res = await resolveLatePayment(scope, paymentId, mode);
      await loadAll();
      toastSuccess(res.message);
    } catch (e) {
      toastError(e, "Xử lý thanh toán muộn thất bại.");
    } finally {
      setResolvingId(null);
    }
  };

  const openSettlementDetail = async (eventId: string) => {
    try {
      const data = await getPlatformEventSettlement(scope, eventId);
      setSelectedSettlement(data);
    } catch (e) {
      toastError(e, "Không tải được chi tiết quyết toán.");
    }
  };

  const openEventRecDetail = async (eventId: string) => {
    try {
      const data = await getPlatformEventReconciliation(scope, eventId, 1, 20);
      setSelectedEventRec(data);
    } catch (e) {
      toastError(e, "Không tải được chi tiết đối soát giải.");
    }
  };

  const recTotalPages = reconciliation
    ? Math.max(
        1,
        Math.ceil(reconciliation.totalDiscrepancyCount / reconciliation.pageSize)
      )
    : 1;
  const settleTotalPages = settlements
    ? Math.max(1, Math.ceil(settlements.totalCount / settlements.pageSize))
    : 1;

  return (
    <div className="animate-slide-up space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          id={scope === "admin" ? "ADM-FIN" : "MGR-FIN"}
          title="Đối soát thanh toán & Quyết toán"
          desc={
            scope === "admin"
              ? "Giám sát đối soát PayOS ↔ đơn đăng ký ↔ sổ cái giải và theo dõi quyết toán toàn sàn (Admin chỉ giám sát & xuất CSV)."
              : "Đối chiếu PayOS ↔ đơn đăng ký ↔ sổ cái giải, xử lý thanh toán muộn và theo dõi quyết toán toàn sàn."
          }
          color={accent}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || running}
            onClick={() => void loadAll()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={running}
            onClick={() => void handleRunReconciliation()}
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Scale className="h-3.5 w-3.5" />
            )}
            {running ? "Đang đối soát PayOS…" : "Chạy đối soát PayOS"}
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <a
              href={getSettlementsExportUrl(scope, {
                status: statusFilter,
                search,
              })}
            >
              <Download className="h-3.5 w-3.5" />
              Xuất CSV quyết toán
            </a>
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {reconciliation ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Tổng doanh thu gộp
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {money(reconciliation.totalGrossRevenue)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Đã hoàn VĐV
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {money(reconciliation.totalRefunded)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Đã giải ngân BTC
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {money(reconciliation.totalWithdrawn)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Escrow đang giữ
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {money(reconciliation.totalEscrowHeld)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Cảnh báo đối soát
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {reconciliation.totalDiscrepancies}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({reconciliation.latePaymentUnhandledCount} late chưa xử lý)
              </span>
            </p>
          </Card>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button
          type="button"
          size="sm"
          variant={subTab === "reconciliation" ? "default" : "outline"}
          onClick={() => setSubTab("reconciliation")}
        >
          Đối soát thanh toán ({reconciliation?.totalDiscrepancies ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={subTab === "settlements" ? "default" : "outline"}
          onClick={() => setSubTab("settlements")}
        >
          Quyết toán theo giải ({settlements?.totalCount ?? 0})
        </Button>
      </div>

      {loading ? (
        <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
          Đang tải dữ liệu…
        </Card>
      ) : subTab === "reconciliation" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <input
                type="checkbox"
                checked={onlyMismatches}
                onChange={(e) => {
                  setRecPage(1);
                  setOnlyMismatches(e.target.checked);
                }}
              />
              Chỉ hiện lệch mức Cao / Trung bình
            </label>
            <span className="text-xs text-muted-foreground">
              Đã kiểm tra {reconciliation?.totalEventsChecked ?? 0} giải ·{" "}
              {reconciliation?.pendingRefundClaimsCount ?? 0} claim hoàn chờ duyệt
            </span>
          </div>

          {!reconciliation || reconciliation.discrepancies.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              Không phát hiện sai lệch thanh toán nào trên hệ thống.
            </Card>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[920px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Mức độ</th>
                      <th className="px-3 py-2 font-semibold">Loại / Mã</th>
                      <th className="px-3 py-2 font-semibold">Giải</th>
                      <th className="px-3 py-2 font-semibold">VĐV / Order</th>
                      <th className="px-3 py-2 font-semibold">Số tiền</th>
                      <th className="px-3 py-2 font-semibold">Chi tiết</th>
                      <th className="px-3 py-2 font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconciliation.discrepancies.map((d, idx) => (
                      <tr
                        key={`${d.code}-${d.paymentId ?? d.eventId}-${idx}`}
                        className="border-t border-border hover:bg-muted/30"
                      >
                        <td className="px-3 py-2.5">{severityBadge(d.severity)}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{d.code}</td>
                        <td className="px-3 py-2.5 font-medium">{d.eventName}</td>
                        <td className="px-3 py-2.5 text-xs">
                          <p className="font-semibold text-foreground">
                            {d.runnerName || "—"}
                          </p>
                          <p className="text-muted-foreground">
                            {d.orderCode ? `#${d.orderCode}` : d.runnerEmail || "—"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">
                          {money(d.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground max-w-xs">
                          {d.message}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void openEventRecDetail(d.eventId)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Xem giải
                            </Button>
                            {d.canAutoResolveLatePayment && d.paymentId ? (
                              scope === "manager" ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={resolvingId === d.paymentId}
                                    onClick={() =>
                                      void handleResolveLatePayment(
                                        d.paymentId!,
                                        "auto"
                                      )
                                    }
                                  >
                                    Khôi phục / Hoàn
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={resolvingId === d.paymentId}
                                    onClick={() =>
                                      void handleResolveLatePayment(
                                        d.paymentId!,
                                        "refund"
                                      )
                                    }
                                  >
                                    Tạo hoàn tiền
                                  </Button>
                                </>
                              ) : (
                                <Badge variant="pending">Chờ Manager xử lý</Badge>
                              )
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Trang {reconciliation.page}/{recTotalPages} ·{" "}
                  {reconciliation.totalDiscrepancyCount} cảnh báo
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={recPage <= 1}
                    onClick={() => setRecPage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={recPage >= recTotalPages}
                    onClick={() =>
                      setRecPage((p) => Math.min(recTotalPages, p + 1))
                    }
                  >
                    Sau
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => {
                  setSettlePage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Tìm tên giải hoặc chủ tài khoản…"
                className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-3 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setSettlePage(1);
                setStatusFilter(e.target.value);
              }}
              aria-label="Lọc trạng thái quyết toán"
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="awaiting_settlement">Chờ quyết toán</option>
              <option value="payout_in_progress">Đang giải ngân</option>
              <option value="advance_open">Mở tạm ứng T-4w</option>
              <option value="settled">Đã quyết toán</option>
              <option value="accumulating">Đang tích lũy</option>
            </select>
          </div>

          {!settlements || settlements.items.length === 0 ? (
            <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
              Không có giải phù hợp bộ lọc.
            </Card>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Giải / BTC</th>
                      <th className="px-3 py-2 font-semibold">Trạng thái</th>
                      <th className="px-3 py-2 font-semibold">Vé</th>
                      <th className="px-3 py-2 font-semibold">Doanh thu gộp</th>
                      <th className="px-3 py-2 font-semibold">Phí sàn</th>
                      <th className="px-3 py-2 font-semibold">Hoàn tiền</th>
                      <th className="px-3 py-2 font-semibold">Thực nhận BTC</th>
                      <th className="px-3 py-2 font-semibold">Đã rút</th>
                      <th className="px-3 py-2 font-semibold">Escrow còn</th>
                      <th className="px-3 py-2 font-semibold">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settlements.items.map((row) => (
                      <tr
                        key={row.eventId}
                        className="border-t border-border hover:bg-muted/30"
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-foreground">
                            {row.eventName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {row.organizerName} · {row.eventDate}
                            {row.hasDiscrepancy ? (
                              <span className="ml-1 inline-flex items-center gap-0.5 font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" />{" "}
                                {row.discrepancyCount} lệch
                              </span>
                            ) : null}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          {settlementBadge(row.settlementStatus)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {row.ticketsSold}
                        </td>
                        <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">
                          {money(row.grossRevenue)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                          {money(row.platformFeeAmount)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                          {money(row.refundedTotal)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">
                          {money(row.netToOrganizer)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                          {money(row.withdrawnTotal)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">
                          {money(row.escrowHeld)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void openSettlementDetail(row.eventId)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Quyết toán
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Trang {settlements.page}/{settleTotalPages} ·{" "}
                  {settlements.totalCount} giải
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={settlePage <= 1}
                    onClick={() => setSettlePage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={settlePage >= settleTotalPages}
                    onClick={() =>
                      setSettlePage((p) => Math.min(settleTotalPages, p + 1))
                    }
                  >
                    Sau
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <Dialog
        open={Boolean(selectedSettlement)}
        onOpenChange={(open) => {
          if (!open) setSelectedSettlement(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selectedSettlement ? (
            <>
              <DialogHeader>
                <DialogTitle>Chi tiết quyết toán — {selectedSettlement.eventName}</DialogTitle>
                <DialogDescription>
                  BTC: {selectedSettlement.organizerName} · Ngày giải:{" "}
                  {selectedSettlement.eventDate}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border p-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Doanh thu gộp</p>
                    <p className="font-bold">{money(selectedSettlement.grossRevenue)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Phí sàn ({selectedSettlement.platformFeePercent}%)
                    </p>
                    <p className="font-bold">{money(selectedSettlement.platformFeeAmount)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Đã hoàn VĐV</p>
                    <p className="font-bold">{money(selectedSettlement.refundedTotal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Thực nhận BTC</p>
                    <p className="font-bold">{money(selectedSettlement.netToOrganizer)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Đã giải ngân</p>
                    <p className="font-bold">{money(selectedSettlement.withdrawnTotal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Còn trong escrow</p>
                    <p className="font-bold">{money(selectedSettlement.escrowHeld)}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    Lịch sử giải ngân ({selectedSettlement.payouts.length})
                  </p>
                  {selectedSettlement.payouts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Chưa có lệnh giải ngân.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50">
                          <tr>
                            <th className="px-2.5 py-2 text-left">Ngày tạo</th>
                            <th className="px-2.5 py-2 text-left">Số tiền</th>
                            <th className="px-2.5 py-2 text-left">Trạng thái</th>
                            <th className="px-2.5 py-2 text-left">Biên nhận</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedSettlement.payouts.map((po) => (
                            <tr key={po.id} className="border-t border-border">
                              <td className="px-2.5 py-2">
                                {new Date(po.createdAtUtc).toLocaleString("vi-VN")}
                              </td>
                              <td className="px-2.5 py-2 font-semibold">{money(po.amount)}</td>
                              <td className="px-2.5 py-2">{payoutStatusLabel(po.status)}</td>
                              <td className="px-2.5 py-2">
                                {po.receiptUrl ? (
                                  <a
                                    href={po.receiptUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                                  >
                                    Mở biên nhận <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedEventRec)}
        onOpenChange={(open) => {
          if (!open) setSelectedEventRec(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {selectedEventRec ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  Chi tiết đối soát — {selectedEventRec.eventName}
                </DialogTitle>
                <DialogDescription>
                  PayOS thu: {money(selectedEventRec.payOsPaidTotal)} · Sổ cái:{" "}
                  {money(selectedEventRec.ledgerGrossRevenue)} ·{" "}
                  {selectedEventRec.isBalanced
                    ? "Khớp hoàn toàn"
                    : `${selectedEventRec.discrepancyCount} cảnh báo`}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[680px] text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-2.5 py-2 text-left">OrderCode</th>
                      <th className="px-2.5 py-2 text-left">VĐV</th>
                      <th className="px-2.5 py-2 text-left">Số tiền</th>
                      <th className="px-2.5 py-2 text-left">PayOS</th>
                      <th className="px-2.5 py-2 text-left">Đăng ký</th>
                      <th className="px-2.5 py-2 text-left">Đối soát</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedEventRec.items.map((it) => (
                      <tr key={it.paymentId} className="border-t border-border">
                        <td className="px-2.5 py-2 font-mono">#{it.orderCode}</td>
                        <td className="px-2.5 py-2">
                          <p className="font-medium">{it.runnerName}</p>
                          <p className="text-muted-foreground">{it.runnerEmail}</p>
                        </td>
                        <td className="px-2.5 py-2 font-semibold">{money(it.amount)}</td>
                        <td className="px-2.5 py-2 uppercase">{it.paymentStatus}</td>
                        <td className="px-2.5 py-2">{it.registrationStatus}</td>
                        <td className="px-2.5 py-2">{it.matchStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
