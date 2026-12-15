"use client";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, Loader2, MapPin } from "lucide-react";
import type { StaffAssignmentDto } from "@/api/check-in";
import { useStaffEvent } from "@/context/StaffEventContext";
import {
  STAFF_PHASE_LABELS,
  STAFF_PHASE_ORDER,
  assignmentPhase,
  staffEventDateLabel,
} from "@/lib/staff-assignment";
import { Button } from "@/components/ui/button";

export default function StaffAssignments() {
  const { assignments: items, eventId, select, loading, error, reload } = useStaffEvent();
  const groups = STAFF_PHASE_ORDER.map(phase => ({
    phase,
    items: items.filter(item => assignmentPhase(item) === phase),
  })).filter(group => group.items.length > 0);
  return <div className="space-y-6">
    <div><p className="text-xs font-bold uppercase tracking-wider text-orange-700">Workspace nhân sự</p>
      <h1 className="mt-2 text-2xl font-extrabold">Phân công của tôi</h1>
      <p className="mt-2 text-sm text-muted-foreground">Chọn giải để theo dõi checkpoint và ghi nhận tình trạng vận động viên.</p></div>
    {loading && items.length === 0 ? <p role="status" className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" />Đang tải phân công…</p>
      : error ? <div role="alert" className="space-y-3 rounded-xl border bg-card p-5"><p>{error}</p><Button onClick={reload}>Thử lại</Button></div>
      : items.length === 0 ? <div className="rounded-xl border bg-card p-6">Chưa có phân công đang hoạt động. Liên hệ organizer để được thêm vào nhân sự của giải và gán checkpoint.</div>
      : <div className="space-y-6">{groups.map(group => <section key={group.phase} className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{STAFF_PHASE_LABELS[group.phase]} ({group.items.length})</h2>
        <div className="grid gap-4 md:grid-cols-2">{group.items.map(item => <AssignmentCard key={item.eventId} item={item} selected={item.eventId === eventId} onSelect={() => select(item.eventId)} />)}</div>
      </section>)}</div>}
  </div>;
}

function AssignmentCard({ item, selected, onSelect }: { item: StaffAssignmentDto; selected: boolean; onSelect: () => void }) {
  const dates = staffEventDateLabel(item);
  return <article className={`space-y-4 rounded-2xl border bg-card p-5 shadow-sm ${selected ? "border-orange-400 ring-1 ring-orange-300" : ""}`}>
    <div className="flex items-start justify-between gap-3">
      <h3 className="text-lg font-bold">{item.eventName}</h3>
      {selected ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800"><Check className="h-3.5 w-3.5" />Đang chọn</span>
        : <Button variant="outline" size="sm" onClick={onSelect}>Chọn giải này</Button>}
    </div>
    <p className="flex items-start gap-2 text-sm"><MapPin className="h-5 w-5 shrink-0 text-orange-600" />{item.stationLabel || "Chưa được gán vị trí"}</p>
    {dates && <p className="flex items-start gap-2 text-sm text-muted-foreground"><CalendarDays className="h-5 w-5 shrink-0" />{dates}</p>}
    {item.stationId?.startsWith("map:") ? <Button asChild className="min-h-11 bg-orange-600 text-white hover:bg-orange-700">
      <Link href={`/checkpoint/events/${item.eventId}`} onClick={onSelect}>Mở checkpoint <ArrowRight className="h-4 w-4" /></Link>
    </Button> : <p className="text-sm text-muted-foreground">Nhiệm vụ này chưa gắn checkpoint trên bản đồ. Liên hệ organizer nếu cần phân công lại.</p>}
  </article>;
}
