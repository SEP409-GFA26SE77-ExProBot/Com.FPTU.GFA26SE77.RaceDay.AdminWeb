"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, RefreshCw, Search, XCircle } from "lucide-react";
import { handleEventReport, listEventReports, type EventReport, type EventReportPage } from "@/api/admin-events";
import { Badge, Button, Card, SectionHeader } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RouteTab } from "@/context/ActiveTabContext";
import { getApiErrorMessage } from "@/lib/error";
import { toastSuccess } from "@/lib/toast";

const C = "#8B5CF6";
const PAGE_SIZE = 20;
const NOTE_MAX = 1000;

const REPORT_CATEGORY: Record<string, string> = {
  safety: "An toàn, y tế",
  fraud: "Lừa đảo, thu tiền sai",
  misinformation: "Thông tin sai sự thật",
  organization: "Tổ chức không đúng cam kết",
  other: "Khác",
};

const REPORT_STATUS: Record<string, { label: string; type: string }> = {
  open: { label: "Chưa xử lý", type: "amber" },
  resolved: { label: "Đã xử lý", type: "green" },
  dismissed: { label: "Không vi phạm", type: "gray" },
};

const FILTERS = [
  ["open", "Chưa xử lý"],
  ["resolved", "Đã xử lý"],
  ["dismissed", "Không vi phạm"],
  ["all", "Tất cả"],
] as const;

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false });
}

export default function ManagerReportsPage() {
  const [status, setStatus] = useState("open");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<EventReportPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<{ report: EventReport; decision: "resolved" | "dismissed" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await listEventReports({ status, search, page, pageSize: PAGE_SIZE }));
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được báo cáo."));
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

  const open = (report: EventReport, decision: "resolved" | "dismissed") => {
    setTarget({ report, decision });
    setNote("");
    setDialogError(null);
  };

  const confirm = async () => {
    if (!target || busy) return;
    if (!note.trim()) {
      setDialogError("Vui lòng nhập ghi chú xử lý.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      await handleEventReport(target.report.id, target.decision, note);
      toastSuccess(target.decision === "resolved" ? "Đã đánh dấu đã xử lý." : "Đã đánh dấu không vi phạm.");
      setTarget(null);
      await load();
    } catch (e) {
      setDialogError(getApiErrorMessage(e, "Không lưu được."));
    } finally {
      setBusy(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <RouteTab tab="reports">
      <div className="animate-slide-up">
        <SectionHeader
          id="Báo cáo"
          title="Báo cáo vi phạm"
          desc="Báo cáo về giải do VĐV đã đăng ký gửi. Chỉ Manager xem được — ban tổ chức không thấy các báo cáo này. Ghi chú xử lý được gửi lại cho VĐV."
          color={C}
        />

        {error ? (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        <Card className="p-4">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Tìm báo cáo</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tiêu đề, nội dung, tên/email người gửi…"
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
            {data ? <span className="text-sm text-muted-foreground">{data.openCount} chưa xử lý</span> : null}
          </div>

          {loading && !data ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải…
            </p>
          ) : !data || data.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Không có báo cáo nào.</p>
          ) : (
            <ul className="space-y-3">
              {data.items.map((report) => {
                const meta = REPORT_STATUS[report.status] ?? { label: report.status, type: "gray" };
                return (
                  <li key={report.id} className="rounded-xl border border-border p-4">
                    <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{report.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {report.eventName} · {REPORT_CATEGORY[report.category] ?? report.category} · {formatDateTime(report.createdAtUtc)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Người gửi: {report.reporterName || "—"} {report.reporterEmail ? `(${report.reporterEmail})` : ""}
                        </p>
                      </div>
                      <Badge label={meta.label} type={meta.type} />
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-foreground">{report.content}</p>
                    {report.evidenceLinks.length > 0 ? (
                      <ul className="mt-2 space-y-1">
                        {report.evidenceLinks.map((link) => (
                          <li key={link}>
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-full items-center gap-1 break-all text-sm text-primary underline-offset-2 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden /> {link}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {report.status === "open" ? (
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => open(report, "dismissed")}>
                          <XCircle className="h-3.5 w-3.5" aria-hidden /> Không vi phạm
                        </Button>
                        <Button type="button" size="sm" className="gap-1" onClick={() => open(report, "resolved")}>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Đã xử lý
                        </Button>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <span className="font-semibold">Ghi chú ({formatDateTime(report.handledAtUtc)}):</span> {report.managerNote}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {data ? (
            <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground">
              <span>
                Trang {data.page}/{totalPages} · {data.total} báo cáo
              </span>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
                  Trước
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>
                  Sau
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Dialog
          open={Boolean(target)}
          onOpenChange={(value) => {
            if (!value && !busy) setTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="text-left">
              <DialogTitle>{target?.decision === "resolved" ? "Đánh dấu đã xử lý" : "Đánh dấu không vi phạm"}</DialogTitle>
              <DialogDescription>{target?.report.title}</DialogDescription>
            </DialogHeader>
            <label className="block text-sm">
              <span className="mb-1 block font-semibold text-foreground">Ghi chú xử lý * (VĐV sẽ thấy)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
                rows={4}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                disabled={busy}
              />
              <span className="mt-1 block text-right text-xs text-muted-foreground">
                {note.length}/{NOTE_MAX}
              </span>
            </label>
            {dialogError ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {dialogError}
              </p>
            ) : null}
            <DialogFooter className="gap-2 sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setTarget(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button type="button" onClick={() => void confirm()} disabled={busy || !note.trim()} className="gap-1">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Lưu
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RouteTab>
  );
}
