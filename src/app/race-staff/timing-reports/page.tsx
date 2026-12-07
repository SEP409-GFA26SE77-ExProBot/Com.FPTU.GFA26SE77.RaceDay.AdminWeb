"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { listMyStaffAssignments, type StaffAssignmentDto } from "@/api/check-in";
import { getCoordinatorMapEvent } from "@/api/coordinator-map";
import { createTimingReport, listMyTimingReports, type TimingReport } from "@/api/timing-reports";
import { Badge, Button, Card, SectionHeader } from "@/components/ui";
import { RouteTab } from "@/context/ActiveTabContext";
import { getApiErrorMessage } from "@/lib/error";
import { isActiveRaceStaffAssignment } from "@/lib/staff-assignment";
import { toastSuccess } from "@/lib/toast";

const C = "#0ea5e9";
const TITLE_MAX = 200;
const CONTENT_MAX = 2000;

type DistanceOption = { id: string; label: string };

const STATUS: Record<string, { label: string; type: string }> = {
  pending: { label: "Chờ BTC phản hồi", type: "amber" },
  accepted: { label: "BTC đã chấp nhận", type: "green" },
  rejected: { label: "BTC đã từ chối", type: "gray" },
};

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false });
}

export default function RaceStaffTimingReportsPage() {
  const [assignments, setAssignments] = useState<StaffAssignmentDto[]>([]);
  const [eventId, setEventId] = useState("");
  const [distances, setDistances] = useState<DistanceOption[]>([]);
  const [distanceId, setDistanceId] = useState("");
  const [bib, setBib] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [links, setLinks] = useState("");
  const [reports, setReports] = useState<TimingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listMyStaffAssignments()
      .then((rows) => {
        if (!active) return;
        const usable = rows.filter(isActiveRaceStaffAssignment);
        setAssignments(usable);
        setEventId(usable[0]?.eventId ?? "");
        if (usable.length === 0) setLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadReports = useCallback(async (id: string) => {
    setLoading(true);
    try {
      setReports(await listMyTimingReports(id));
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được báo cáo đã gửi."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    void getCoordinatorMapEvent(eventId)
      .then((event) => {
        if (!active) return;
        const options = (event.distances ?? [])
          .filter((d) => d.id)
          .map((d) => ({ id: d.id as string, label: [d.type, d.name].filter(Boolean).join(" · ") }));
        setDistances(options);
        setDistanceId(options[0]?.id ?? "");
      })
      .catch(() => {
        if (active) setDistances([]);
      });
    const timer = window.setTimeout(() => void loadReports(eventId), 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [eventId, loadReports]);

  const submit = async () => {
    if (sending) return;
    const evidence = links
      .split(/\s+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!distanceId) return setFormError("Chọn cự ly.");
    if (!title.trim()) return setFormError("Nhập tiêu đề.");
    if (!content.trim()) return setFormError("Mô tả lỗi thời gian.");
    if (evidence.length > 5) return setFormError("Tối đa 5 link minh chứng.");
    if (evidence.some((l) => !/^https?:\/\//i.test(l))) return setFormError("Link minh chứng phải bắt đầu bằng http:// hoặc https://.");
    setSending(true);
    setFormError(null);
    try {
      await createTimingReport(eventId, { distanceId, bibNumber: bib, title, content, evidenceLinks: evidence });
      toastSuccess("Đã gửi báo lỗi cho ban tổ chức.");
      setBib("");
      setTitle("");
      setContent("");
      setLinks("");
      await loadReports(eventId);
    } catch (e) {
      setFormError(getApiErrorMessage(e, "Gửi thất bại."));
    } finally {
      setSending(false);
    }
  };

  return (
    <RouteTab tab="timing-reports">
      <div className="animate-slide-up space-y-4">
        <SectionHeader
          id="Báo lỗi"
          title="Báo lỗi thời gian"
          desc="Gửi cho ban tổ chức khi thấy giờ chip, thảm đo hoặc kết quả của VĐV có vấn đề. Báo cáo vào trang khiếu nại của BTC và được BTC phản hồi tại đó."
          color={C}
        />

        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        {!loading && assignments.length === 0 && !error ? (
          <Card className="p-4 text-sm text-muted-foreground">Bạn chưa được phân công Race-staff ở giải nào đang hoạt động.</Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
            <Card className="space-y-3 p-4">
              <h2 className="text-sm font-bold text-foreground">Gửi báo lỗi mới</h2>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Giải</span>
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  {assignments.map((a) => (
                    <option key={a.eventId} value={a.eventId}>
                      {a.eventName}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold">Cự ly *</span>
                  <select
                    value={distanceId}
                    onChange={(e) => setDistanceId(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  >
                    {distances.length === 0 ? <option value="">Không tải được cự ly</option> : null}
                    {distances.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold">BIB (nếu có)</span>
                  <input
                    value={bib}
                    onChange={(e) => setBib(e.target.value.slice(0, 20))}
                    placeholder="VD: 1024"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Tiêu đề *</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, TITLE_MAX))}
                  placeholder="VD: Thảm CP2 ghi giờ chậm"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Mô tả *</span>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value.slice(0, CONTENT_MAX))}
                  rows={5}
                  placeholder="Lỗi gì, từ lúc nào, ảnh hưởng những VĐV nào…"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
                <span className="mt-1 block text-right text-xs text-muted-foreground">
                  {content.length}/{CONTENT_MAX}
                </span>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Link minh chứng (không bắt buộc, tối đa 5)</span>
                <textarea
                  value={links}
                  onChange={(e) => setLinks(e.target.value)}
                  rows={2}
                  placeholder="Mỗi link một dòng (ảnh, video trên Drive…)"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
              </label>
              {formError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {formError}
                </p>
              ) : null}
              <Button type="button" onClick={() => void submit()} disabled={sending || !eventId} className="w-full gap-1">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                Gửi cho ban tổ chức
              </Button>
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-foreground">Đã gửi</h2>
                <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => eventId && void loadReports(eventId)} disabled={loading}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden /> Tải lại
                </Button>
              </div>
              {loading ? (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải…
                </p>
              ) : reports.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Chưa gửi báo lỗi nào cho giải này.</p>
              ) : (
                <ul className="space-y-3">
                  {reports.map((r) => {
                    const meta = STATUS[r.status.toLowerCase()] ?? { label: r.status, type: "gray" };
                    return (
                      <li key={r.id} className="rounded-xl border border-border p-3">
                        <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">{r.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.distanceName}
                              {r.bibNumber ? ` · BIB ${r.bibNumber}` : ""} · {formatDateTime(r.createdAtUtc)}
                            </p>
                          </div>
                          <Badge label={meta.label} type={meta.type} />
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-foreground">{r.content}</p>
                        {r.responseContent ? (
                          <div className="mt-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                            <span className="font-semibold">BTC phản hồi:</span> {r.responseContent}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>
    </RouteTab>
  );
}
