"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Phone, RefreshCw, Search } from "lucide-react";
import {
  getEmergencyContact, listEventRegistrations, listMyStaffAssignments,
  type StaffRegistration, type EmergencyContact, type StaffAssignmentDto,
} from "@/api/check-in";
import { SectionHeader } from "@/components/ui";
import { mediaOpenUrl } from "@/lib/media-url";
import { RouteTab } from "@/context/ActiveTabContext";
import { getApiErrorMessage } from "@/lib/error";
import { isActiveRaceStaffAssignment } from "@/lib/staff-assignment";

const field = "rounded-lg border border-input bg-card px-3 py-2 text-sm";
const action = field + " cursor-pointer hover:bg-muted disabled:opacity-40 disabled:cursor-default";
const pageSize = 100;

function eventLabel(event: StaffAssignmentDto) {
  const date = event.eventDate?.slice(0, 10).split("-").reverse().join("/");
  return [event.eventName, date].filter(Boolean).join(" · ");
}

export default function AthletesPage() {
  const [events, setEvents] = useState<StaffAssignmentDto[]>([]);
  const [eventId, setEventId] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listMyStaffAssignments().then((items) => {
      if (!active) return;
      const available = items.filter(isActiveRaceStaffAssignment);
      setEvents(available);
      setEventId(available[0]?.eventId ?? "");
      if (!available.length) setError("Bạn chưa được phân công giải nào.");
    }).catch((e) => {
      if (active) setError(getApiErrorMessage(e, "Không tải được phân công."));
    });
    return () => { active = false; };
  }, [revision]);

  const current = events.find((item) => item.eventId === eventId);
  const stations = current?.stations?.map((s) => s.stationLabel).filter(Boolean).join(", ")
    || current?.stationLabel;

  return (
    <RouteTab tab="athletes">
      <div className="space-y-4">
        <SectionHeader id="Tại điểm" title="Danh sách VĐV" color="#0ea5e9"
          desc="Chọn VĐV để xem hồ sơ hoặc tra cứu liên hệ khẩn cấp theo BIB." />
        {error ? (
          <div role="alert">{error} <button className={action} onClick={() => {
            setError("");
            setRevision(revision + 1);
          }}>Thử lại</button></div>
        ) : current ? (
          <>
            <div className="space-y-2 rounded-xl border border-input bg-card p-4 text-sm text-card-foreground">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="athlete-event" className="font-semibold">Chọn giải đấu</label>
                <span className="text-muted-foreground">{events.length} giải được phân công</span>
              </div>
              <select id="athlete-event" className={field + " w-full font-medium"} value={eventId}
                onChange={(e) => setEventId(e.target.value)}>
                {events.map((item) => <option key={item.eventId} value={item.eventId}>{eventLabel(item)}</option>)}
              </select>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                {current.startTime && <span>Giờ xuất phát · {current.startTime.slice(0, 5)}</span>}
                {stations && <span>Trạm phụ trách · {stations}</span>}
                <span className="break-all">Mã giải · <code className="select-all text-xs">{eventId}</code></span>
              </div>
            </div>
            <Roster key={eventId} eventId={eventId} />
          </>
        ) : <p>Đang tải phân công…</p>}
      </div>
    </RouteTab>
  );
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

