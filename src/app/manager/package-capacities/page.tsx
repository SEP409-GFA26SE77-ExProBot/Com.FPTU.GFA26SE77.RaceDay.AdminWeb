"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SectionHeader, Card, Badge, Button } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RouteTab } from "@/context/ActiveTabContext";
import {
  createPackageCapacity,
  deletePackageCapacity,
  listPackageCapacities,
  updatePackageCapacity,
} from "@/api/admin-packages";
import type { PackageCapacityOptionDto } from "@/dto/package-admin.dto";
import { getApiErrorMessage } from "@/lib/error";
import { CalendarClock, Plus, RefreshCw, Trash2 } from "lucide-react";

const C = "#8B5CF6";

function money(n: number) {
  return n.toLocaleString("vi-VN") + " ₫";
}

function toLocalInput(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDt(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isOptionAvailableNow(
  row: Pick<PackageCapacityOptionDto, "status" | "effectiveFromUtc" | "effectiveToUtc">,
  nowMs: number
) {
  if (row.status !== "active") return false;
  if (row.effectiveFromUtc && nowMs < Date.parse(row.effectiveFromUtc)) return false;
  if (row.effectiveToUtc && nowMs >= Date.parse(row.effectiveToUtc)) return false;
  return true;
}

function statusBadge(row: PackageCapacityOptionDto, nowMs: number) {
  if (row.status !== "active") return <Badge variant="secondary">Ẩn</Badge>;
  if (row.effectiveFromUtc && nowMs < Date.parse(row.effectiveFromUtc)) {
    return <Badge variant="pending">Sắp áp dụng</Badge>;
  }
  if (row.effectiveToUtc && nowMs >= Date.parse(row.effectiveToUtc)) {
    return <Badge variant="destructive">Hết hạn</Badge>;
  }
  return <Badge variant="success">Đang bán</Badge>;
}

function windowSummary(row: PackageCapacityOptionDto) {
  const from = formatDt(row.effectiveFromUtc);
  const to = formatDt(row.effectiveToUtc);
  if (!from && !to) return "Không giới hạn";
  if (from && to) return `${from} → ${to}`;
  if (from) return `Từ ${from}`;
  return `Đến ${to}`;
}

const emptyForm = {
  name: "",
  maxParticipants: 20,
  addOnFee: 0,
  sortOrder: 0,
  effectiveFromLocal: "",
  effectiveToLocal: "",
};

export default function PackageCapacitiesPage() {
  const [list, setList] = useState<PackageCapacityOptionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editFee, setEditFee] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [windowDialog, setWindowDialog] = useState<PackageCapacityOptionDto | null>(null);
  const [dialogFrom, setDialogFrom] = useState("");
  const [dialogTo, setDialogTo] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  const [deleteDialog, setDeleteDialog] = useState<PackageCapacityOptionDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listPackageCapacities();
      setList(rows);
      setNowMs(Date.now());
      setEditFee(
        Object.fromEntries(rows.map((r) => [r.id, Number(r.addOnFee)]))
      );
    } catch (e) {
      setError(getApiErrorMessage(e, "Không tải được danh sách quy mô VĐV."));
      setList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listPackageCapacities()
      .then((rows) => {
        if (cancelled) return;
        setList(rows);
        setNowMs(Date.now());
        setEditFee(
          Object.fromEntries(rows.map((r) => [r.id, Number(r.addOnFee)]))
        );
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(getApiErrorMessage(e, "Không tải được danh sách quy mô VĐV."));
        setList([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableCount = useMemo(
    () => list.filter((row) => isOptionAvailableNow(row, nowMs)).length,
    [list, nowMs]
  );

  const onCreate = async () => {
    if (!form.name.trim() || form.maxParticipants < 1 || form.addOnFee < 0) {
      setError("Nhập tên, số VĐV ≥ 1 và phụ phí ≥ 0.");
      return;
    }
    const effectiveFromUtc = form.effectiveFromLocal
      ? new Date(form.effectiveFromLocal).toISOString()
      : null;
    const effectiveToUtc = form.effectiveToLocal
      ? new Date(form.effectiveToLocal).toISOString()
      : null;
    if (effectiveFromUtc && effectiveToUtc && effectiveToUtc <= effectiveFromUtc) {
      setError("Thời điểm kết thúc áp dụng phải sau thời điểm bắt đầu áp dụng.");
      return;
    }

    setBusy(true);
    setError(null);
    setToast(null);
    try {
      await createPackageCapacity({
        name: form.name.trim(),
        maxParticipants: form.maxParticipants,
        addOnFee: form.addOnFee,
        sortOrder: form.sortOrder || form.maxParticipants,
        effectiveFromUtc,
        effectiveToUtc,
      });
      setForm(emptyForm);
      setToast("Đã thêm mức quy mô VĐV.");
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e, "Tạo quy mô VĐV thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const onSaveFee = async (row: PackageCapacityOptionDto) => {
    const addOnFee = editFee[row.id];
    if (addOnFee == null || addOnFee < 0) {
      setError("Phụ phí không hợp lệ.");
      return;
    }
    setBusyId(row.id);
    setError(null);
    try {
      await updatePackageCapacity(row.id, { addOnFee });
      setToast(`Đã cập nhật phụ phí ${row.name}. Các đơn đã mua trước đó vẫn giữ nguyên giá cũ.`);
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e, "Cập nhật phụ phí thất bại."));
    } finally {
      setBusyId(null);
    }
  };

  const onToggle = async (row: PackageCapacityOptionDto) => {
    const active = row.status !== "active";
    setBusyId(row.id);
    setError(null);
    try {
      await updatePackageCapacity(row.id, { active });
      setToast(active ? `Đã hiện ${row.name}.` : `Đã ẩn ${row.name}.`);
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e, "Đổi trạng thái thất bại."));
    } finally {
      setBusyId(null);
    }
  };

  const openWindowDialog = (row: PackageCapacityOptionDto) => {
    setWindowDialog(row);
    setDialogFrom(toLocalInput(row.effectiveFromUtc));
    setDialogTo(toLocalInput(row.effectiveToUtc));
    setDialogError(null);
  };

  const submitWindow = async () => {
    if (!windowDialog) return;
    const fromIso = dialogFrom ? new Date(dialogFrom).toISOString() : null;
    const toIso = dialogTo ? new Date(dialogTo).toISOString() : null;
    if (fromIso && toIso && toIso <= fromIso) {
      setDialogError("Thời điểm kết thúc áp dụng phải sau thời điểm bắt đầu áp dụng.");
      return;
    }
    setBusyId(windowDialog.id);
    setDialogError(null);
    try {
      await updatePackageCapacity(windowDialog.id, {
        effectiveFromUtc: fromIso,
        clearEffectiveFrom: !fromIso,
        effectiveToUtc: toIso,
        clearEffectiveTo: !toIso,
      });
      setToast(`Đã cập nhật thời gian áp dụng cho ${windowDialog.name}.`);
      setWindowDialog(null);
      await load();
    } catch (e) {
      setDialogError(getApiErrorMessage(e, "Cập nhật thời gian áp dụng thất bại."));
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteDialog = (row: PackageCapacityOptionDto) => {
    setDeleteDialog(row);
    setDeleteError(null);
  };

  const submitDelete = async () => {
    if (!deleteDialog) return;
    setBusyId(deleteDialog.id);
    setDeleteError(null);
    try {
      await deletePackageCapacity(deleteDialog.id);
      setToast(`Đã xóa quy mô ${deleteDialog.name}.`);
      setDeleteDialog(null);
      await load();
    } catch (e) {
      setDeleteError(getApiErrorMessage(e, "Xóa quy mô VĐV thất bại."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <RouteTab tab="package-capacities">
      <div className="animate-slide-up">
        <SectionHeader
          id="FR-ADM-PKG-CAP"
          title="Cấu hình quy mô vận động viên"
          desc="Phụ phí theo số VĐV tối đa (0₫ = đã bao gồm). Có thể giới hạn thời gian áp dụng; đơn đã đăng ký luôn giữ nguyên giá đã chốt kể cả khi gói sửa giá, ẩn hoặc hết hạn. Mức đã có đơn mua không thể xóa."
          color={C}
        />

        {error ? (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}
        {toast ? (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {toast}
          </div>
        ) : null}

        <Card className="mb-4 space-y-3 p-4">
          <p className="text-sm font-semibold text-foreground">Thêm mức quy mô</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">Tên</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: 50 VĐV"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                Số VĐV tối đa
              </span>
              <input
                type="number"
                min={1}
                value={form.maxParticipants}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maxParticipants: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                Phụ phí (VND)
              </span>
              <input
                type="number"
                min={0}
                step={1000}
                value={form.addOnFee}
                onChange={(e) =>
                  setForm({ ...form, addOnFee: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                Thứ tự (sort)
              </span>
              <input
                type="number"
                min={0}
                value={form.sortOrder}
                onChange={(e) =>
                  setForm({ ...form, sortOrder: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                Áp dụng từ (tuỳ chọn)
              </span>
              <input
                type="datetime-local"
                value={form.effectiveFromLocal}
                onChange={(e) =>
                  setForm({ ...form, effectiveFromLocal: e.target.value })
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                Áp dụng đến (tuỳ chọn)
              </span>
              <input
                type="datetime-local"
                min={form.effectiveFromLocal || undefined}
                value={form.effectiveToLocal}
                onChange={(e) =>
                  setForm({ ...form, effectiveToLocal: e.target.value })
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
          </div>
          <Button
            type="button"
            disabled={busy}
            onClick={() => void onCreate()}
            className="gap-1 text-white"
            style={{ background: C }}
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm mức
          </Button>
        </Card>

        <div className="mb-4 flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            className="gap-1"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Tải lại
          </Button>
        </div>

        {loading ? (
          <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
            Đang tải…
          </Card>
        ) : list.length === 0 ? (
          <Card className="px-4 py-10 text-center text-sm text-muted-foreground">
            Chưa có mức quy mô VĐV.
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Tên</th>
                  <th className="px-3 py-2 font-semibold">VĐV tối đa</th>
                  <th className="px-3 py-2 font-semibold">Phụ phí</th>
                  <th className="px-3 py-2 font-semibold">Thời gian áp dụng</th>
                  <th className="px-3 py-2 font-semibold">Đã mua</th>
                  <th className="px-3 py-2 font-semibold">Sort</th>
                  <th className="px-3 py-2 font-semibold">Trạng thái</th>
                  <th className="px-3 py-2 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {list.map((row) => {
                  const availableNow = isOptionAvailableNow(row, nowMs);
                  const isLastAvailable = availableNow && availableCount <= 1;
                  const usageCount = row.usageCount ?? 0;
                  const canDelete = usageCount === 0 && !isLastAvailable;
                  const deleteHint =
                    usageCount > 0
                      ? `Đã có ${usageCount} đơn đăng ký gói — chỉ có thể Ẩn hoặc đặt ngày hết hạn để giữ lịch sử giá.`
                      : isLastAvailable
                        ? "Không thể xóa mức quy mô đang mở bán cuối cùng."
                        : "Xóa mức quy mô VĐV này";

                  return (
                    <tr key={row.id} className="border-t border-border">
                      <td className="px-3 py-2 font-medium">{row.name}</td>
                      <td className="px-3 py-2">
                        {row.maxParticipants.toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={editFee[row.id] ?? row.addOnFee}
                            onChange={(e) =>
                              setEditFee({
                                ...editFee,
                                [row.id]: Number(e.target.value),
                              })
                            }
                            className="w-28 rounded-lg border border-border bg-background px-2 py-1 text-sm"
                          />
                          <span className="text-xs text-muted-foreground">
                            {Number(editFee[row.id] ?? row.addOnFee) === 0
                              ? "Đã bao gồm"
                              : money(Number(editFee[row.id] ?? row.addOnFee))}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {windowSummary(row)}
                      </td>
                      <td className="px-3 py-2 text-xs font-medium">
                        {usageCount} đơn
                      </td>
                      <td className="px-3 py-2">{row.sortOrder}</td>
                      <td className="px-3 py-2">{statusBadge(row, nowMs)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === row.id}
                            onClick={() => void onSaveFee(row)}
                          >
                            Lưu phí
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === row.id}
                            onClick={() => openWindowDialog(row)}
                            className="gap-1"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Thời gian
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={
                              busyId === row.id ||
                              (row.status === "active" && isLastAvailable)
                            }
                            title={
                              row.status === "active" && isLastAvailable
                                ? "Phải giữ lại ít nhất 1 mức quy mô đang bán."
                                : undefined
                            }
                            onClick={() => void onToggle(row)}
                            className="text-white"
                            style={{ background: C }}
                          >
                            {row.status === "active" ? "Ẩn" : "Hiện"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === row.id || !canDelete}
                            title={deleteHint}
                            onClick={() => openDeleteDialog(row)}
                            className="gap-1 border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Dialog
          open={Boolean(windowDialog)}
          onOpenChange={(open) => {
            if (!open && !busyId) setWindowDialog(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Thời gian áp dụng quy mô</DialogTitle>
              <DialogDescription>
                {windowDialog
                  ? `${windowDialog.name} (${windowDialog.maxParticipants.toLocaleString("vi-VN")} VĐV)`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {dialogError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {dialogError}
              </div>
            ) : null}
            <div className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">
                Mức quy mô chỉ hiển thị trên màn Tạo giải trong khoảng thời gian này. Để trống cả hai để áp dụng không giới hạn.
              </p>
              <label className="block space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground">Áp dụng từ</span>
                  {dialogFrom ? (
                    <button
                      type="button"
                      onClick={() => setDialogFrom("")}
                      className="text-[11px] font-semibold text-violet-700 hover:underline"
                    >
                      Xóa mốc
                    </button>
                  ) : null}
                </div>
                <input
                  type="datetime-local"
                  value={dialogFrom}
                  onChange={(e) => setDialogFrom(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground">Áp dụng đến</span>
                  {dialogTo ? (
                    <button
                      type="button"
                      onClick={() => setDialogTo("")}
                      className="text-[11px] font-semibold text-violet-700 hover:underline"
                    >
                      Xóa mốc
                    </button>
                  ) : null}
                </div>
                <input
                  type="datetime-local"
                  min={dialogFrom || undefined}
                  value={dialogTo}
                  onChange={(e) => setDialogTo(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>
            <DialogFooter className="gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busyId)}
                onClick={() => setWindowDialog(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                disabled={Boolean(busyId)}
                className="text-white"
                style={{ background: C }}
                onClick={() => void submitWindow()}
              >
                {busyId ? "Đang lưu…" : "Lưu thời gian"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(deleteDialog)}
          onOpenChange={(open) => {
            if (!open && !busyId) setDeleteDialog(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Xóa mức quy mô VĐV?</DialogTitle>
              <DialogDescription>
                {deleteDialog
                  ? `Xóa vĩnh viễn mức «${deleteDialog.name}» (${deleteDialog.maxParticipants.toLocaleString("vi-VN")} VĐV).`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {deleteError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {deleteError}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Chỉ các mức quy mô chưa có đơn đăng ký nào mới xóa được. Nếu muốn tạm ngừng bán mà vẫn giữ cấu hình, hãy dùng nút <strong>Ẩn</strong> hoặc đặt <strong>Áp dụng đến</strong>.
            </p>
            <DialogFooter className="gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteDialog(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void submitDelete()}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                {busyId ? "Đang xóa…" : "Xác nhận xóa"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RouteTab>
  );
}
