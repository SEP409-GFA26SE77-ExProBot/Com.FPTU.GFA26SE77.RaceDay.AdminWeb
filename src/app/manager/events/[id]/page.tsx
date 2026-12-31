"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, ShieldOff, XCircle } from "lucide-react";
import {
  approveSuspensionAppeal,
  declineSuspensionAppeal,
  getManagerSuspension,
  type ManagerSuspensionDetail,
  type SuspensionAppeal,
  type SuspensionRecord,
} from "@/api/admin-events";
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
const NOTE_MAX = 1000;

const EVENT_STATUS: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Sắp mở đăng ký",
  "registration-open": "Đang mở đăng ký",
  closed: "Đã đóng đăng ký",
  "in-progress": "Đang chạy",
  completed: "Đã kết thúc",
  suspended: "Đình chỉ",
  rejected: "Bị từ chối",
  cancelled: "Đã huỷ",
};

const APPEAL_STATUS: Record<string, { label: string; type: string }> = {
  pending: { label: "Chờ xử lý", type: "amber" },
  approved: { label: "Đã chấp nhận", type: "green" },
  declined: { label: "Đã từ chối", type: "rose" },
};

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false });
}

function formatDate(value: string) {
  const [y, m, d] = value.split("-");
  return d && m && y ? `${d}/${m}/${y}` : value;
}

