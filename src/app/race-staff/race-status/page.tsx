"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search, Send } from "lucide-react";
import { listMyStaffAssignments, type StaffAssignmentDto } from "@/api/check-in";
import {
  listRaceStatusEntries,
  lookupRaceStatusRunner,
  recordRaceStatus,
  type RaceDecision,
  type RaceStatusEntry,
  type RaceStatusRunner,
} from "@/api/race-status";
import { Badge, Button, Card, SectionHeader } from "@/components/ui";
import { RouteTab } from "@/context/ActiveTabContext";
import { getApiErrorMessage } from "@/lib/error";
import { isActiveRaceStaffAssignment } from "@/lib/staff-assignment";
import { toastSuccess } from "@/lib/toast";

const C = "#ef4444";
const REASON_MAX = 1000;
const BIB_MAX = 20;
const LOOKUP_DELAY_MS = 400;

const DECISIONS: { code: RaceDecision; label: string; desc: string; color: string; badge: string }[] = [
  { code: "dns", label: "DNS", desc: "Không xuất phát", color: "#6366f1", badge: "cyan" },
  { code: "dnf", label: "DNF", desc: "Không về đích", color: "#f59e0b", badge: "amber" },
  { code: "dq", label: "DQ", desc: "Bị loại", color: "#ef4444", badge: "rose" },
];

const RACE_STATUS_LABEL: Record<string, string> = {
  not_started: "Chưa xuất phát",
  running: "Đang chạy",
  finished: "Đã về đích",
  dns: "DNS",
  dnf: "DNF",
  dq: "DQ",
};

const SOURCE_LABEL: Record<string, string> = {
  manual: "",
  auto: "Tự động",
  simulation: "Giả lập",
};

/** Same rules as the server: DNS before the start mat, DNF while running, DQ any time; no reversal. */
function decisionBlockedReason(current: string, decision: RaceDecision): string | null {
  if (current === "dns" || current === "dnf" || current === "dq") return "VĐV đã có quyết định, không đổi được.";
  if (decision === "dns" && current !== "not_started" && current !== "running") return "Chỉ đánh DNS khi VĐV chưa xuất phát.";
  if (decision === "dnf" && current !== "running") return "Chỉ đánh DNF khi VĐV đang chạy.";
  return null;
}

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hour12: false });
}

