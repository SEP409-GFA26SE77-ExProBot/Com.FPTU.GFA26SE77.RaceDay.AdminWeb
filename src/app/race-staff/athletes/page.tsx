"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Clock, HeartPulse, MapPin, Phone,
  RefreshCw, Search, Users, X,
} from "lucide-react";
import {
  getEmergencyContact, listEventRegistrations,
  type StaffRegistration, type EmergencyContact, type StaffAssignmentDto,
} from "@/api/check-in";
import { useStaffEvent } from "@/context/StaffEventContext";
import KitPhotoViewer from "@/components/sections/KitPhotoViewer";
import { SectionHeader } from "@/components/ui";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mediaOpenUrl } from "@/lib/media-url";
import { RouteTab } from "@/context/ActiveTabContext";
import { getApiErrorMessage } from "@/lib/error";
import { staffEventDateLabel } from "@/lib/staff-assignment";
import { cn } from "@/lib/utils";

const select = "h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm";
const pageSize = 50;

type CheckInFilter = "all" | "in" | "out";

function formatDate(value?: string | null) {
  return value?.slice(0, 10).split("-").reverse().join("/");
}

function eventLabel(event: StaffAssignmentDto) {
  return [event.eventName, staffEventDateLabel(event)].filter(Boolean).join(" · ");
}

export default function AthletesPage() {
  // Giải đang làm việc: chọn ở thanh trên, dùng chung mọi trang.
  const { assignments: events, selected: current, eventId, select: setEventId, loading, error: loadError, reload } = useStaffEvent();
  const error = loadError ?? (!loading && events.length === 0 ? "Bạn chưa được phân công giải nào." : "");
  const stations = current?.stations?.map((s) => s.stationLabel).filter(Boolean).join(", ")
    || current?.stationLabel;

  return (
    <RouteTab tab="athletes">
      <div className="space-y-4" lang="vi">
        <SectionHeader id="Tại điểm" title="Danh sách VĐV" color="#0ea5e9"
          desc="Tra cứu VĐV theo BIB hoặc họ tên, xem hồ sơ và số liên hệ khẩn cấp." />
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-10 text-center text-sm">
            <AlertTriangle className="size-6 text-amber-500" aria-hidden="true" />
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              <RefreshCw aria-hidden="true" />Thử lại
            </Button>
          </div>
        ) : current ? (
          <>
            <section aria-label="Giải đấu" className="flex flex-col gap-3 rounded-xl border bg-card p-3 text-sm lg:flex-row lg:items-center">
              <label htmlFor="athlete-event" className="sr-only">Chọn giải đấu</label>
              {events.length > 1 ? (
                <select id="athlete-event" className={cn(select, "font-medium lg:w-80")} value={eventId}
                  onChange={(e) => setEventId(e.target.value)}>
                  {events.map((item) => <option key={item.eventId} value={item.eventId}>{eventLabel(item)}</option>)}
                </select>
              ) : (
                <p className="px-1 font-semibold">{current.eventName}</p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-muted-foreground">
                {current.eventDate && <Meta icon={CalendarDays}>{formatDate(current.eventDate)}</Meta>}
                {current.startTime && <Meta icon={Clock}>Xuất phát {current.startTime.slice(0, 5)}</Meta>}
                {stations && <Meta icon={MapPin}>Trạm phụ trách: {stations}</Meta>}
              </div>
              {events.length > 1 && (
                <span className="px-1 text-xs text-muted-foreground lg:ml-auto lg:whitespace-nowrap">{events.length} giải được phân công</span>
              )}
            </section>
            <Roster key={eventId} eventId={eventId} />
          </>
        ) : <RosterSkeleton />}
      </div>
    </RouteTab>
  );
}

