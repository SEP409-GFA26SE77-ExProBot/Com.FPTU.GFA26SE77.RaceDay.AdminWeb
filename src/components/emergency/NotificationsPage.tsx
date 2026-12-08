"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Bell,
  Flag,
  PackageX,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  UserX,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  OPS_NOTIFICATION_LABELS,
  listOpsNotifications,
  type OpsNotification,
  type OpsNotificationList,
  type OpsNotificationType,
} from "@/api/ops-notifications";
import { useCutoffWarningFeed } from "@/stores/cutoff-warning-store";
import { getApiErrorMessage } from "@/lib/error";
import { cn } from "@/lib/utils";
import EmergencyWarningsPage, { LiveIndicator } from "./EmergencyWarningsPage";
import { formatAgo, formatClock } from "./format";

type Tab = "all" | "cutoff" | OpsNotificationType;

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "cutoff", label: "Cut-off" },
  { value: "KitNotReceived", label: "Chưa nhận kit" },
  { value: "RunnerDns", label: "DNS" },
  { value: "RunnerDnf", label: "DNF" },
  { value: "RunnerDq", label: "DQ" },
  { value: "BroomArrived", label: "Xe chốt đoàn" },
];

const PAGE_SIZE = 30;

const TYPE_STYLE: Record<OpsNotificationType, { icon: typeof Bell; tone: string }> = {
  KitNotReceived: { icon: PackageX, tone: "bg-amber-50 text-amber-700 ring-amber-200" },
  RunnerDns: { icon: UserX, tone: "bg-rose-50 text-rose-700 ring-rose-200" },
  RunnerDnf: { icon: Flag, tone: "bg-rose-50 text-rose-700 ring-rose-200" },
  RunnerDq: { icon: Ban, tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  BroomArrived: { icon: Truck, tone: "bg-sky-50 text-sky-700 ring-sky-200" },
};

/**
 * Race-staff «Thông báo»: everything the server reports on race day for the staff member's events —
 * cut-off warnings (own tab, with dismiss), runners reporting the kit was not received, DNS / DNF / DQ
 * (manual, broom wagon, or automatic after the gun) and broom wagon arrivals. Live over the shared SSE stream.
 */
export default function NotificationsPage() {
  const [tab, setTab] = useState<Tab>("all");
  const connected = useCutoffWarningFeed((s) => s.connected);
  const resync = useCutoffWarningFeed((s) => s.resync);

  return (
    <RouteTab tab="notifications">
      <div className="space-y-5" lang="vi">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-600">Ngày đua</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Thông báo</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Cảnh báo cut-off, VĐV báo chưa nhận kit, VĐV DNS / DNF / DQ và xe chốt đoàn của các giải bạn được phân
              công. Cập nhật trực tiếp từ máy chủ.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LiveIndicator connected={connected} />
            <Button variant="outline" size="sm" onClick={resync} aria-label="Làm mới thông báo">
              <RefreshCw className="size-4" aria-hidden="true" />
              Làm mới
            </Button>
          </div>
        </header>

        <div role="tablist" aria-label="Loại thông báo" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "min-h-9 rounded-md px-3 text-sm font-medium transition-colors",
                tab === t.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "cutoff" ? <EmergencyWarningsPage embedded /> : <OpsFeed key={tab} type={tab === "all" ? undefined : tab} />}
      </div>
    </RouteTab>
  );
}