export default function RaceStaffRaceStatusPage() {
  const [assignments, setAssignments] = useState<StaffAssignmentDto[]>([]);
  const [eventId, setEventId] = useState("");
  const [bib, setBib] = useState("");
  const [runner, setRunner] = useState<RaceStatusRunner | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [decision, setDecision] = useState<RaceDecision | null>(null);
  const [reason, setReason] = useState("");
  const [entries, setEntries] = useState<RaceStatusEntry[]>([]);
  const [filter, setFilter] = useState<"all" | RaceDecision>("all");
  const [search, setSearch] = useState("");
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
        setError(getApiErrorMessage(e, "Không tải được giải được phân công."));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadEntries = useCallback(async (id: string) => {
    setLoading(true);
    try {
      setEntries(await listRaceStatusEntries(id));
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được danh sách đã ghi nhận."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!eventId) return;
    const timer = window.setTimeout(() => void loadEntries(eventId), 0);
    return () => window.clearTimeout(timer);
  }, [eventId, loadEntries]);

  // Auto lookup "BIB-Họ tên" shortly after the staff stops typing.
  useEffect(() => {
    const value = bib.trim();
    if (!eventId || !value) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLookingUp(true);
      void lookupRaceStatusRunner(eventId, value)
        .then((found) => {
          if (!active) return;
          setRunner(found);
          setLookupError(null);
        })
        .catch((e) => {
          if (!active) return;
          setRunner(null);
          setLookupError(getApiErrorMessage(e, `Không tìm thấy BIB ${value}.`));
        })
        .finally(() => {
          if (active) setLookingUp(false);
        });
    }, LOOKUP_DELAY_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [bib, eventId]);

  const changeBib = (value: string) => {
    setBib(value.slice(0, BIB_MAX));
    setRunner(null);
    setLookupError(null);
    setDecision(null);
    setFormError(null);
  };

  const changeEvent = (value: string) => {
    setEventId(value);
    changeBib("");
    setReason("");
  };

  const submit = async () => {
    if (sending) return;
    if (!runner) return setFormError("Nhập BIB hợp lệ trước.");
    if (!decision) return setFormError("Chọn DNS, DNF hoặc DQ.");
    if (!reason.trim()) return setFormError("Nhập lý do.");
    const blocked = decisionBlockedReason(runner.raceStatus, decision);
    if (blocked) return setFormError(blocked);
    setSending(true);
    setFormError(null);
    try {
      const saved = await recordRaceStatus({ eventId, bib: runner.bibNumber, status: decision, reason });
      toastSuccess(`Đã ghi nhận ${saved.raceStatus.toUpperCase()} cho ${saved.label}.`);
      changeBib("");
      setReason("");
      await loadEntries(eventId);
    } catch (e) {
      setFormError(getApiErrorMessage(e, "Ghi nhận thất bại."));
    } finally {
      setSending(false);
    }
  };

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: entries.length, dns: 0, dnf: 0, dq: 0 };
    for (const entry of entries) result[entry.raceStatus] = (result[entry.raceStatus] ?? 0) + 1;
    return result;
  }, [entries]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(
      (entry) =>
        (filter === "all" || entry.raceStatus === filter) && (!q || entry.label.toLowerCase().includes(q)),
    );
  }, [entries, filter, search]);

  return (
    <RouteTab tab="race-status">
      <div className="animate-slide-up space-y-4">
        <SectionHeader
          id="DNS/DNF/DQ"
          title="Ghi nhận DNS/DNF/DQ"
          desc="Nhập BIB, chọn trạng thái và ghi lý do. Quyết định được lưu ngay, báo cho BTC và không đảo ngược được."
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
              <h2 className="text-sm font-bold text-foreground">Ghi nhận mới</h2>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Giải</span>
                <select
                  value={eventId}
                  onChange={(e) => changeEvent(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  {assignments.map((a) => (
                    <option key={a.eventId} value={a.eventId}>
                      {a.eventName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-semibold">BIB *</span>
                <input
                  value={bib}
                  onChange={(e) => changeBib(e.target.value)}
                  placeholder="VD: 1024"
                  inputMode="numeric"
                  autoComplete="off"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-lg font-bold tracking-wide"
                />
              </label>
              <div className="min-h-[44px] rounded-xl border border-dashed border-border px-3 py-2 text-sm" aria-live="polite">
                {!bib.trim() ? (
                  <span className="text-muted-foreground">Nhập BIB để tra VĐV.</span>
                ) : lookingUp ? (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tra BIB…
                  </span>
                ) : runner ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-foreground">{runner.label}</span>
                    <Badge label={RACE_STATUS_LABEL[runner.raceStatus] ?? runner.raceStatus} type="gray" />
                  </div>
                ) : lookupError ? (
                  <span className="text-red-700">{lookupError}</span>
                ) : null}
              </div>

              <div>
                <span className="mb-1 block text-sm font-semibold">Trạng thái *</span>
                <div className="grid grid-cols-3 gap-2">
                  {DECISIONS.map((d) => {
                    const blocked = runner ? decisionBlockedReason(runner.raceStatus, d.code) : "Nhập BIB trước.";
                    const selected = decision === d.code;
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() => setDecision(d.code)}
                        disabled={!!blocked}
                        title={blocked ?? d.desc}
                        aria-pressed={selected}
                        className="rounded-xl border-2 px-2 py-3 text-center transition disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          borderColor: selected ? d.color : `${d.color}40`,
                          background: selected ? `${d.color}26` : `${d.color}0d`,
                        }}
                      >
                        <span className="block text-base font-black" style={{ color: d.color }}>
                          {d.label}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">{d.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block text-sm">
                <span className="mb-1 block font-semibold">Lý do *</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
                  rows={4}
                  placeholder="VD: Bỏ cuộc tại CP2 vì chấn thương, cắt đường tại km 7…"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
                <span className="mt-1 block text-right text-xs text-muted-foreground">
                  {reason.length}/{REASON_MAX}
                </span>
              </label>

              {formError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {formError}
                </p>
              ) : null}
              <Button
                type="button"
                onClick={() => void submit()}
                disabled={sending || !runner || !decision || !reason.trim()}
                className="w-full gap-1"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                Xác nhận
              </Button>
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-foreground">Đã ghi nhận trong giải</h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  onClick={() => eventId && void loadEntries(eventId)}
                  disabled={loading}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden /> Tải lại
                </Button>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {(["all", "dns", "dnf", "dq"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    aria-pressed={filter === key}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      filter === key ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground"
                    }`}
                  >
                    {key === "all" ? "Tất cả" : key.toUpperCase()} ({counts[key] ?? 0})
                  </button>
                ))}
                <label className="relative ml-auto min-w-[160px] flex-1 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" aria-hidden />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm BIB hoặc tên"
                    aria-label="Tìm BIB hoặc tên"
                    className="w-full rounded-xl border border-border bg-background py-1.5 pl-8 pr-3 text-sm"
                  />
                </label>
              </div>
              {loading ? (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải…
                </p>
              ) : visible.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {entries.length === 0 ? "Chưa có trường hợp nào trong giải này." : "Không có trường hợp phù hợp."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {visible.map((entry, index) => {
                    const meta = DECISIONS.find((d) => d.code === entry.raceStatus);
                    const source = SOURCE_LABEL[entry.source] ?? entry.source;
                    const by = entry.changedByMe ? "Bạn" : entry.changedByName;
                    return (
                      <li key={`${entry.label}-${entry.changedAtUtc}-${index}`} className="rounded-xl border border-border p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">{entry.label}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateTime(entry.changedAtUtc)}
                              {source ? ` · ${source}` : by ? ` · ${by}` : ""}
                            </p>
                          </div>
                          <Badge label={meta?.label ?? entry.raceStatus.toUpperCase()} type={meta?.badge ?? "gray"} />
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{entry.reason}</p>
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