function Meta({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />{children}
    </span>
  );
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

const bibOrder = new Intl.Collator("vi", { numeric: true });

function compareRunners(a: StaffRegistration, b: StaffRegistration) {
  const bibA = a.bibNumber?.trim(), bibB = b.bibNumber?.trim();
  if (bibA && bibB) return bibOrder.compare(bibA, bibB);
  if (bibA || bibB) return bibA ? -1 : 1;
  return bibOrder.compare(a.fullName, b.fullName);
}

function hasMedical(runner: StaffRegistration) {
  return !!runner.medicalCodes?.some((code) => code !== "none");
}

function Roster({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<StaffRegistration[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [distance, setDistance] = useState("");
  const [checkIn, setCheckIn] = useState<CheckInFilter>("all");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<{ runner: StaffRegistration; emergency: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    listEventRegistrations(eventId).then((items) => {
      if (active) setRows([...items].sort(compareRunners));
    }).catch((e) => {
      if (active) setError(getApiErrorMessage(e, "Không tải được danh sách VĐV."));
    });
    return () => { active = false; };
  }, [eventId, revision]);

  const distances = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows ?? []) map.set(r.distanceId, r.distanceLabel || "Chưa có cự ly");
    return [...map].sort((a, b) => bibOrder.compare(a[1], b[1]));
  }, [rows]);

  const term = normalize(query.trim());
  const inDistance = (rows ?? []).filter((r) => !distance || r.distanceId === distance);
  const checkedIn = inDistance.filter((r) => r.checkedInAtUtc).length;
  const matches = inDistance.filter((r) =>
    (checkIn === "all" || (checkIn === "in") === !!r.checkedInAtUtc)
    && (!term || normalize([r.bibNumber, r.fullName].join(" ")).includes(term)));
  const pages = Math.ceil(matches.length / pageSize);
  const filtered = !!term || !!distance || checkIn !== "all";

  function goTo(index: number) {
    setSelected(null);
    setPage(index);
  }
  function clearFilters() {
    setQuery(""); setDistance(""); setCheckIn("all"); goTo(0);
  }

  const counts: { value: CheckInFilter; label: string; count: number }[] = [
    { value: "all", label: "Tất cả", count: inDistance.length },
    { value: "in", label: "Đã check-in", count: checkedIn },
    { value: "out", label: "Chưa check-in", count: inDistance.length - checkedIn },
  ];

  return (
    <section aria-label="Danh sách VĐV" className="overflow-hidden rounded-xl border bg-card text-card-foreground">
      <div className="flex flex-col gap-3 border-b p-3 xl:flex-row xl:items-center">
        <div role="radiogroup" aria-label="Trạng thái check-in" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 xl:shrink-0">
          {counts.map((item) => (
            <button key={item.value} type="button" role="radio" aria-checked={checkIn === item.value}
              disabled={!rows}
              onClick={() => { setCheckIn(item.value); goTo(0); }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-x-1.5 rounded-md px-2 py-1.5 text-sm leading-tight transition-colors disabled:cursor-default sm:flex-row sm:whitespace-nowrap sm:px-3",
                checkIn === item.value ? "bg-background font-semibold shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}>
              {item.label}
              {rows && <span className="tabular-nums text-xs text-muted-foreground">{item.count}</span>}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row xl:justify-end">
          {distances.length > 1 && (
            <>
              <label htmlFor="athlete-distance" className="sr-only">Cự ly</label>
              <select id="athlete-distance" className={cn(select, "sm:w-44")} value={distance}
                onChange={(e) => { setDistance(e.target.value); goTo(0); }}>
                <option value="">Tất cả cự ly</option>
                {distances.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </>
          )}
          <div className="relative min-w-0 flex-1 xl:max-w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input className="pl-9" type="search" placeholder="Tìm theo BIB hoặc họ tên"
              aria-label="Tìm theo BIB hoặc họ tên" value={query}
              onChange={(e) => { setQuery(e.target.value); goTo(0); }} />
          </div>
          <Button variant="outline" size="icon" className="hidden size-10 shrink-0 sm:inline-flex"
            aria-label="Làm mới danh sách" title="Làm mới danh sách" disabled={!rows && !error}
            onClick={() => { goTo(0); setRows(null); setError(""); setRevision(revision + 1); }}>
            <RefreshCw aria-hidden="true" />
          </Button>
        </div>
      </div>

      {rows && (
        <p className="sr-only" aria-live="polite">{matches.length} trên {rows.length} VĐV</p>
      )}

      {error ? (
        <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm">
          <AlertTriangle className="size-6 text-destructive" aria-hidden="true" />
          <p>{error}</p>
          <Button variant="outline" size="sm" onClick={() => { setError(""); setRevision(revision + 1); }}>
            <RefreshCw aria-hidden="true" />Thử lại
          </Button>
        </div>
      ) : !rows ? (
        <RosterRows />
      ) : !matches.length ? (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
          <Users className="size-8" aria-hidden="true" />
          <p className="font-medium text-foreground">{rows.length ? "Không tìm thấy VĐV phù hợp" : "Chưa có đăng ký"}</p>
          {filtered && rows.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearFilters}><X aria-hidden="true" />Xóa bộ lọc</Button>
          )}
        </div>
      ) : (
        <>
          <div aria-hidden="true" className="hidden grid-cols-[6.5rem_minmax(0,1fr)_9rem_10rem_11rem] gap-3 border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
            <span>BIB</span><span>Vận động viên</span><span>Đăng ký</span><span>Check-in</span><span className="text-right">Thao tác</span>
          </div>
          <ul>
            {matches.slice(page * pageSize, (page + 1) * pageSize).map((runner) => (
              <RosterRow key={runner.id} runner={runner}
                open={(emergency) => setSelected({ runner, emergency })} />
            ))}
          </ul>
        </>
      )}

      {selected && <Profile eventId={eventId} {...selected} close={() => setSelected(null)} />}

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-between gap-3 border-t px-4 py-2 text-sm">
          <span className="tabular-nums text-muted-foreground">
            {page * pageSize + 1}–{Math.min((page + 1) * pageSize, matches.length)} / {matches.length} VĐV
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!page} onClick={() => goTo(page - 1)}>
              <ChevronLeft aria-hidden="true" />Trước
            </Button>
            <span className="tabular-nums">{page + 1}/{pages}</span>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => goTo(page + 1)}>
              Sau<ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
}

/** Số BIB như tấm số đeo trên áo: số to đậm trong khung cam, bản lớn dùng ở đầu hồ sơ. */
function Bib({ value, large }: { value: string | null | undefined; large?: boolean }) {
  const bib = value?.trim();
  if (!bib) {
    return (
      <span className={cn("text-xs text-muted-foreground", large && "shrink-0 rounded-lg border-2 border-dashed px-3 py-4")}>
        Chưa có BIB
      </span>
    );
  }
  if (!large) {
    return (
      <span className="justify-self-start rounded-md border-2 border-orange-500 px-2 py-1 text-lg font-extrabold leading-none tabular-nums">
        {bib}
      </span>
    );
  }
  return (
    <p className="shrink-0 overflow-hidden rounded-lg border-2 border-orange-500 text-center text-foreground">
      <span className="block bg-orange-700 px-3 py-0.5 text-xs font-bold tracking-widest text-white">BIB</span>
      <span className="block px-3 py-1.5 text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">{bib}</span>
    </p>
  );
}

function RosterRow({ runner, open }: { runner: StaffRegistration; open: (emergency: boolean) => void }) {
  const eligible = canLookup(runner);
  const medicalFlag = hasMedical(runner);
  return (
    <li className="grid grid-cols-[5.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b px-4 py-3 text-sm last:border-b-0 hover:bg-muted/40 md:grid-cols-[6.5rem_minmax(0,1fr)_9rem_10rem_11rem]">
      <Bib value={runner.bibNumber} />
      <div className="min-w-0">
        <button type="button" aria-haspopup="dialog" onClick={() => open(false)}
          className="max-w-full cursor-pointer truncate text-left font-semibold hover:text-sky-600 hover:underline hover:underline-offset-4 focus-visible:underline">
          {runner.fullName}
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{runner.distanceLabel || "Chưa có cự ly"}</span>
          {medicalFlag && (
            <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400"
              title={runner.medicalCodes!.filter((c) => c !== "none").map((c) => medical[c] ?? c).join(", ")}>
              <HeartPulse className="size-3.5" aria-hidden="true" />Có bệnh lý
            </span>
          )}
          {runner.bloodType && <span>Nhóm máu {runner.bloodType}</span>}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5 md:hidden">
          <StatusBadge status={runner.status} />
          <CheckInBadge runner={runner} />
        </div>
      </div>
      <div className="hidden md:block"><StatusBadge status={runner.status} /></div>
      <div className="hidden md:block"><CheckInBadge runner={runner} withTime /></div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" className="hidden lg:inline-flex" aria-haspopup="dialog" onClick={() => open(false)}>
          Hồ sơ
        </Button>
        <Button variant="outline" size="sm" disabled={!eligible} aria-haspopup="dialog"
          title={eligible ? "Liên hệ khẩn cấp" : unavailable} aria-label="Liên hệ khẩn cấp"
          className="border-rose-500/40 text-rose-700 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-300"
          onClick={() => open(true)}>
          <Phone aria-hidden="true" /><span className="hidden xl:inline">Khẩn cấp</span>
        </Button>
      </div>
    </li>
  );
}

const statusVariant: Record<string, "success" | "pending" | "live" | "cyan" | "secondary"> = {
  confirmed: "success", finished: "cyan", running: "cyan",
  pending_payment: "pending", pending_approval: "pending",
  rejected: "live", cancelled: "live", dns: "live", dnf: "live", dq: "live",
};

function StatusBadge({ status }: { status: string }) {
  return <Badge variant={statusVariant[status] ?? "secondary"} className="whitespace-nowrap font-medium">{statusLabel(status)}</Badge>;
}

function CheckInBadge({ runner, withTime }: { runner: StaffRegistration; withTime?: boolean }) {
  if (!runner.checkedInAtUtc) return <Badge variant="outline" className="whitespace-nowrap font-medium text-muted-foreground">Chưa check-in</Badge>;
  const at = new Date(runner.checkedInAtUtc).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Badge variant="success" className="whitespace-nowrap font-medium">Đã check-in</Badge>
      {withTime && <span className="text-xs tabular-nums text-muted-foreground">lúc {at}{runner.kitCollectedAtUtc ? " · đã nhận kit" : ""}</span>}
    </span>
  );
}