function AppealItem({ appeal }: { appeal: SuspensionAppeal }) {
  const meta = APPEAL_STATUS[appeal.status] ?? { label: appeal.status, type: "gray" };
  return (
    <li className="rounded-xl border border-border p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Gửi lúc {formatDateTime(appeal.submittedAtUtc)}</span>
        <Badge label={meta.label} type={meta.type} />
      </div>
      <p className="whitespace-pre-wrap text-sm text-foreground">{appeal.message}</p>
      {appeal.evidenceLinks.length > 0 ? (
        <ul className="mt-3 space-y-1">
          {appeal.evidenceLinks.map((link) => (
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
      {appeal.status !== "pending" ? (
        <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
          <span className="font-semibold">Quyết định ({formatDateTime(appeal.decidedAtUtc)}):</span>{" "}
          {appeal.decisionNote || "Không có ghi chú."}
        </div>
      ) : null}
    </li>
  );
}

function SuspensionBlock({ record, title }: { record: SuspensionRecord; title: string }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        <Badge label={record.status === "active" ? "Đang đình chỉ" : "Đã gỡ"} type={record.status === "active" ? "rose" : "gray"} />
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Đình chỉ lúc</dt>
          <dd>{formatDateTime(record.suspendedAtUtc)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Trạng thái trước khi đình chỉ</dt>
          <dd>{EVENT_STATUS[record.previousStatus] ?? record.previousStatus}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted-foreground">Lý do đình chỉ</dt>
          <dd className="whitespace-pre-wrap">{record.reason}</dd>
        </div>
        {record.liftedAtUtc ? (
          <div>
            <dt className="text-xs text-muted-foreground">Gỡ đình chỉ lúc</dt>
            <dd>{formatDateTime(record.liftedAtUtc)}</dd>
          </div>
        ) : null}
      </dl>
      {record.appeals.length === 0 ? (
        <p className="text-sm text-muted-foreground">BTC chưa gửi kháng cáo.</p>
      ) : (
        <ul className="space-y-3">
          {record.appeals.map((appeal) => (
            <AppealItem key={appeal.id} appeal={appeal} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ManagerEventSuspensionPage() {
  const params = useParams<{ id: string }>();
  const eventId = params?.id ?? "";
  const [data, setData] = useState<ManagerSuspensionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<"approve" | "decline" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    try {
      setData(await getManagerSuspension(eventId));
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được thông tin đình chỉ."));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const pending = data?.current?.appeals.find((a) => a.status === "pending") ?? null;

  const open = (kind: "approve" | "decline") => {
    setDecision(kind);
    setNote("");
    setDialogError(null);
  };

  const confirm = async () => {
    if (!pending || !decision || busy) return;
    if (decision === "decline" && !note.trim()) {
      setDialogError("Vui lòng nhập lý do từ chối kháng cáo.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      const next =
        decision === "approve"
          ? await approveSuspensionAppeal(pending.id, note)
          : await declineSuspensionAppeal(pending.id, note);
      setData(next);
      setDecision(null);
      toastSuccess(decision === "approve" ? "Đã chấp nhận kháng cáo và gỡ đình chỉ giải." : "Đã từ chối kháng cáo.");
    } catch (e) {
      setDialogError(getApiErrorMessage(e, "Không lưu được quyết định."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <RouteTab tab="events">
      <div className="animate-slide-up space-y-4">
        <Link href="/events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Danh sách giải
        </Link>
        <SectionHeader
          id="Kháng cáo"
          title={data?.eventName ?? "Chi tiết đình chỉ"}
          desc="Xem lý do đình chỉ và giải trình của BTC. Chấp nhận kháng cáo sẽ gỡ đình chỉ và khôi phục trạng thái trước đó của giải; từ chối thì giải vẫn bị đình chỉ và BTC có thể gửi kháng cáo mới."
          color={C}
        />

        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        {loading && !data ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải…
          </p>
        ) : data ? (
          <>
            <Card className="p-4">
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Trạng thái giải</dt>
                  <dd className="mt-1">
                    <Badge label={EVENT_STATUS[data.status] ?? data.status} type={data.status === "suspended" ? "rose" : "green"} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Ngày · Địa điểm</dt>
                  <dd>
                    {formatDate(data.date)} · {data.location}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Ban tổ chức</dt>
                  <dd>{data.organizerName}</dd>
                  <dd className="text-xs text-muted-foreground">
                    {data.organizerEmail} · {data.organizerPhone}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">VĐV đã đăng ký</dt>
                  <dd className="tabular-nums">{data.activeRunners}</dd>
                </div>
              </dl>
            </Card>

            {data.current ? (
              <Card className="space-y-4 p-4">
                <SuspensionBlock record={data.current} title="Lần đình chỉ hiện tại" />
                {pending ? (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Button type="button" variant="outline" onClick={() => open("decline")} className="gap-1">
                      <XCircle className="h-4 w-4" aria-hidden /> Decline
                    </Button>
                    <Button type="button" onClick={() => open("approve")} className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700">
                      <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve · Gỡ đình chỉ
                    </Button>
                  </div>
                ) : (
                  <p className="border-t border-border pt-4 text-sm text-muted-foreground">
                    Không có kháng cáo đang chờ. Giải chỉ được gỡ đình chỉ khi chấp nhận một kháng cáo của BTC.
                  </p>
                )}
              </Card>
            ) : (
              <Card className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                <ShieldOff className="h-4 w-4" aria-hidden /> Giải hiện không bị đình chỉ.
              </Card>
            )}

            {data.history.length > 0 ? (
              <Card className="space-y-6 p-4">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Lịch sử đình chỉ</h2>
                {data.history.map((record) => (
                  <SuspensionBlock key={record.id} record={record} title={`Đình chỉ ${formatDateTime(record.suspendedAtUtc)}`} />
                ))}
              </Card>
            ) : null}
          </>
        ) : null}

        <Dialog
          open={decision !== null}
          onOpenChange={(value) => {
            if (!value && !busy) setDecision(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="text-left">
              <DialogTitle>{decision === "approve" ? "Chấp nhận kháng cáo" : "Từ chối kháng cáo"}</DialogTitle>
              <DialogDescription>{data?.eventName}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-1 text-sm">
              <p className="text-muted-foreground">
                {decision === "approve"
                  ? `Giải sẽ được gỡ đình chỉ và trở về trạng thái «${EVENT_STATUS[data?.current?.previousStatus ?? ""] ?? data?.current?.previousStatus ?? ""}».`
                  : "Giải vẫn bị đình chỉ. BTC thấy lý do từ chối và có thể gửi kháng cáo mới."}
              </p>
              <label className="block">
                <span className="mb-1 block font-semibold text-foreground">
                  {decision === "approve" ? "Ghi chú (không bắt buộc)" : "Lý do từ chối *"}
                </span>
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
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {dialogError}
                </p>
              ) : null}
            </div>
            <DialogFooter className="gap-2 sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setDecision(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                type="button"
                onClick={() => void confirm()}
                disabled={busy || (decision === "decline" && !note.trim())}
                className={decision === "approve" ? "gap-1 bg-emerald-600 text-white hover:bg-emerald-700" : "gap-1 bg-red-600 text-white hover:bg-red-700"}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {decision === "approve" ? "Gỡ đình chỉ" : "Từ chối"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RouteTab>
  );
}
