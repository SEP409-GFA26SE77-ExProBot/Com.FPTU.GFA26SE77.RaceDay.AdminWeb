"use client";

import { useEffect, useState } from "react";
import { IdCard, ZoomIn, ZoomOut } from "lucide-react";
import { getIdentityPhoto } from "@/api/check-in";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Props = {
  registrationId: string;
  /** Chữ trên nút, ví dụ «Xem ảnh CCCD». */
  label: string;
  title: string;
  /** Thông tin trên vé, để so với ảnh mà không phải đóng hộp thoại. */
  description: string;
};

/** Ảnh giấy tờ tùy thân của VĐV. Ảnh chỉ nằm trong bộ nhớ và bị bỏ khi đóng, không có URL công khai. */
export default function IdentityPhotoViewer({ registrationId, label, title, description }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-orange-600"
        >
          <IdCard className="h-4 w-4" aria-hidden /> {label}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="break-words leading-snug">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open ? <LoadedPhoto registrationId={registrationId} alt={title} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LoadedPhoto({ registrationId, alt }: { registrationId: string; alt: string }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    getIdentityPhoto(registrationId, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!blob.size || !["image/jpeg", "image/png"].includes(blob.type)) throw new Error();
        objectUrl = URL.createObjectURL(blob);
        setImage(objectUrl);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError((err instanceof Error && err.message) || "Không tải được ảnh. Hãy đóng rồi thử lại.");
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [registrationId]);

  if (error) return <p role="alert" className="text-sm text-red-700 [.dark_&]:text-red-300">{error}</p>;
  if (!image) return <p role="status" className="py-16 text-center text-sm text-muted-foreground">Đang tải ảnh…</p>;
  return (
    <>
      <div className="max-h-[68dvh] overflow-auto rounded-lg bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt={alt}
          draggable={false}
          className={zoomed ? "w-[220%] max-w-none" : "mx-auto max-h-[68dvh] max-w-full object-contain"}
        />
      </div>
      <button
        type="button"
        onClick={() => setZoomed((value) => !value)}
        className="inline-flex min-h-11 items-center justify-center gap-2 justify-self-start rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-orange-600"
      >
        {zoomed ? <ZoomOut className="h-4 w-4" aria-hidden /> : <ZoomIn className="h-4 w-4" aria-hidden />}
        {zoomed ? "Thu nhỏ" : "Phóng to"}
      </button>
    </>
  );
}
