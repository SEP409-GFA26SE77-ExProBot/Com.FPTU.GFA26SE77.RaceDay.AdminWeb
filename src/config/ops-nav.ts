import type { OpsNavGroup } from "@/components/OpsShell";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  Camera,
  ClipboardList,
  Clock,
  FileCheck,
  Flag,
  ImagePlus,
  Map,
  MapPin,
  MessageSquareWarning,
  Pencil,
  Package,
  Percent,
  Radio,
  Rocket,
  ScanSearch,
  Scale,
  ShieldCheck,
  Bell,
  Tent,
  TimerReset,
  UserX,
  Upload,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type OpsRoleNav = {
  homeHref: string;
  breadcrumbLabel: string;
  footerLabel: string;
  footerIcon: LucideIcon;
  groups: OpsNavGroup[];
};

export const ADMINISTRATOR_NAV: OpsRoleNav = {
  homeHref: "/",
  breadcrumbLabel: "Quản trị hệ thống",
  footerLabel: "Trang quản trị",
  footerIcon: ShieldCheck,
  groups: [
    {
      heading: "Hệ thống",
      items: [
        { id: "dashboard", label: "Tổng quan", href: "/", icon: BarChart3 },
        {
          id: "users",
          label: "Người dùng",
          href: "/users",
          icon: Users,
        },
        {
          id: "audit",
          label: "Nhật ký",
          href: "/audit",
          icon: ClipboardList,
        },
        {
          id: "finance",
          label: "Đối soát & Quyết toán",
          href: "/finance",
          icon: Scale,
        },
        {
          id: "settings",
          label: "Cấu hình AI & OCR",
          href: "/settings",
          icon: ScanSearch,
        },
      ],
    },
  ],
};

export const MANAGER_NAV: OpsRoleNav = {
  homeHref: "/approvals",
  breadcrumbLabel: "Quản lý vận hành",
  footerLabel: "Manager panel",
  footerIcon: FileCheck,
  groups: [
    {
      heading: "Vận hành",
      items: [
        { id: "approvals", label: "Duyệt giải", href: "/approvals", icon: FileCheck },
        { id: "events", label: "Giải chạy", href: "/events", icon: Flag },
        { id: "reports", label: "Báo cáo vi phạm", href: "/reports", icon: MessageSquareWarning },
        { id: "payouts", label: "Giải ngân", href: "/payouts", icon: Banknote },
        {
          id: "refund-claims",
          label: "Yêu cầu hoàn tiền",
          href: "/refund-claims",
          icon: AlertTriangle,
        },
      ],
    },
    {
      heading: "Gói tổ chức",
      items: [
        { id: "package-durations", label: "Gói thời hạn", href: "/package-durations", icon: Package },
        { id: "package-capacities", label: "Quy mô VĐV", href: "/package-capacities", icon: UsersRound },
        { id: "promos", label: "Mã giảm giá", href: "/promos", icon: Percent },
      ],
    },
  ],
};

const CHECK_IN_NAV: OpsRoleNav = {
  homeHref: "/",
  breadcrumbLabel: "Nhân sự ngày đua",
  footerLabel: "Race-staff panel",
  footerIcon: Flag,
  groups: [
    {
      heading: "Tại điểm",
      items: [
        {
          id: "scanner",
          label: "Quét QR / Nhập tay",
          href: "/scanner",
          icon: Radio,
        },
        {
          id: "athletes",
          label: "Danh sách VĐV",
          href: "/athletes",
          icon: UsersRound,
        },
        // {
        //   id: "issues",
        //   label: "Sự cố tại chỗ",
        //   href: "/issues",
        //   icon: AlertTriangle,
        // },
        // {
        //   id: "status",
        //   label: "Trạng thái đặc biệt",
        //   href: "/status",
        //   icon: ClipboardList,
        // },
      ],
    },
  ],
};

export const PHOTOGRAPHER_NAV: OpsRoleNav = {
  homeHref: "/",
  breadcrumbLabel: "Nhiếp ảnh",
  footerLabel: "Photographer panel",
  footerIcon: Camera,
  groups: [
    {
      heading: "Công việc",
      items: [
        {
          id: "assignments",
          label: "Phân công & Bản đồ",
          href: "/assignments",
          icon: MapPin,
        },
        {
          id: "upload",
          label: "Tải ảnh lên",
          href: "/upload",
          icon: Upload,
        },
        {
          id: "ocr",
          label: "Nhận diện BIB",
          href: "/ocr",
          icon: ScanSearch,
        },
        {
          id: "corrections",
          label: "Sửa BIB",
          href: "/corrections",
          icon: Pencil,
        },
      ],
    },
    {
      heading: "Thư viện ảnh",
      items: [
        {
          id: "analytics",
          label: "Thống kê ảnh",
          href: "/analytics",
          icon: BarChart3,
        },
        {
          id: "publish",
          label: "Xuất bản & thư viện",
          href: "/publish",
          icon: Rocket,
        },
        {
          id: "requests",
          label: "Khiếu nại ảnh",
          href: "/requests",
          icon: ImagePlus,
        },
      ],
    },
  ],
};

export const RACE_STAFF_NAV: OpsRoleNav = {
  homeHref: "/checkpoint",
  breadcrumbLabel: "Nhân sự ngày đua",
  footerLabel: "Race-staff panel",
  footerIcon: Map,
  groups: [
    {
      heading: "Vận hành ngày đua",
      items: [
        {
          id: "checkpoint",
          label: "Checkpoint của tôi",
          href: "/checkpoint",
          icon: MapPin,
        },
        {
          id: "map",
          label: "Bản đồ trực tiếp",
          href: "/map",
          icon: Map,
        },
        {
          id: "notifications",
          label: "Thông báo",
          href: "/notifications",
          icon: Bell,
        },
        {
          id: "timeline",
          label: "Timeline trực tiếp",
          href: "/timeline",
          icon: Radio,
        },
        {
          id: "timing-reports",
          label: "Báo lỗi thời gian",
          href: "/timing-reports",
          icon: TimerReset,
        },
        {
          id: "race-status",
          label: "Ghi nhận DNS/DNF/DQ",
          href: "/race-status",
          icon: UserX,
        },
      ],
    },
    {
      heading: "Hỗ trợ tuyến",
      items: [
        {
          id: "inventory",
          label: "Trạm tiếp tế",
          href: "/inventory",
          icon: Tent,
        },
      ],
    },
    ...CHECK_IN_NAV.groups,
  ],
};
