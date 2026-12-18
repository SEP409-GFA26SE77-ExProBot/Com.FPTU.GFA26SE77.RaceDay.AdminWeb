"use client";

import { useEffect, useState } from "react";
import { Loader2, Users } from "lucide-react";
import { listEventCheckIns, type CheckInListItem, type KitConfirmation } from "@/api/check-in";
import { mergeListWithPending } from "@/lib/check-in-offline";
import { getApiErrorMessage } from "@/lib/error";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function CheckInTicketType({ ticket, onOpenGroup, disabled }: {
  ticket: { groupId?: string | null; isProxy?: boolean };
  onOpenGroup: (groupId: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="my-1 flex flex-wrap items-center gap-2 text-xs">
      <span className="rounded-full bg-muted px-2 py-1 font-semibold text-foreground">
        {ticket.groupId ? "Vé nhóm" : ticket.isProxy ? "Đăng ký hộ" : "Vé cá nhân"}
      </span>
      {ticket.groupId ? (
        <button type="button" disabled={disabled} onClick={() => onOpenGroup(ticket.groupId!)}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-bold text-orange-600 hover:bg-orange-50 disabled:opacity-50">
          <Users className="h-3.5 w-3.5" aria-hidden /> Xem thành viên
        </button>
      ) : null}
    </div>
  );
}

function memberStatus(row: CheckInListItem) {
  if (row.status === "pending_sync") return "Đã check-in · Chờ đồng bộ";
  if (row.status === "confirmed") {
    return row.kitCollectedAtUtc ? "Đã nhận kit" : row.checkedIn ? "Đã check-in · Chưa nhận kit" : "Chưa check-in";
  }
  return ({
    pending_payment: "Chờ thanh toán", pending_approval: "Chờ duyệt",
    cancelled: "Đã hủy", rejected: "Bị từ chối", finished: "Đã hoàn thành",
  } as Record<string, string>)[row.status] ?? row.status;
}

export default function CheckInGroupDialog({ eventId, groupId, onClose, onSelect, onConfirmKit, kitBusy }: {
  eventId: string;
  groupId: string;
  onClose: () => void;
  onSelect: (member: CheckInListItem) => void;
  onConfirmKit: (registrationId: string, handover?: object) => Promise<KitConfirmation | undefined>;
  kitBusy: string | null;
}) {
  const [members, setMembers] = useState<CheckInListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    listEventCheckIns(eventId, groupId).then((rows) => {
      if (active) setMembers(mergeListWithPending(rows, eventId));
    }).catch((e) => {
      if (active) setError(getApiErrorMessage(e, "Không tải được thành viên nhóm."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [eventId, groupId, retry]);

  async function confirmKit(member: CheckInListItem) {
    setError(null);
    const result = await onConfirmKit(member.registrationId, member.requiresTicketClaim ? {} : undefined);
    if (result) {
      setMembers((rows) => rows.map((row) => row.registrationId === result.registrationId
        ? { ...row, kitCollectedAtUtc: result.kitCollectedAtUtc } : row));
    } else {
      setError("Chưa xác nhận được nhận kit. Kiểm tra kết nối và thử lại.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !kitBusy) onClose(); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader className="pr-6">
          <DialogTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-orange-500" aria-hidden /> Thành viên vé nhóm</DialogTitle>
          <DialogDescription>Chọn từng người để đối chiếu và check-in. Xác nhận nhận kit riêng sau khi check-in.</DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        {loading ? (
          <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Đang tải thành viên…</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{members.length} thành viên · {members.filter((row) => row.checkedIn).length} đã check-in · {members.filter((row) => row.kitCollectedAtUtc).length} đã nhận kit</p>
            {!members.length && !error ? <p className="text-sm text-muted-foreground">Không có thành viên trong nhóm này.</p> : null}
            <ul className="space-y-3">
              {members.map((member) => (
                <li key={member.registrationId} className="space-y-2 rounded-xl border border-border p-3">
                  <p className="break-words text-sm font-bold text-foreground">{member.fullName}</p>
                  <p className="text-xs text-muted-foreground">{member.bibNumber ? `BIB ${member.bibNumber}` : "Chưa cấp BIB"}{member.distanceLabel ? ` · ${member.distanceLabel}` : ""}</p>
                  <p className={`text-xs font-semibold ${member.status === "confirmed" && member.checkedIn ? "text-emerald-600" : "text-muted-foreground"}`}>{memberStatus(member)}</p>
                  {member.kitNotReceivedReportedAtUtc ? <p className="text-xs font-semibold text-red-600">VĐV báo chưa nhận kit</p> : null}
                  {member.status === "confirmed" && !member.checkedIn && member.bibNumber ? (
                    <button type="button" disabled={!!kitBusy} onClick={() => onSelect(member)}
                      className="min-h-10 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50">Kiểm tra người này</button>
                  ) : null}
                  {member.status === "confirmed" && member.checkedIn && !member.kitCollectedAtUtc ? (
                    <button type="button" disabled={!!kitBusy} onClick={() => void confirmKit(member)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                      {kitBusy === member.registrationId ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}Xác nhận đã nhận kit
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
        {error ? <button type="button" disabled={loading || !!kitBusy} onClick={() => { setError(null); setLoading(true); setRetry((value) => value + 1); }}
          className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-50">Tải lại thành viên</button> : null}
      </DialogContent>
    </Dialog>
  );
}