function RosterRows() {
  return (
    <ul role="status" aria-label="Đang tải VĐV">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex items-center gap-4 border-b px-4 py-4 last:border-b-0">
          <span className="h-5 w-14 animate-pulse rounded bg-muted" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-48 max-w-full animate-pulse rounded bg-muted" />
            <span className="block h-3 w-24 animate-pulse rounded bg-muted" />
          </span>
          <span className="h-8 w-10 animate-pulse rounded bg-muted" />
        </li>
      ))}
    </ul>
  );
}

function RosterSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-16 animate-pulse rounded-xl border bg-card" />
      <div className="overflow-hidden rounded-xl border bg-card"><RosterRows /></div>
    </div>
  );
}

const medical: Record<string, string> = {
  asthma: "Hen suyễn", allergy: "Dị ứng",
  cardiovascular: "Bệnh lý tim mạch", respiratory: "Bệnh lý hô hấp",
  cns: "Bệnh lý hệ thần kinh trung ương", injury: "Chấn thương",
  thermoregulation: "Rối loạn thân nhiệt", electrolyte: "Rối loạn nước điện giải",
  consciousness: "Rối loạn tri giác", seizure: "Co giật",
  pregnancy: "Đang mang thai", none: "Không mắc bệnh lý đặc biệt",
};

