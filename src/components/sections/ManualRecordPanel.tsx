"use client";

import { useState } from "react";
import { IdCard, Info, Loader2 } from "lucide-react";

type Props = {
  busy: boolean;
  disabled: boolean;
  /** Gửi POST /check-in với idNumber; kết quả hiện ở khung dưới camera. */
  onSubmit: (idNumber: string) => void | Promise<void>;
};

/**
 * Check-in thủ công khi VĐV không có QR: chỉ tra bằng số CCCD VĐV đã khai khi đăng ký
 * (số BIB không chứng minh được danh tính nên không dùng). Cần mạng.
 */
export default function ManualRecordPanel({ busy, disabled, onSubmit }: Props) {
  const [idNumber, setIdNumber] = useState("");
  const [touched, setTouched] = useState(false);
  const value = idNumber.trim();
  const invalid = touched && !value;

  const send = () => {
    setTouched(true);
    if (!value || busy || disabled) return;
    void Promise.resolve(onSubmit(value)).then(() => setIdNumber(""));
    setTouched(false);
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className="block">
        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Số CCCD của VĐV
        </span>
        <div className="relative">
          <IdCard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={idNumber}
            onChange={(e) => setIdNumber(e.target.value.slice(0, 40))}
            onBlur={() => setTouched(true)}
            inputMode="text"
            autoComplete="off"
            placeholder="Số CCCD VĐV khai khi đăng ký (12 số)"
            aria-invalid={invalid}
            aria-describedby="manual-cccd-help"
            disabled={busy || disabled}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm font-semibold outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 aria-[invalid=true]:border-red-300"
          />
        </div>
        {invalid ? <span className="mt-1 block text-[11px] text-red-600">Nhập số CCCD của VĐV.</span> : null}
      </label>

      <p id="manual-cccd-help" className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Dùng khi VĐV không có QR. Đối chiếu CCCD với giấy tờ gốc trước khi phát kit. Bỏ qua khoảng trắng, dấu chấm,
          gạch nối. Cần kết nối mạng. Kết quả và nút «Xác nhận đã nhận kit» hiện dưới camera.
        </span>
      </p>

      <button
        type="submit"
        disabled={busy || disabled}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-sm font-bold text-white disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {busy ? "Đang tra…" : "Check-in bằng CCCD"}
      </button>
    </form>
  );
}