function Roster({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<StaffRegistration[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<{ runner: StaffRegistration; emergency: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    listEventRegistrations(eventId).then((items) => {
      if (active) setRows(items);
    }).catch((e) => {
      if (active) setError(getApiErrorMessage(e, "Không tải được danh sách VĐV."));
    });
    return () => { active = false; };
  }, [eventId, revision]);

  const term = normalize(query.trim());
  const matches = (rows ?? []).filter((r) => !term || normalize([r.bibNumber, r.fullName].join(" ")).includes(term));
  const pages = Math.ceil(matches.length / pageSize);
  function goTo(index: number) {
    setSelected(null);
    setPage(index);
  }

  return (
    <section className="rounded-xl border border-input bg-card text-card-foreground">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <label className={field + " flex min-w-0 flex-1 items-center gap-2"}>
          <Search size={17} />
          <input className="min-w-0 flex-1" type="search" placeholder="Tìm theo BIB hoặc họ tên"
            aria-label="Tìm theo BIB hoặc họ tên" value={query}
            onChange={(e) => { setQuery(e.target.value); goTo(0); }} />
        </label>
        <button className={action} aria-label="Làm mới danh sách" disabled={!rows && !error}
          onClick={() => { goTo(0); setRows(null); setError(""); setRevision(revision + 1); }}>
          <RefreshCw size={17} />
        </button>
        {rows && <span className="text-sm" aria-live="polite">{matches.length} / {rows.length} VĐV</span>}
      </div>
      {error ? <p role="alert" className="p-4">{error}</p> : !rows ? <p className="p-4">Đang tải VĐV…</p>
        : !matches.length ? <p className="p-4">{rows.length ? "Không tìm thấy VĐV phù hợp." : "Chưa có đăng ký."}</p>
        : matches.slice(page * pageSize, (page + 1) * pageSize).map((runner) => {
          const eligible = canLookup(runner);
          return (
            <article key={runner.id} className="flex flex-wrap items-center gap-3 border-t border-input p-4 text-sm">
              <button className="flex min-w-44 flex-1 cursor-pointer flex-wrap items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
                aria-haspopup="dialog" onClick={() => setSelected({ runner, emergency: false })}>
                <strong className="min-w-16 text-sky-600">{runner.bibNumber || "Chưa có BIB"}</strong>
                <span className="flex-1">
                  <strong className="underline underline-offset-4">{runner.fullName}</strong>
                  <span className="block text-muted-foreground">{runner.distanceLabel || "Chưa có cự ly"}</span>
                </span>
                <span className="grid gap-1">
                  <span>{statusLabel(runner.status)}</span>
                  <span className={runner.checkedInAtUtc ? "text-emerald-600" : "text-muted-foreground"}>
                    {runner.checkedInAtUtc ? "Đã check-in" : "Chưa check-in"}
                  </span>
                </span>
              </button>
              <button className={action + " flex items-center gap-2"} disabled={!eligible}
                title={eligible ? undefined : unavailable} aria-haspopup="dialog"
                onClick={() => setSelected({ runner, emergency: true })}>
                <Phone size={15} />Liên hệ khẩn cấp
              </button>
            </article>
          );
        })}
      {selected && <Profile eventId={eventId} {...selected} close={() => setSelected(null)} />}
      {pages > 1 && <div className="flex items-center justify-center gap-4 border-t border-input p-3 text-sm">
        <button className={action} disabled={!page} onClick={() => goTo(page - 1)}>Trước</button>
        Trang {page + 1} / {pages}
        <button className={action} disabled={page + 1 >= pages} onClick={() => goTo(page + 1)}>Sau</button>
      </div>}
    </section>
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
  return value ? new Date(value).toLocaleString("vi-VN") : null;
}

function Details({ title, fields }: {
  title: string;
  fields: Record<string, React.ReactNode>;
}) {
  return (
    <section className="rounded-xl border border-input p-4">
      <h3 className="mb-3 font-semibold">{title}</h3>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        {Object.entries(fields).map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="wrap-anywhere font-medium">{value || "Chưa cập nhật"}</dd>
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
  const contact = data ? <Contact data={data} emergency={emergency} /> : null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] w-[95vw] max-w-2xl overflow-y-auto rounded-2xl text-foreground">
        <div className="pr-6">
          <DialogTitle>{data?.runnerName ?? runner.fullName}</DialogTitle>
          <DialogDescription>
            {profile.bibNumber ? "BIB " + profile.bibNumber : "Chưa có BIB"} · {" "}
            {data ? `${data.distanceName} (${data.distanceKm} km)` : runner.distanceLabel} · {statusLabel(profile.status)}
          </DialogDescription>
        </div>
        {!canLookup(runner) ? <p className="text-sm text-muted-foreground">{unavailable}</p>
          : error ? <div role="alert" className="space-x-2 text-sm">
            {error} <button className={action} onClick={() => { setError(""); setAttempt(attempt + 1); }}>Thử lại</button>
          </div>
          : !data && <p role="status">Đang tải hồ sơ và liên hệ khẩn cấp…</p>}
        {emergency && contact}
        <Details title="Sức khỏe" fields={{
          "Bệnh lý đã khai": profile.medicalCodes?.map((code) => medical[code] ?? code).join(", "),
          "Nhóm máu": profile.bloodType,
          ...(data && { "Giấy khám sức khỏe": data.healthCertUrl
            ? <a className="text-sky-600 underline" href={mediaOpenUrl(data.healthCertUrl)}
                target="_blank" rel="noopener noreferrer">{data.healthCertFileName || "Mở giấy khám sức khỏe"}</a>
            : data.healthCertFileName }),
        }} />
        <Details title="Thông tin cá nhân" fields={{
          "Điện thoại VĐV": profile.phone,
          "Ngày sinh": profile.dateOfBirth?.slice(0, 10).split("-").reverse().join("/"),
          "Giới tính": gender === "male" ? "Nam" : gender === "female" ? "Nữ" : profile.gender,
          ...(data && { "Email": data.email, "CCCD / Hộ chiếu": data.idNumber,
            "Hình thức đăng ký": data.isProxy ? "Đăng ký hộ" : "Tự đăng ký" }),
        }} />
        {!emergency && contact}
        <Details title="Áo thi đấu" fields={{
          "Cỡ áo": profile.shirtSize, "Loại áo": profile.shirtType, "Màu áo": profile.shirtColor,
        }} />
        <Details title="Ngày đua" fields={{
          "Check-in": time(profile.checkedInAtUtc) || "Chưa check-in",
          "Nhận bộ kit": time(runner.kitCollectedAtUtc) || "Chưa ghi nhận",
          "Trạng thái": statusLabel(profile.raceStatus),
          "Xuất phát": time(runner.startedAtUtc), "Về đích": time(profile.finishedAtUtc),
        }} />
        {data && <Details title="Đăng ký và cam kết" fields={{
          "Cam kết miễn trừ trách nhiệm": data.waiverAccepted ? "Đã đồng ý" : "Chưa đồng ý",
          "Thời điểm đồng ý": time(data.waiverAcceptedAtUtc),
          "Mã đăng ký": data.registrationId, "Mã giải": data.eventId, "Mã cự ly": data.distanceId,
        }} />}
      </DialogContent>
    </Dialog>
  );
}

function Contact({ data, emergency }: { data: EmergencyContact; emergency: boolean }) {
  const phone = data.emergencyContactPhone?.trim();
  return (
    <section className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-center">
      <h3 className="text-sm font-semibold">Liên hệ khẩn cấp</h3>
      {phone ? <p className={"my-2 cursor-text select-all break-all font-bold tabular-nums text-rose-700 dark:text-rose-300 " +
        (emergency ? "text-3xl sm:text-5xl" : "text-2xl")}>{phone}</p>
        : <p>Chưa có số điện thoại</p>}
      <p>{data.emergencyContactName || "Chưa có tên người liên hệ"} · {data.emergencyContactRelationship || "Chưa cập nhật quan hệ"}</p>
    </section>
  );
}
