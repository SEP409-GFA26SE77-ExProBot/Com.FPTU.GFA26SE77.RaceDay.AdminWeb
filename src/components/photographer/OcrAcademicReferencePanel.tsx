"use client";

import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Sigma,
} from "lucide-react";
import { cn } from "@/lib/utils";

type TabId = "models" | "formulas" | "metrics";

export function OcrAcademicReferencePanel({
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<TabId>("models");

  return (
    <section
      aria-label="Hồ sơ nguồn mô hình, trích lục tài liệu gốc và công thức chỉ số"
      className="rounded-2xl border border-indigo-500/30 bg-card shadow-sm"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-muted/30"
      >
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <BookOpen className="size-4" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-foreground">
              Hồ sơ Nguồn Model, Trích lục Tài liệu Gốc &amp; Từ điển Công thức / Chỉ số
            </p>
            <p className="text-xs text-muted-foreground">
              Hiển thị trực tiếp bảng thông số hãng, vị trí mục/trang/bảng trong bài báo khoa học và vị trí dòng code tương ứng (không cần mở link ngoài mới thấy nội dung).
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {open ? (
        <div className="space-y-4 border-t border-border p-4 text-xs">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-muted/50 p-1">
            {(
              [
                {
                  id: "models",
                  label: "1. Nguồn & Thông số gốc 3 Model AI",
                  icon: Cpu,
                },
                {
                  id: "formulas",
                  label: "2. Trích lục Paper & Công thức Ngưỡng số",
                  icon: Sigma,
                },
                {
                  id: "metrics",
                  label: "3. Truy vết Công thức từng Chỉ số Dashboard",
                  icon: Database,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition",
                    active
                      ? "bg-background text-indigo-700 shadow-sm dark:text-indigo-300"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {tab === "models" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3 leading-relaxed text-muted-foreground">
                <strong className="text-foreground">
                  Lý do dùng Pretrained Models + Closed-Set Roster thay vì tự train YOLO thẻ BIB từ đầu:
                </strong>{" "}
                Mỗi giải chạy VN có màu nền, font chữ, kích thước và vị trí gắn BIB khác nhau. Tự gán nhãn vài trăm/nghìn ảnh ở 1–2 giải dễ bị{" "}
                <em>Domain Shift / Overfitting</em> khi sang giải mới. Trong khi đó, nhận diện{" "}
                <strong className="text-foreground">con người (COCO class 0)</strong> bằng{" "}
                <code className="rounded bg-muted px-1 font-mono">yolov8n.pt</code> đã ổn định trên 118.287 ảnh đa góc chụp; kết hợp cắt 3 dải thân (<code className="rounded bg-muted px-1 font-mono">chest 10–66%</code>,{" "}
                <code className="rounded bg-muted px-1 font-mono">waist 35–82%</code>,{" "}
                <code className="rounded bg-muted px-1 font-mono">hips 55–95%</code>) +{" "}
                <code className="rounded bg-muted px-1 font-mono">PP-OCRv5_mobile</code> + đối chiếu{" "}
                <strong className="text-foreground">Confirmed Roster của giải</strong> cho độ tổng quát tức thì trên mọi giải đấu.
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[780px] border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 font-bold text-foreground">
                      <th className="p-2.5">Thành phần &amp; Tên Model</th>
                      <th className="p-2.5">Thông số gốc trích từ Bảng chuẩn của Hãng</th>
                      <th className="p-2.5">Nguồn gốc &amp; Vị trí tra cứu cụ thể trong Tài liệu</th>
                      <th className="p-2.5">Vị trí trong Code RaceDay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    <tr>
                      <td className="p-2.5 align-top">
                        <p className="font-mono font-extrabold text-foreground">
                          yolov8n.pt
                        </p>
                        <p className="text-muted-foreground">
                          Person Detection (COCO class 0)
                        </p>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <ul className="list-disc space-y-0.5 pl-3.5">
                          <li>
                            Input chuẩn: <strong>640×640 px</strong>
                          </li>
                          <li>
                            Độ chính xác COCO val2017:{" "}
                            <strong>mAP50-95 = 37.3%</strong>
                          </li>
                          <li>
                            Quy mô: <strong>3.2M params</strong> ·{" "}
                            <strong>8.7B FLOPs</strong> (~6.2 MB)
                          </li>
                          <li>
                            Tốc độ chuẩn: <strong>80.4 ms</strong> (CPU ONNX) ·{" "}
                            <strong>0.99 ms</strong> (A100 TensorRT)
                          </li>
                          <li>
                            Tham số hãng: <code className="font-mono">conf=0.25</code> (giữ nguyên),{" "}
                            <code className="font-mono">iou=0.70</code> → nâng lên{" "}
                            <strong>0.88</strong> để giữ người đứng chồng trong đám đông.
                          </li>
                        </ul>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <p className="font-semibold text-foreground">
                          Ultralytics YOLOv8 Docs &amp; MS COCO (ECCV 2014)
                        </p>
                        <p className="text-muted-foreground">
                          • Vị trí 1: Trang{" "}
                          <a
                            href="https://docs.ultralytics.com/models/yolov8/"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 underline dark:text-indigo-400"
                          >
                            models/yolov8 <ExternalLink className="size-2.5" />
                          </a>{" "}
                          → Mục <strong>Performance</strong> → Bảng{" "}
                          <strong>Detection (COCO)</strong>, dòng 1 (<em>YOLOv8n</em>).
                        </p>
                        <p className="text-muted-foreground">
                          • Vị trí 2: Trang{" "}
                          <a
                            href="https://docs.ultralytics.com/usage/cfg/"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 underline dark:text-indigo-400"
                          >
                            usage/cfg <ExternalLink className="size-2.5" />
                          </a>{" "}
                          → Bảng <strong>Predict Settings</strong> (dòng <code className="font-mono">conf=0.25</code>, <code className="font-mono">iou=0.7</code>).
                        </p>
                      </td>
                      <td className="p-2.5 align-top font-mono text-[10px] leading-relaxed text-muted-foreground">
                        <p>SEP_Service_Photo/</p>
                        <p className="text-foreground">• src/app/core/config.py:49-63</p>
                        <p className="text-foreground">• src/app/services/detector.py:53, 102-108, 173-206</p>
                      </td>
                    </tr>

                    <tr>
                      <td className="p-2.5 align-top">
                        <p className="font-mono font-extrabold text-foreground">
                          PP-OCRv5_mobile_det
                        </p>
                        <p className="text-muted-foreground">
                          Text Detection (DBNet++ + PP-LCNetV3)
                        </p>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <ul className="list-disc space-y-0.5 pl-3.5">
                          <li>
                            Dung lượng model: <strong>4.7 MB</strong>
                          </li>
                          <li>
                            Hmean tổng hợp (2.677 ảnh đa cảnh):{" "}
                            <strong>79.0%</strong>
                          </li>
                          <li>
                            Chữ in Latin (<em>Printed English</em>):{" "}
                            <strong>91.0%</strong>
                          </li>
                          <li>
                            Biến dạng phối cảnh / nhăn áo (<em>Distortion</em>):{" "}
                            <strong>82.7%</strong> · Xoay (<em>Rotation</em>):{" "}
                            <strong>64.7%</strong>
                          </li>
                          <li>
                            Giới hạn cạnh detect:{" "}
                            <code className="font-mono">text_det_limit_side_len = 960</code>{" "}
                            (chuẩn mặc định hãng).
                          </li>
                        </ul>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <p className="font-semibold text-foreground">
                          PaddleOCR 3.0 Technical Report (arXiv:2507.05595)
                        </p>
                        <p className="text-muted-foreground">
                          • Vị trí 1:{" "}
                          <a
                            href="https://arxiv.org/abs/2507.05595"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 underline dark:text-indigo-400"
                          >
                            arXiv:2507.05595 <ExternalLink className="size-2.5" />
                          </a>{" "}
                          (Cheng Cui et al., 07/2025) →{" "}
                          <strong>Section 2.1 (PP-OCRv5)</strong>: mô tả huấn luyện với{" "}
                          <em>random synthesis, rotation, blurring &amp; geometric transformations</em>.
                        </p>
                        <p className="text-muted-foreground">
                          • Vị trí 2:{" "}
                          <a
                            href="https://www.paddleocr.ai/latest/en/version3.x/module_usage/text_detection.html"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 underline dark:text-indigo-400"
                          >
                            text_detection.html <ExternalLink className="size-2.5" />
                          </a>{" "}
                          → Mục <strong>2. List of Supported Models</strong>.
                        </p>
                      </td>
                      <td className="p-2.5 align-top font-mono text-[10px] leading-relaxed text-muted-foreground">
                        <p>SEP_Service_Photo/</p>
                        <p className="text-foreground">• src/app/core/config.py:41, 43</p>
                        <p className="text-foreground">• src/app/services/ocr_engine.py:41-44</p>
                      </td>
                    </tr>

                    <tr>
                      <td className="p-2.5 align-top">
                        <p className="font-mono font-extrabold text-foreground">
                          en_PP-OCRv5_mobile_rec
                        </p>
                        <p className="text-muted-foreground">
                          Text Recognition (SVTR / CTC Latin+Digits)
                        </p>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <ul className="list-disc space-y-0.5 pl-3.5">
                          <li>
                            Dung lượng model: <strong>~7.5 MB</strong> (nhẹ hơn 53% so với bản đa ngôn ngữ CJK 16 MB)
                          </li>
                          <li>
                            Độ chính xác toàn dòng (<em>Line Accuracy</em>):{" "}
                            <strong>85.25%</strong> (vượt xa bản cũ{" "}
                            <code className="font-mono">en_PP-OCRv4_mobile_rec</code> chỉ đạt 70.39%)
                          </li>
                          <li>
                            Đầu ra: mảng <code className="font-mono">rec_texts</code> + điểm tin cậy{" "}
                            <code className="font-mono">rec_scores ∈ [0.0, 1.0]</code>.
                          </li>
                        </ul>
                      </td>
                      <td className="p-2.5 align-top leading-relaxed">
                        <p className="font-semibold text-foreground">
                          PaddleOCR v3.x Text Recognition Module Docs
                        </p>
                        <p className="text-muted-foreground">
                          • Vị trí:{" "}
                          <a
                            href="https://www.paddleocr.ai/latest/en/version3.x/module_usage/text_recognition.html"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 underline dark:text-indigo-400"
                          >
                            text_recognition.html <ExternalLink className="size-2.5" />
                          </a>{" "}
                          → Mục <strong>2. List of Supported Models → English Recognition Models</strong> (bảng so sánh 85.25% vs 70.39%) &amp; Mục{" "}
                          <strong>4.2Output</strong> (<code className="font-mono">rec_scores</code>).
                        </p>
                      </td>
                      <td className="p-2.5 align-top font-mono text-[10px] leading-relaxed text-muted-foreground">
                        <p>SEP_Service_Photo/</p>
                        <p className="text-foreground">• src/app/core/config.py:42</p>
                        <p className="text-foreground">• src/app/services/ocr_engine.py:42, 146-175</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "formulas" ? (
            <div className="space-y-3">
              <div className="grid gap-3 lg:grid-cols-2">
                {/* Card 1: Guo et al. 2017 */}
                <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                      <FlaskConical className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                      1. Trần Soft-Cap 0.95 &amp; Nén đuôi xác suất [0.90, 1.00]
                    </p>
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                      ICML 2017 + Hiệu chỉnh
                    </span>
                  </div>
                  <p className="font-mono text-[11px] font-semibold text-foreground">
                    c_model = min(0.95, 0.90 + 0.5 × (c_raw − 0.90)) khi c_raw ≥ 0.90
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Nguồn &amp; Vị trí:</strong>{" "}
                    Chuan Guo et al., <em>&quot;On Calibration of Modern Neural Networks&quot;</em>,{" "}
                    <a
                      href="https://arxiv.org/abs/1706.04599"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 underline dark:text-indigo-400"
                    >
                      ICML 2017 (arXiv:1706.04599)
                    </a>
                    , <strong>Section 1 &amp; Figure 1 (Trang 1)</strong> +{" "}
                    <strong>Section 3 (Trang 3–4)</strong>.
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Nội dung trích lục:</strong>{" "}
                    Figure 1 chứng minh mạng sâu hiện đại đẩy hầu hết dự đoán dồn vào cột xác suất{" "}
                    <code className="font-mono">0.95–1.00</code> dù độ chính xác thật thấp hơn (overconfidence). Vì PaddleOCR đóng gói chỉ trả{" "}
                    <code className="font-mono">rec_score</code> sau softmax (không phơi raw logits để chạy Temperature Scaling ở Section 4.2), nhóm áp dụng hàm nén tuyến tính đoạn{" "}
                    <code className="font-mono">[0.90, 1.00] → [0.90, 0.95]</code> và kẹp{" "}
                    <code className="font-mono">ReportSoftCap = 0.95</code> (cấu hình động tại Admin).
                  </p>
                  <p className="font-mono text-[10px] text-foreground">
                    <FileCode2 className="mr-1 inline size-3" />
                    confidence.py:100-110 · BibConfidenceFusion.cs:34-45
                  </p>
                </div>

                {/* Card 2: Roster Fusion */}
                <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                      <FlaskConical className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                      2. Hợp nhất Thị giác &amp; Roster (0.70 / 0.30, +0.04, −0.08)
                    </p>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                      IEEE TPAMI + Cấu hình động
                    </span>
                  </div>
                  <p className="font-mono text-[11px] font-semibold text-foreground">
                    C_final = clamp(min(w_m·C_m + w_r·S_lev − P_amb·I_amb, C_m + B_max), 0, Cap)
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Nguồn &amp; Vị trí:</strong>{" "}
                    (1) V. I. Levenshtein (<em>Soviet Physics Doklady</em> 1966, Vol. 10, pp. 707–710) &amp; Yujian–Bo (<em>IEEE TPAMI</em> 2007, Vol. 29, No. 6, Section 2 — khoảng cách chỉnh sửa chuẩn hóa{" "}
                    <code className="font-mono">1 − d/max(|a|,|b|)</code>); (2) Kittler et al. (<em>IEEE TPAMI</em> 1998, Vol. 20, No. 3, <strong>Section 3.3 Weighted Sum Rule</strong>); (3) Burr Settles (<em>Active Learning Survey</em> 2009, <strong>Section 2.1 Margin Sampling Eq. 2.3</strong>: phạt khi chênh lệch top-1 và top-2{" "}
                    <code className="font-mono">&lt; 0.05</code>).
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Giải trình con số:</strong>{" "}
                    <code className="font-mono">0.70/0.30</code> giữ bằng chứng ảnh làm gốc; trần cộng{" "}
                    <code className="font-mono">BoostMax = +0.04</code> chặn ảnh mờ (0.75) khớp Roster (1.0) vượt rào Auto (0.85); phạt{" "}
                    <code className="font-mono">−0.08</code> ép 2 BIB gần giống (vd 30021 vs 30027) vào hàng hậu kiểm.
                  </p>
                  <p className="font-mono text-[10px] text-foreground">
                    <FileCode2 className="mr-1 inline size-3" />
                    BibConfidenceFusion.cs:32-194 · Admin /settings (lưu DB photo.ocr_configs)
                  </p>
                </div>

                {/* Card 3: 3-Way Triage */}
                <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                      <FlaskConical className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      3. Ngưỡng Phân tầng 3 Nhánh (Auto 0.85 · Review 0.50)
                    </p>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      Chow 1970 + AWS A2I / ChronoTrack
                    </span>
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Nguồn &amp; Vị trí:</strong>{" "}
                    (1) C. K. Chow (<em>IEEE Trans. Info. Theory</em> 1970, Vol. 16, pp. 41–46, <strong>Section II Optimum Rejection Rule</strong>); (2){" "}
                    <a
                      href="https://docs.aws.amazon.com/textract/latest/dg/textract-best-practices.html"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 underline dark:text-indigo-400"
                    >
                      AWS Textract Best Practices
                    </a>{" "}
                    (Mục <strong>Use confidence scores</strong> &amp;{" "}
                    <strong>Consider adding human review</strong>: tự động duyệt ở ngưỡng cao 80–90%+, dưới ngưỡng kích hoạt Human Loop); (3){" "}
                    <a
                      href="https://director.chronotrack.com/hc/en-us/articles/360038745651-How-to-Use-the-On-Demand-OCR-Bib-Tagging-Service-in-CT-Live"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 underline dark:text-indigo-400"
                    >
                      ChronoTrack CT-Live OCR
                    </a>{" "}
                    &amp; RaceTagger: BIB bị che/gấp nếp tuyệt đối không đoán mò, phải giữ cho người duyệt.
                  </p>
                  <p className="font-mono text-[10px] text-foreground">
                    <FileCode2 className="mr-1 inline size-3" />
                    OcrResultCommand.cs:93-135 · BibConfidenceFusion.IsFullStrengthToken (L113)
                  </p>
                </div>

                {/* Card 4: Blur & dHash */}
                <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-extrabold text-foreground">
                      <FlaskConical className="size-3.5 text-amber-600 dark:text-amber-400" />
                      4. Blur Gate (Laplacian 40.0) &amp; Near-Dup (dHash ≤ 5)
                    </p>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      ICPR 2000 + Krawetz 2013
                    </span>
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">• Blur Gate = 40.0:</strong>{" "}
                    Pech-Pacheco et al. (<em>ICPR 2000</em>, Vol. 3, pp. 314–317, Section 2.2) &amp; Pertuz et al. (<em>Pattern Recognition</em> 2013, Appendix A <code className="font-mono">LAPV</code>): tích chập nhân Laplacian 3×3{" "}
                    <code className="font-mono">[[0,1,0],[1,-4,1],[0,1,0]]</code> rồi lấy phương sai. Chọn{" "}
                    <strong>40.0</strong> (thay vì 100.0 của ảnh văn bản phẳng) vì ảnh thể thao ống tele có nền xóa phông bokeh rộng làm giảm phương sai toàn khung.
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">• dHash Hamming ≤ 5:</strong>{" "}
                    Dr. Neal Krawetz (<em>The Hacker Factor</em>, 12/01/2013,{" "}
                    <a
                      href="https://www.hackerfactor.com/blog/index.php?/archives/529-Kind-of-Like-That.html"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 underline dark:text-indigo-400"
                    >
                      &quot;Kind of Like That&quot; — mục dHash
                    </a>
                    ): thu nhỏ <strong>9×8 px</strong> so sánh gradient ngang tạo 64-bit; khoảng cách{" "}
                    <strong>1–5</strong> bắt đúng ảnh lưu trùng/nén lại mà không xóa nhầm loạt ảnh burst khác bước chạy.
                  </p>
                  <p className="font-mono text-[10px] text-foreground">
                    <FileCode2 className="mr-1 inline size-3" />
                    quality.py:18-36 · dedupe.py:49-87 · config.py:29-30
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "metrics" ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[760px] border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-border bg-muted/50 font-bold text-foreground">
                    <th className="p-2.5">Chỉ số trên Giao diện</th>
                    <th className="p-2.5">Bảng &amp; Cột DB Gốc</th>
                    <th className="p-2.5">Công thức Toán học &amp; Chuẩn Thống kê</th>
                    <th className="p-2.5">Vị trí Code Tính toán</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="p-2.5 font-bold text-foreground">
                      Thời gian xử lý OCR TB (Avg)
                    </td>
                    <td className="p-2.5 font-mono text-[10px]">
                      photo.photos.OcrDurationMs
                      <br />
                      (từ latency_ms của Python)
                    </td>
                    <td className="p-2.5 leading-relaxed">
                      <code className="font-mono">Avg = Round( (∑ OcrDurationMs_i / 1000) / N , 2 )</code>.
                      Đo từ <code className="font-mono">perf_counter()</code> đầu–cuối hàm{" "}
                      <code className="font-mono">run_pipeline_sync</code> (hoặc{" "}
                      <code className="font-mono">OcrCompletedAtUtc − OcrStartedAtUtc</code>); giữ bất biến khi Publish/Sửa BIB.
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                      pipeline.py:368
                      <br />
                      PhotoAsset.cs:118-137
                      <br />
                      PhotoRepositories.cs:505-511
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-foreground">
                      Median P50 &amp; P95 Latency
                    </td>
                    <td className="p-2.5 font-mono text-[10px]">
                      Mảng t[0..N-1] sắp tăng dần
                    </td>
                    <td className="p-2.5 leading-relaxed">
                      Nội suy tuyến tính{" "}
                      <strong>Hyndman &amp; Fan (The American Statistician 1996, Vol. 50, pp. 361–365, Definition 7)</strong>{" "}
                      — trùng khớp 100% hàm <code className="font-mono">PERCENTILE.INC</code> của Excel:{" "}
                      <code className="font-mono">pos = (N−1)·q; P_q = t[⌊pos⌋] + (t[⌈pos⌉] − t[⌊pos⌋])·(pos − ⌊pos⌋)</code>{" "}
                      với <code className="font-mono">q = 0.50</code> và <code className="font-mono">0.95</code>.
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                      PhotoRepositories.cs:620-628
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-foreground">
                      Độ tin cậy OCR TB &amp; Histogram
                    </td>
                    <td className="p-2.5 font-mono text-[10px]">
                      photo.photo_tags.Confidence
                      <br />
                      WHERE Source = &apos;Ocr&apos;
                    </td>
                    <td className="p-2.5 leading-relaxed">
                      <code className="font-mono">AvgConf = Round( ∑ C_final / M , 4 )</code>.{" "}
                      <strong>Tách riêng</strong> các tag <code className="font-mono">Source = &apos;Manual&apos;</code>{" "}
                      (sửa tay gán 1.0) khỏi mẫu số <code className="font-mono">M</code> để phản ánh trung thực chất lượng AI. Histogram chia 4 dải:{" "}
                      <code className="font-mono">≥95%</code>, <code className="font-mono">85–95%</code>,{" "}
                      <code className="font-mono">70–85%</code>, <code className="font-mono">&lt;70%</code>.
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                      PhotoRepositories.cs:518-527
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-foreground">
                      Match% · Review% · Reject% · Precision auto
                    </td>
                    <td className="p-2.5 font-mono text-[10px]">
                      photo.photos.Status
                    </td>
                    <td className="p-2.5 leading-relaxed">
                      Trên tổng ảnh đã qua xử lý{" "}
                      <code className="font-mono">P = (Matched+Manual) + (NeedsReview+Reported) + Discarded</code>:
                      <br />• <code className="font-mono">Match% = (Matched+Manual)/P × 100</code>
                      <br />• <code className="font-mono">Review% = (NeedsReview+Reported)/P × 100</code>
                      <br />• <code className="font-mono">Reject% = Discarded/P × 100</code>
                      <br />• <code className="font-mono">Precision auto (Tỉ lệ khớp trên ảnh có BIB) = (Matched+Manual) / ((Matched+Manual)+(NeedsReview+Reported)) × 100</code>.
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                      AdminWeb/src/api/photo.ts:602-615
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-foreground">
                      ETA Thanh tiến trình OCR
                    </td>
                    <td className="p-2.5 font-mono text-[10px]">
                      GET /photos/queue (poll 2.5s)
                    </td>
                    <td className="p-2.5 leading-relaxed">
                      Tốc độ cửa sổ trượt 45s <code className="font-mono">r = Δdone / Δt</code>; làm mượt EMA kèm trần chống giật:{" "}
                      <code className="font-mono">ETA_t = min(1.15 × ETA_(t-1), 0.65 × ETA_(t-1) + 0.35 × (left / r))</code>. Cảnh báo kẹt nếu đứng yên{" "}
                      <code className="font-mono">&gt; 25s</code>.
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted-foreground">
                      PhotographerJobContext.tsx:203-227
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