const statuses: Record<string, string> = {
  pending_payment: "Chờ thanh toán", pending_approval: "Chờ duyệt",
  confirmed: "Đã xác nhận", finished: "Đã hoàn thành", rejected: "Đã từ chối",
  cancelled: "Đã hủy", not_started: "Chưa xuất phát", running: "Đang chạy",
  dns: "Không xuất phát", dnf: "Không hoàn thành", dq: "Bị loại",
};

function statusLabel(status: string) {
  return statuses[status] ?? status;
}

const unavailable = "Chỉ tra cứu được khi VĐV có BIB và đã xác nhận đăng ký hoặc hoàn thành giải.";

function canLookup(runner: StaffRegistration) {
  return !!runner.bibNumber?.trim() && ["confirmed", "finished"].includes(runner.status);
}

function time(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN", { hour12: false }) : null;
}

function distanceText(data: EmergencyContact) {
  return /km/i.test(data.distanceName) ? data.distanceName : `${data.distanceName} (${data.distanceKm} km)`;
}

function telHref(phone: string) {
  return "tel:" + phone.replace(/[^\d+]/g, "");
}

function PhoneLink({ phone }: { phone: string | null | undefined }) {
  const value = phone?.trim();
  if (!value) return null;
  return <a className="text-sky-600 underline underline-offset-4 dark:text-sky-400" href={telHref(value)}>{value}</a>;
}