function OpsFeed({ type }: { type?: OpsNotificationType }) {
  const [eventId, setEventId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OpsNotificationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const version = useCutoffWarningFeed((s) => s.version);
  const freshIds = useCutoffWarningFeed((s) => s.freshIds);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      listOpsNotifications({ eventId: eventId || undefined, type, search: search || undefined, page, pageSize: PAGE_SIZE })
        .then((result) => {
          if (!active) return;
          setData(result);
          setError(null);
        })
        .catch((err) => {
          if (active) setError(getApiErrorMessage(err, "Không tải được thông báo."));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, version > 0 ? 250 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [eventId, type, search, page, reload, version]);

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      {!type ? (
        <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          Cảnh báo cut-off nằm ở tab «Cut-off» (có thao tác gỡ khỏi danh sách).
        </p>
      ) : null}

      <section aria-label="Bộ lọc" className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="ops-event">Giải</label>
        <select
          id="ops-event"
          value={eventId}
          onChange={(e) => {
            setLoading(true);
            setEventId(e.target.value);
            setPage(1);
          }}
          className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm sm:w-64"
        >
          <option value="">Tất cả giải của tôi</option>
          {(data?.events ?? []).map((e) => (
            <option key={e.eventId} value={e.eventId}>{e.eventName}</option>
          ))}
        </select>
        <div className="relative min-w-0 sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm BIB, tên, nội dung"
            aria-label="Tìm thông báo"
            className="pl-9"
          />
        </div>
      </section>

      <section aria-label="Danh sách thông báo" className="overflow-hidden rounded-xl border bg-card">
        {error && data ? (
          <div role="alert" className="flex items-center justify-between gap-3 border-b bg-destructive/10 px-4 py-2 text-sm">
            <span>{error} Đang hiển thị danh sách tải gần nhất.</span>
            <Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Thử lại</Button>
          </div>
        ) : null}

        {loading && !data ? (
          <ul className="divide-y" aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex gap-3 px-4 py-3">
                <div className="size-9 animate-pulse rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                </div>
              </li>
            ))}
          </ul>
        ) : error && !data ? (
          <div role="alert" className="mx-auto flex max-w-sm flex-col items-center gap-3 py-10 text-center">
            <AlertTriangle className="size-6 text-destructive" aria-hidden="true" />
            <p className="text-sm">{error}</p>
            <Button size="sm" onClick={() => setReload((x) => x + 1)}>Thử lại</Button>
          </div>
        ) : data && data.items.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <ShieldCheck className="size-8 text-emerald-500" aria-hidden="true" />
            <p className="font-medium text-foreground">Chưa có thông báo</p>
            <p className="text-sm">
              {search || eventId ? "Không có thông báo nào khớp với bộ lọc." : "Thông báo mới sẽ hiện ở đây ngay khi máy chủ gửi."}
            </p>
          </div>
        ) : (
          <ul className={cn("divide-y", loading && "opacity-60")}>
            {data?.items.map((item) => (
              <NotificationRow key={item.id} item={item} now={now} fresh={freshIds.includes(item.id)} />
            ))}
          </ul>
        )}

        {data && data.total > data.pageSize ? (
          <nav aria-label="Phân trang" className="flex items-center justify-between border-t px-4 py-2 text-sm">
            <span className="text-muted-foreground">Trang {page}/{pageCount}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((p) => p - 1); }}>Trước</Button>
              <Button size="sm" variant="outline" disabled={page >= pageCount || loading} onClick={() => { setLoading(true); setPage((p) => p + 1); }}>Sau</Button>
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function NotificationRow({ item, now, fresh }: { item: OpsNotification; now: number; fresh: boolean }) {
  const style = TYPE_STYLE[item.type] ?? { icon: Bell, tone: "bg-slate-100 text-slate-700 ring-slate-200" };
  const Icon = style.icon;
  return (
    <li className={cn("flex gap-3 px-4 py-3", fresh && "bg-amber-50/60 dark:bg-amber-500/10")}>
      <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ring-1", style.tone)}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm font-semibold">{OPS_NOTIFICATION_LABELS[item.type] ?? item.type}</p>
          {fresh ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">Mới</span>
          ) : null}
        </div>
        {item.bibNumber || item.runnerName ? (
          <p className="text-sm">
            {item.bibNumber ? <span className="font-mono font-bold text-orange-600">BIB {item.bibNumber}</span> : null}
            {item.runnerName ? <span> · {item.runnerName}</span> : null}
            {item.distanceName ? <span className="text-muted-foreground"> · {item.distanceName}</span> : null}
          </p>
        ) : null}
        {item.detail ? <p className="mt-0.5 break-words text-sm text-muted-foreground">{item.detail}</p> : null}
        <p className="mt-1 text-xs text-muted-foreground">{item.eventName}</p>
      </div>
      <div className="shrink-0 text-right text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{formatClock(item.occurredAtUtc)}</p>
        <p>{formatAgo(item.occurredAtUtc, now)}</p>
      </div>
    </li>
  );
}