function Details({ title, fields }: {
  title: string;
  fields: Record<string, React.ReactNode>;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        {Object.entries(fields).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={cn("wrap-anywhere font-medium", !value && "font-normal text-muted-foreground")}>
              {value || "Chưa cập nhật"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Profile({ eventId, runner, emergency, close }: {
  eventId: string;
  runner: StaffRegistration;
  emergency: boolean;
  close: () => void;
}) {
  const [data, setData] = useState<EmergencyContact | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!canLookup(runner) || !runner.bibNumber) return;
    let active = true;
    getEmergencyContact(eventId, runner.bibNumber.trim(), runner.distanceId).then((result) => {
      if (!active) return;
      if (result.registrationId !== runner.id || result.eventId !== eventId || result.distanceId !== runner.distanceId) {
        setError("Hồ sơ không khớp với đăng ký. Vui lòng làm mới danh sách.");
        return;
      }
      setData(result);
    }).catch((e) => {
      if (active) setError(getApiErrorMessage(e, "Không tải được hồ sơ chi tiết."));
    });
    return () => { active = false; };
  }, [eventId, runner, attempt]);

  const profile = data ?? runner;
  const gender = profile.gender?.toLowerCase();
  const medicalCodes = profile.medicalCodes?.filter((code) => code !== "none") ?? [];
  const contact = data ? <Contact data={data} /> : null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] w-[95vw] max-w-2xl overflow-y-auto rounded-2xl text-foreground" lang="vi">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pr-6">
          <Bib value={profile.bibNumber} large />
          <div className="min-w-0 flex-1 basis-52 space-y-2">
            <DialogTitle className="text-xl">{data?.runnerName ?? runner.fullName}</DialogTitle>
            <DialogDescription asChild>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{data ? distanceText(data) : runner.distanceLabel || "Chưa có cự ly"}</span>
                <StatusBadge status={profile.status} />
                <CheckInBadge runner={runner} />
              </div>
            </DialogDescription>
          </div>
        </div>
        {!canLookup(runner) ? (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">{unavailable}</p>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <span className="flex-1">{error}</span>
            <Button variant="outline" size="sm" onClick={() => { setError(""); setAttempt(attempt + 1); }}>
              <RefreshCw aria-hidden="true" />Thử lại
            </Button>
          </div>
        ) : !data && (
          <div role="status" className="space-y-2">
            <span className="sr-only">Đang tải hồ sơ và liên hệ khẩn cấp…</span>
            <div className="h-15 animate-pulse rounded-xl bg-muted" />
          </div>
        )}
        {emergency && contact}
        <Details title="Sức khỏe" fields={{
          "Bệnh lý đã khai": medicalCodes.length
            ? <span className="text-rose-700 dark:text-rose-300">{medicalCodes.map((code) => medical[code] ?? code).join(", ")}</span>
            : profile.medicalCodes?.length ? medical.none : null,
          "Nhóm máu": profile.bloodType,
          ...(data && { "Giấy khám sức khỏe": data.healthCertUrl
            ? <a className="text-sky-600 underline underline-offset-4 dark:text-sky-400" href={mediaOpenUrl(data.healthCertUrl)}
                target="_blank" rel="noopener noreferrer">{data.healthCertFileName || "Mở giấy khám sức khỏe"}</a>
            : data.healthCertFileName }),
        }} />
        <Details title="Thông tin cá nhân" fields={{
          "Điện thoại VĐV": <PhoneLink phone={profile.phone} />,
          "Ngày sinh": formatDate(profile.dateOfBirth),
          "Giới tính": gender === "male" ? "Nam" : gender === "female" ? "Nữ" : profile.gender,
          ...(data && { "Email": data.email, "CCCD / Hộ chiếu": data.idNumber,
            "Hình thức đăng ký": data.isProxy ? "Đăng ký hộ" : "Tự đăng ký" }),
        }} />
        {!emergency && contact}
        <Details title="Ngày đua" fields={{
          "Check-in": time(profile.checkedInAtUtc) || "Chưa check-in",
          "Nhận bộ kit": time(runner.kitCollectedAtUtc) || "Chưa ghi nhận",
          "Trạng thái": statusLabel(profile.raceStatus),
          "Xuất phát": time(runner.startedAtUtc), "Về đích": time(profile.finishedAtUtc),
        }} />
        {runner.hasKitPhoto ? <KitPhotoViewer key={runner.id} registrationId={runner.id} /> : null}
        <Details title="Áo thi đấu" fields={{
          "Cỡ áo": profile.shirtSize,
        }} />
      </DialogContent>
    </Dialog>
  );
}

function Contact({ data }: { data: EmergencyContact }) {
  const phone = data.emergencyContactPhone?.trim();
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5">
      <div className="min-w-0 flex-1 basis-40">
        <h3 className="text-xs font-semibold text-rose-600 dark:text-rose-400">Liên hệ khẩn cấp</h3>
        <p className="wrap-anywhere text-sm font-medium">
          {data.emergencyContactName || "Chưa có tên người liên hệ"}
          {data.emergencyContactRelationship && ` · ${data.emergencyContactRelationship}`}
        </p>
      </div>
      {phone ? (
        <div className="flex items-center gap-3">
          <span className="cursor-text select-all text-lg font-bold tabular-nums">{phone}</span>
          <Button asChild size="sm" className="bg-rose-600 text-white hover:bg-rose-700">
            <a href={telHref(phone)}><Phone aria-hidden="true" />Gọi ngay</a>
          </Button>
        </div>
      ) : <p className="text-sm text-muted-foreground">Chưa có số điện thoại</p>}
    </section>
  );
}
